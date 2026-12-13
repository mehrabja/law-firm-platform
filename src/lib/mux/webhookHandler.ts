import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, VideoProcessingStatus } from '../../types/supabase';
import type { EnvRecord } from '../supabase/env';
import { createServerSupabaseClient } from '../supabase/server.js';
import {
  canWebhookTransitionProcessingStatus,
  formatDurationDisplay,
  isValidMuxPlaybackId,
  verifyMuxWebhookSignature,
} from './muxSecurity.js';
import { readRequestBodyWithLimit } from '../http/readRequestBody.js';

export interface MuxWebhookVideoRow {
  readonly id: string;
  readonly mux_upload_id: string | null;
  readonly mux_asset_id: string | null;
  readonly mux_playback_id: string | null;
  readonly processing_status: VideoProcessingStatus;
  readonly last_mux_event_id: string | null;
  readonly last_mux_event_digest: string | null;
}

export interface MuxWebhookVideoPatch {
  readonly mux_upload_id?: string | null;
  readonly mux_asset_id?: string | null;
  readonly mux_playback_id?: string | null;
  readonly duration_seconds?: number | null;
  readonly duration_display?: string;
  readonly processing_status?: VideoProcessingStatus;
  readonly last_mux_event_id?: string | null;
  readonly last_mux_event_digest?: string | null;
}

export interface MuxWebhookDeps {
  readonly env?: EnvRecord;
  readonly nowSeconds?: () => number;
  readonly findVideoById?: (id: string) => Promise<MuxWebhookVideoRow | null>;
  readonly findVideoByAssetId?: (assetId: string) => Promise<MuxWebhookVideoRow | null>;
  readonly findVideoByUploadId?: (uploadId: string) => Promise<MuxWebhookVideoRow | null>;
  readonly updateVideo?: (videoId: string, patch: MuxWebhookVideoPatch) => Promise<void>;
  readonly recordAuditLog?: (entry: {
    action: string;
    entityId: string;
    metadata: Record<string, string | number | null>;
  }) => Promise<void>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_WEBHOOK_BYTES = 262_144; // 256 KB

function readServerEnv(): EnvRecord {
  return typeof process !== 'undefined' && typeof process.env === 'object' ? process.env : {};
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function extractPublicPlaybackId(data: Record<string, unknown>): string | null {
  const playbackIds = data.playback_ids;
  if (!Array.isArray(playbackIds)) return null;

  for (const item of playbackIds) {
    const rec = asRecord(item);
    if (!rec) continue;
    const policy = asNonEmptyString(rec.policy);
    const id = asNonEmptyString(rec.id);
    if (policy === 'public' && id && isValidMuxPlaybackId(id)) {
      return id;
    }
  }
  return null;
}

function createSupabaseDeps(env: EnvRecord): Required<
  Pick<
    MuxWebhookDeps,
    | 'findVideoById'
    | 'findVideoByAssetId'
    | 'findVideoByUploadId'
    | 'updateVideo'
    | 'recordAuditLog'
  >
> {
  const supabase: SupabaseClient<Database> = createServerSupabaseClient(env);
  const columns =
    'id, mux_upload_id, mux_asset_id, mux_playback_id, processing_status, last_mux_event_id, last_mux_event_digest';

  return {
    async findVideoById(id: string) {
      const { data, error } = await supabase
        .from('educational_videos')
        .select(columns)
        .eq('id', id)
        .maybeSingle();
      if (error || !data) return null;
      return data;
    },

    async findVideoByAssetId(assetId: string) {
      const { data, error } = await supabase
        .from('educational_videos')
        .select(columns)
        .eq('mux_asset_id', assetId)
        .maybeSingle();
      if (error || !data) return null;
      return data;
    },

    async findVideoByUploadId(uploadId: string) {
      const { data, error } = await supabase
        .from('educational_videos')
        .select(columns)
        .eq('mux_upload_id', uploadId)
        .maybeSingle();
      if (error || !data) return null;
      return data;
    },

    async updateVideo(videoId: string, patch: MuxWebhookVideoPatch) {
      const { error } = await supabase
        .from('educational_videos')
        .update(patch)
        .eq('id', videoId);
      if (error) {
        throw new Error('Failed to update educational_videos from Mux webhook.');
      }
    },

    async recordAuditLog(entry) {
      await supabase.from('activity_logs').insert({
        actor_profile_id: null,
        action: entry.action,
        entity_type: 'educational_videos',
        entity_id: entry.entityId,
        metadata: entry.metadata,
      });
    },
  };
}

/**
 * Provider-agnostic Web Standard handler for Mux Video webhooks.
 * Verifies cryptographic `Mux-Signature` against the exact raw body before JSON parsing,
 * enforces event idempotency & monotonic processing transitions, and updates Supabase safely.
 */
export async function handleMuxWebhook(
  request: Request,
  deps: MuxWebhookDeps = {},
): Promise<Response> {
  const env = deps.env ?? readServerEnv();
  const nowSeconds = deps.nowSeconds ?? (() => Math.floor(Date.now() / 1000));

  if (request.method !== 'POST') {
    return jsonResponse(405, {
      ok: false,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed.',
    });
  }

  const webhookSecret = env.MUX_WEBHOOK_SECRET?.trim() ?? '';
  if (!webhookSecret) {
    return jsonResponse(503, {
      ok: false,
      code: 'WEBHOOK_NOT_CONFIGURED',
      message: 'Mux webhook secret is not configured.',
    });
  }

  // 1. Read exact raw unparsed request body BEFORE any JSON parsing
  const bodyRead = await readRequestBodyWithLimit(request, MAX_WEBHOOK_BYTES);
  if (!bodyRead.ok) {
    const tooLarge = bodyRead.reason === 'too_large';
    return jsonResponse(tooLarge ? 413 : 400, {
      ok: false,
      code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'INVALID_BODY',
      message: tooLarge
        ? 'Webhook payload exceeds maximum allowed size.'
        : 'Unable to read request body.',
    });
  }
  const rawBody = bodyRead.text;

  // 2. Cryptographically verify Mux-Signature header against rawBody
  const signatureHeader =
    request.headers.get('mux-signature') ?? request.headers.get('Mux-Signature');
  const sigCheck = verifyMuxWebhookSignature(rawBody, signatureHeader, webhookSecret, nowSeconds());

  if (!sigCheck.valid) {
    return jsonResponse(401, {
      ok: false,
      code: 'INVALID_SIGNATURE',
      reason: sigCheck.reason ?? 'signature_mismatch',
      message: 'Invalid Mux webhook signature.',
    });
  }

  // 3. Parse verified JSON payload
  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody);
    const rec = asRecord(parsed);
    if (!rec) {
      throw new Error('Expected JSON object');
    }
    payload = rec;
  } catch {
    return jsonResponse(400, {
      ok: false,
      code: 'INVALID_JSON',
      message: 'Malformed JSON payload.',
    });
  }

  const eventId = asNonEmptyString(payload.id);
  const idempotencyDigest = `sha256:${createHash('sha256').update(rawBody, 'utf8').digest('hex')}`;
  // Keep the most recent real event ID and ID-less body digest in separate
  // columns so an ID-less delivery cannot overwrite ID-based replay protection.
  const idempotencyKey = eventId ?? idempotencyDigest;
  const eventType = asNonEmptyString(payload.type);
  const data = asRecord(payload.data);

  if (!eventType || !data) {
    return jsonResponse(400, {
      ok: false,
      code: 'INVALID_EVENT_PAYLOAD',
      message: 'Missing Mux event type or data payload.',
    });
  }

  const handledEventTypes = new Set([
    'video.upload.asset_created',
    'video.asset.ready',
    'video.asset.errored',
    'video.upload.errored',
    'video.upload.cancelled',
  ]);

  if (!handledEventTypes.has(eventType)) {
    return jsonResponse(200, {
      ok: true,
      ignored: true,
      eventType,
    });
  }

  // 4. Resolve Supabase dependencies
  let resolvedDeps: ReturnType<typeof createSupabaseDeps>;
  try {
    const needsSupabase =
      !deps.findVideoById ||
      !deps.findVideoByAssetId ||
      !deps.findVideoByUploadId ||
      !deps.updateVideo ||
      !deps.recordAuditLog;

    const fallback = needsSupabase ? createSupabaseDeps(env) : null;
    resolvedDeps = {
      findVideoById: deps.findVideoById ?? fallback!.findVideoById,
      findVideoByAssetId: deps.findVideoByAssetId ?? fallback!.findVideoByAssetId,
      findVideoByUploadId: deps.findVideoByUploadId ?? fallback!.findVideoByUploadId,
      updateVideo: deps.updateVideo ?? fallback!.updateVideo,
      recordAuditLog: deps.recordAuditLog ?? fallback!.recordAuditLog,
    };
  } catch {
    return jsonResponse(503, {
      ok: false,
      code: 'SUPABASE_SERVER_CONFIG_MISSING',
      message: 'Supabase server configuration is incomplete.',
    });
  }

  // 5. Extract correlation identifiers (passthrough video UUID, asset ID, upload ID)
  const newAssetSettings = asRecord(data.new_asset_settings);
  const rawPassthrough =
    asNonEmptyString(data.passthrough) ?? asNonEmptyString(newAssetSettings?.passthrough);
  const passthroughVideoId =
    rawPassthrough && UUID_REGEX.test(rawPassthrough) ? rawPassthrough : null;

  const isUploadEvent = eventType.startsWith('video.upload.');
  const uploadId = isUploadEvent
    ? asNonEmptyString(data.id)
    : asNonEmptyString(data.upload_id);
  const assetId = isUploadEvent
    ? asNonEmptyString(data.asset_id)
    : asNonEmptyString(data.id);

  // Locate target video row in priority order: passthrough UUID -> asset ID -> upload ID
  let video: MuxWebhookVideoRow | null = null;
  if (passthroughVideoId) {
    video = await resolvedDeps.findVideoById(passthroughVideoId);
  }
  if (!video && assetId) {
    video = await resolvedDeps.findVideoByAssetId(assetId);
  }
  if (!video && uploadId) {
    video = await resolvedDeps.findVideoByUploadId(uploadId);
  }

  if (!video) {
    return jsonResponse(200, {
      ok: true,
      matched: false,
      eventType,
    });
  }

  // 6. Check the matching marker without allowing one form to overwrite the other.
  const isDuplicate = eventId
    ? video.last_mux_event_id === eventId
    : video.last_mux_event_digest === idempotencyDigest;
  if (isDuplicate) {
    return jsonResponse(200, {
      ok: true,
      duplicate: true,
      videoId: video.id,
      eventType,
    });
  }

  // 7. Compute state patch per Mux event type
  let nextStatus: VideoProcessingStatus;
  let patch: MuxWebhookVideoPatch;

  if (eventType === 'video.upload.asset_created') {
    nextStatus = 'processing';
    patch = {
      mux_upload_id: uploadId ?? video.mux_upload_id,
      mux_asset_id: assetId ?? video.mux_asset_id,
      processing_status: nextStatus,
      last_mux_event_id: eventId ?? video.last_mux_event_id,
      last_mux_event_digest: eventId ? video.last_mux_event_digest : idempotencyDigest,
    };
  } else if (eventType === 'video.asset.ready') {
    nextStatus = 'ready';
    const playbackId = extractPublicPlaybackId(data);
    if (!playbackId) {
      return jsonResponse(200, {
        ok: true,
        skipped: true,
        reason: 'no_valid_public_playback_id',
        videoId: video.id,
      });
    }

    const durationRaw = typeof data.duration === 'number' ? data.duration : null;
    const durationSeconds =
      durationRaw !== null && Number.isFinite(durationRaw) && durationRaw > 0
        ? Math.round(durationRaw)
        : null;

    patch = {
      mux_upload_id: uploadId ?? video.mux_upload_id,
      mux_asset_id: assetId ?? video.mux_asset_id,
      mux_playback_id: playbackId,
      duration_seconds: durationSeconds,
      duration_display:
        durationSeconds !== null ? formatDurationDisplay(durationSeconds) : undefined,
      processing_status: nextStatus,
      last_mux_event_id: eventId ?? video.last_mux_event_id,
      last_mux_event_digest: eventId ? video.last_mux_event_digest : idempotencyDigest,
    };
  } else {
    // video.asset.errored | video.upload.errored | video.upload.cancelled
    nextStatus = 'errored';
    patch = {
      mux_upload_id: uploadId ?? video.mux_upload_id,
      mux_asset_id: assetId ?? video.mux_asset_id,
      processing_status: nextStatus,
      last_mux_event_id: eventId ?? video.last_mux_event_id,
      last_mux_event_digest: eventId ? video.last_mux_event_digest : idempotencyDigest,
    };
  }

  // 8. Monotonic transition protection (prevent out-of-order replays from regressing `ready`)
  if (!canWebhookTransitionProcessingStatus(video.processing_status, nextStatus)) {
    return jsonResponse(200, {
      ok: true,
      skipped: true,
      reason: 'out_of_order_transition',
      videoId: video.id,
      currentStatus: video.processing_status,
      requestedStatus: nextStatus,
    });
  }

  // 9. Persist verified state update & audit log
  try {
    await resolvedDeps.updateVideo(video.id, patch);
    await resolvedDeps.recordAuditLog({
      action: `mux_webhook_${eventType.replace(/\./g, '_')}`,
      entityId: video.id,
      metadata: {
        mux_event_id: eventId,
        mux_idempotency_key: idempotencyKey,
        mux_event_type: eventType,
        mux_asset_id: patch.mux_asset_id ?? null,
        mux_playback_id: patch.mux_playback_id ?? null,
        processing_status: nextStatus,
        duration_seconds: patch.duration_seconds ?? null,
      },
    });
  } catch {
    return jsonResponse(500, {
      ok: false,
      code: 'VIDEO_WEBHOOK_UPDATE_FAILED',
      message: 'Failed to persist Mux webhook state.',
    });
  }

  return jsonResponse(200, {
    ok: true,
    processed: true,
    videoId: video.id,
    eventType,
    processingStatus: nextStatus,
  });
}
