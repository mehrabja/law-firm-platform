import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { TypedSupabaseClient } from '../supabase/client';
import {
  buildMuxThumbnailUrl,
  buildMuxWebhookSignatureHeader,
  canWebhookTransitionProcessingStatus,
  formatDurationDisplay,
  isValidMuxPlaybackId,
  verifyMuxWebhookSignature,
} from './muxSecurity';
import {
  handleMuxCreateUpload,
  type ExistingVideoRecord,
  type MuxUploadActor,
} from './createUploadHandler';
import {
  handleMuxWebhook,
  type MuxWebhookVideoPatch,
  type MuxWebhookVideoRow,
} from './webhookHandler';
import {
  requestMuxDirectUpload,
  resolveMuxUploadEndpoints,
  validateVideoUploadFile,
} from '../../admin/muxClient';

const SAMPLE_VIDEO_UUID = '11111111-2222-4333-8444-555555555555';
const SAMPLE_LAWYER_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const OTHER_LAWYER_UUID = '99999999-8888-4777-8666-555555555555';

const BASE_ENV = {
  PUBLIC_SITE_URL: 'https://mizan-law.ir',
  MUX_TOKEN_ID: 'mux-token-id-test',
  MUX_TOKEN_SECRET: 'mux-token-secret-very-private',
  MUX_WEBHOOK_SECRET: 'whsec_test_mux_signing_secret_123456',
};

function makeActor(overrides: Partial<MuxUploadActor> = {}): MuxUploadActor {
  return {
    userId: 'user-admin-1',
    role: 'admin',
    isActive: true,
    lawyerId: null,
    ...overrides,
  };
}

function makeExistingVideo(overrides: Partial<ExistingVideoRecord> = {}): ExistingVideoRecord {
  return {
    id: SAMPLE_VIDEO_UUID,
    status: 'draft',
    createdBy: 'user-admin-1',
    presenterLawyerId: SAMPLE_LAWYER_UUID,
    ...overrides,
  };
}

function collectFilesRecursively(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...collectFilesRecursively(full));
    } else if (/\.(ts|tsx|astro|js|mjs)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

/* =========================== 1. MUX SECURITY UTILITIES =========================== */

test('verifyMuxWebhookSignature accepts valid HMAC-SHA256 signature and rotation headers', () => {
  const now = 1_750_000_000;
  const rawBody = JSON.stringify({ id: 'evt_1', type: 'video.asset.ready', data: {} });
  const header = buildMuxWebhookSignatureHeader(rawBody, BASE_ENV.MUX_WEBHOOK_SECRET, now - 20);

  const valid = verifyMuxWebhookSignature(rawBody, header, BASE_ENV.MUX_WEBHOOK_SECRET, now);
  assert.equal(valid.valid, true);
  assert.equal(valid.timestamp, now - 20);

  // Rotation header with an old invalid v1 plus current valid v1
  const rotatedHeader = `t=${now - 10},v1=${'0'.repeat(64)},v1=${header.split('v1=')[1]}`;
  // Recompute with exact matching timestamp
  const rotatedValid = verifyMuxWebhookSignature(
    rawBody,
    `t=${now - 20},v1=${'a'.repeat(64)},v1=${header.split('v1=')[1]}`,
    BASE_ENV.MUX_WEBHOOK_SECRET,
    now,
  );
  assert.equal(rotatedValid.valid, true);
  assert.equal(
    verifyMuxWebhookSignature(rawBody, rotatedHeader, BASE_ENV.MUX_WEBHOOK_SECRET, now).valid,
    false,
  );
});

test('verifyMuxWebhookSignature rejects tampered body, wrong secret, missing header, and expired timestamps', () => {
  const now = 1_750_000_000;
  const rawBody = '{"id":"evt_2","type":"video.asset.ready"}';
  const header = buildMuxWebhookSignatureHeader(rawBody, BASE_ENV.MUX_WEBHOOK_SECRET, now);

  const tampered = verifyMuxWebhookSignature(
    `${rawBody} `,
    header,
    BASE_ENV.MUX_WEBHOOK_SECRET,
    now,
  );
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, 'signature_mismatch');

  const wrongSecret = verifyMuxWebhookSignature(rawBody, header, 'wrong_secret', now);
  assert.equal(wrongSecret.valid, false);
  assert.equal(wrongSecret.reason, 'signature_mismatch');

  const missingHeader = verifyMuxWebhookSignature(rawBody, null, BASE_ENV.MUX_WEBHOOK_SECRET, now);
  assert.equal(missingHeader.valid, false);
  assert.equal(missingHeader.reason, 'missing_header');

  const expiredHeader = buildMuxWebhookSignatureHeader(
    rawBody,
    BASE_ENV.MUX_WEBHOOK_SECRET,
    now - 360,
  );
  const expired = verifyMuxWebhookSignature(
    rawBody,
    expiredHeader,
    BASE_ENV.MUX_WEBHOOK_SECRET,
    now,
  );
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'timestamp_expired');
});

test('playback ID validation, Mux poster URL builder, duration formatting, and monotonic transitions', () => {
  assert.equal(isValidMuxPlaybackId('DS00Spx1CV902MCtPj5WknGlR102V5HFkDe'), true);
  assert.equal(isValidMuxPlaybackId('short'), false);
  assert.equal(isValidMuxPlaybackId('bad/id?inject=1'), false);

  assert.equal(
    buildMuxThumbnailUrl('DS00Spx1CV902MCtPj5WknGlR102V5HFkDe', 5),
    'https://image.mux.com/DS00Spx1CV902MCtPj5WknGlR102V5HFkDe/thumbnail.webp?time=5',
  );
  assert.equal(buildMuxThumbnailUrl('javascript:alert(1)'), null);

  assert.equal(formatDurationDisplay(0), '00:00');
  assert.equal(formatDurationDisplay(860.4), '14:20');
  assert.equal(formatDurationDisplay(3665), '1:01:05');

  assert.equal(canWebhookTransitionProcessingStatus('uploading', 'processing'), true);
  assert.equal(canWebhookTransitionProcessingStatus('processing', 'ready'), true);
  assert.equal(canWebhookTransitionProcessingStatus('ready', 'processing'), false);
  assert.equal(canWebhookTransitionProcessingStatus('ready', 'uploading'), false);
  assert.equal(canWebhookTransitionProcessingStatus('ready', 'errored'), false);
});

/* =========================== 2. MUX CREATE UPLOAD HANDLER =========================== */

test('handleMuxCreateUpload rejects GET, unauthenticated requests, reviewers, inactive users, and out-of-scope lawyers', async () => {
  const getRes = await handleMuxCreateUpload(
    new Request('https://mizan-law.ir/api/mux-create-upload', { method: 'GET' }),
    { env: BASE_ENV },
  );
  assert.equal(getRes.status, 405);

  const noAuthRes = await handleMuxCreateUpload(
    new Request('https://mizan-law.ir/api/mux-create-upload', {
      method: 'POST',
      body: JSON.stringify({ videoId: SAMPLE_VIDEO_UUID }),
    }),
    { env: BASE_ENV },
  );
  assert.equal(noAuthRes.status, 401);

  const reviewerRes = await handleMuxCreateUpload(
    new Request('https://mizan-law.ir/api/mux-create-upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid.jwt.token' },
      body: JSON.stringify({ videoId: SAMPLE_VIDEO_UUID }),
    }),
    {
      env: BASE_ENV,
      verifyBearerUser: async () => ({ userId: 'rev-1' }),
      getActorProfile: async () => makeActor({ userId: 'rev-1', role: 'reviewer' }),
      getVideoById: async () => makeExistingVideo(),
      createDraftVideo: async () => ({ id: SAMPLE_VIDEO_UUID }),
      attachMuxUpload: async () => {},
      recordAuditLog: async () => {},
    },
  );
  assert.equal(reviewerRes.status, 403);

  const otherLawyerRes = await handleMuxCreateUpload(
    new Request('https://mizan-law.ir/api/mux-create-upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid.jwt.token' },
      body: JSON.stringify({ videoId: SAMPLE_VIDEO_UUID }),
    }),
    {
      env: BASE_ENV,
      verifyBearerUser: async () => ({ userId: 'lawyer-user-2' }),
      getActorProfile: async () =>
        makeActor({ userId: 'lawyer-user-2', role: 'lawyer', lawyerId: OTHER_LAWYER_UUID }),
      getVideoById: async () =>
        makeExistingVideo({ createdBy: 'lawyer-user-1', presenterLawyerId: SAMPLE_LAWYER_UUID }),
      createDraftVideo: async () => ({ id: SAMPLE_VIDEO_UUID }),
      attachMuxUpload: async () => {},
      recordAuditLog: async () => {},
    },
  );
  assert.equal(otherLawyerRes.status, 403);

  // Editor cannot replace video on an already published record (matches Migration 005 RLS)
  const editorPublishedRes = await handleMuxCreateUpload(
    new Request('https://mizan-law.ir/api/mux-create-upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid.jwt.token' },
      body: JSON.stringify({ videoId: SAMPLE_VIDEO_UUID }),
    }),
    {
      env: BASE_ENV,
      verifyBearerUser: async () => ({ userId: 'editor-1' }),
      getActorProfile: async () => makeActor({ userId: 'editor-1', role: 'editor' }),
      getVideoById: async () => makeExistingVideo({ status: 'published' }),
      createDraftVideo: async () => ({ id: SAMPLE_VIDEO_UUID }),
      attachMuxUpload: async () => {},
      recordAuditLog: async () => {},
    },
  );
  assert.equal(editorPublishedRes.status, 403);
});

test('handleMuxCreateUpload creates a Mux Direct Upload with strict CORS, passthrough videoId, and zero credential leaks', async () => {
  let capturedMuxBody: Record<string, unknown> | null = null;
  let capturedAuthHeader = '';
  let attachedRecord: { videoId: string; uploadId: string } | null = null;
  let auditedAction = '';

  const res = await handleMuxCreateUpload(
    new Request('https://mizan-law.ir/api/mux-create-upload', {
      method: 'POST',
      headers: {
        Origin: 'https://mizan-law.ir',
        Authorization: 'Bearer valid.jwt.token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ videoId: SAMPLE_VIDEO_UUID }),
    }),
    {
      env: BASE_ENV,
      verifyBearerUser: async () => ({ userId: 'lawyer-user-1' }),
      getActorProfile: async () =>
        makeActor({ userId: 'lawyer-user-1', role: 'lawyer', lawyerId: SAMPLE_LAWYER_UUID }),
      getVideoById: async () =>
        makeExistingVideo({
          status: 'draft',
          createdBy: 'lawyer-user-1',
          presenterLawyerId: SAMPLE_LAWYER_UUID,
        }),
      createDraftVideo: async () => ({ id: SAMPLE_VIDEO_UUID }),
      attachMuxUpload: async (videoId, uploadId) => {
        attachedRecord = { videoId, uploadId };
      },
      recordAuditLog: async (entry) => {
        auditedAction = entry.action;
      },
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        capturedAuthHeader = headers.get('Authorization') ?? '';
        capturedMuxBody = JSON.parse(String(init?.body ?? '{}'));
        return new Response(
          JSON.stringify({
            data: {
              id: 'mux_upload_abc123',
              url: 'https://storage.googleapis.com/video-storage-us-east1-uploads/signed-put-url',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch,
    },
  );

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://mizan-law.ir');
  assert.notEqual(res.headers.get('Access-Control-Allow-Origin'), '*');

  const rawText = await res.text();
  assert.equal(rawText.includes(BASE_ENV.MUX_TOKEN_ID), false);
  assert.equal(rawText.includes(BASE_ENV.MUX_TOKEN_SECRET), false);

  const json = JSON.parse(rawText);
  assert.equal(json.ok, true);
  assert.equal(json.videoId, SAMPLE_VIDEO_UUID);
  assert.equal(json.uploadId, 'mux_upload_abc123');
  assert.equal(json.processingStatus, 'uploading');

  assert.equal(capturedAuthHeader.startsWith('Basic '), true);
  assert.equal(capturedMuxBody?.['cors_origin'], 'https://mizan-law.ir');
  assert.deepEqual(capturedMuxBody?.['new_asset_settings'], {
    playback_policy: ['public'],
    passthrough: SAMPLE_VIDEO_UUID,
  });
  assert.deepEqual(attachedRecord, {
    videoId: SAMPLE_VIDEO_UUID,
    uploadId: 'mux_upload_abc123',
  });
  assert.equal(auditedAction, 'mux_direct_upload_created');
});

/* =========================== 3. MUX WEBHOOK HANDLER =========================== */

test('handleMuxWebhook rejects missing or tampered signatures and enforces idempotency & lifecycle transitions', async () => {
  const now = 1_750_000_000;
  let storedRow: MuxWebhookVideoRow = {
    id: SAMPLE_VIDEO_UUID,
    mux_upload_id: 'mux_upload_abc123',
    mux_asset_id: null,
    mux_playback_id: null,
    processing_status: 'uploading',
    last_mux_event_id: null,
    last_mux_event_digest: null,
  };
  let updateCount = 0;

  const webhookDeps = {
    env: BASE_ENV,
    nowSeconds: () => now,
    findVideoById: async (id: string) => (id === storedRow.id ? storedRow : null),
    findVideoByAssetId: async (assetId: string) =>
      assetId === storedRow.mux_asset_id ? storedRow : null,
    findVideoByUploadId: async (uploadId: string) =>
      uploadId === storedRow.mux_upload_id ? storedRow : null,
    updateVideo: async (_videoId: string, patch: MuxWebhookVideoPatch) => {
      updateCount += 1;
      storedRow = {
        ...storedRow,
        ...patch,
      };
    },
    recordAuditLog: async () => {},
  };

  // A) Invalid signature rejected with 401
  const badSigRes = await handleMuxWebhook(
    new Request('https://mizan-law.ir/api/mux-webhook', {
      method: 'POST',
      headers: { 'Mux-Signature': `t=${now},v1=${'0'.repeat(64)}` },
      body: JSON.stringify({ id: 'evt_bad', type: 'video.asset.ready', data: {} }),
    }),
    webhookDeps,
  );
  assert.equal(badSigRes.status, 401);
  assert.equal(updateCount, 0);

  // B) video.upload.asset_created -> processing
  const assetCreatedBody = JSON.stringify({
    id: 'evt_asset_created_1',
    type: 'video.upload.asset_created',
    data: {
      id: 'mux_upload_abc123',
      asset_id: 'mux_asset_xyz789',
      new_asset_settings: { passthrough: SAMPLE_VIDEO_UUID },
    },
  });
  const assetCreatedRes = await handleMuxWebhook(
    new Request('https://mizan-law.ir/api/mux-webhook', {
      method: 'POST',
      headers: {
        'Mux-Signature': buildMuxWebhookSignatureHeader(
          assetCreatedBody,
          BASE_ENV.MUX_WEBHOOK_SECRET,
          now,
        ),
      },
      body: assetCreatedBody,
    }),
    webhookDeps,
  );
  assert.equal(assetCreatedRes.status, 200);
  assert.equal(storedRow.processing_status, 'processing');
  assert.equal(storedRow.mux_asset_id, 'mux_asset_xyz789');
  assert.equal(updateCount, 1);

  // C) video.asset.ready -> ready + playbackId + duration
  const assetReadyBody = JSON.stringify({
    id: 'evt_asset_ready_2',
    type: 'video.asset.ready',
    data: {
      id: 'mux_asset_xyz789',
      upload_id: 'mux_upload_abc123',
      passthrough: SAMPLE_VIDEO_UUID,
      duration: 860.4,
      playback_ids: [{ id: 'DS00Spx1CV902MCtPj5WknGlR102V5HFkDe', policy: 'public' }],
    },
  });
  const assetReadyRes = await handleMuxWebhook(
    new Request('https://mizan-law.ir/api/mux-webhook', {
      method: 'POST',
      headers: {
        'Mux-Signature': buildMuxWebhookSignatureHeader(
          assetReadyBody,
          BASE_ENV.MUX_WEBHOOK_SECRET,
          now,
        ),
      },
      body: assetReadyBody,
    }),
    webhookDeps,
  );
  assert.equal(assetReadyRes.status, 200);
  assert.equal(storedRow.processing_status, 'ready');
  assert.equal(storedRow.mux_playback_id, 'DS00Spx1CV902MCtPj5WknGlR102V5HFkDe');
  assert.equal(updateCount, 2);

  // D) Duplicate event delivery is idempotent (no additional DB mutation)
  const dupRes = await handleMuxWebhook(
    new Request('https://mizan-law.ir/api/mux-webhook', {
      method: 'POST',
      headers: {
        'Mux-Signature': buildMuxWebhookSignatureHeader(
          assetReadyBody,
          BASE_ENV.MUX_WEBHOOK_SECRET,
          now,
        ),
      },
      body: assetReadyBody,
    }),
    webhookDeps,
  );
  assert.equal(dupRes.status, 200);
  const dupJson = (await dupRes.json()) as { duplicate?: boolean };
  assert.equal(dupJson.duplicate, true);
  assert.equal(updateCount, 2);

  // E) Out-of-order delayed asset_created cannot downgrade `ready` back to `processing`
  const lateCreatedBody = JSON.stringify({
    id: 'evt_late_created_3',
    type: 'video.upload.asset_created',
    data: {
      id: 'mux_upload_abc123',
      asset_id: 'mux_asset_xyz789',
      new_asset_settings: { passthrough: SAMPLE_VIDEO_UUID },
    },
  });
  const lateRes = await handleMuxWebhook(
    new Request('https://mizan-law.ir/api/mux-webhook', {
      method: 'POST',
      headers: {
        'Mux-Signature': buildMuxWebhookSignatureHeader(
          lateCreatedBody,
          BASE_ENV.MUX_WEBHOOK_SECRET,
          now,
        ),
      },
      body: lateCreatedBody,
    }),
    webhookDeps,
  );
  assert.equal(lateRes.status, 200);
  assert.equal(storedRow.processing_status, 'ready');
  assert.equal(updateCount, 2);
});

test('handleMuxWebhook marks video errored on video.asset.errored', async () => {
  const now = 1_750_000_000;
  let storedRow: MuxWebhookVideoRow = {
    id: SAMPLE_VIDEO_UUID,
    mux_upload_id: 'mux_upload_err',
    mux_asset_id: 'mux_asset_err',
    mux_playback_id: null,
    processing_status: 'processing',
    last_mux_event_id: null,
    last_mux_event_digest: null,
  };

  const errBody = JSON.stringify({
    id: 'evt_asset_err_1',
    type: 'video.asset.errored',
    data: {
      id: 'mux_asset_err',
      upload_id: 'mux_upload_err',
      passthrough: SAMPLE_VIDEO_UUID,
    },
  });

  const res = await handleMuxWebhook(
    new Request('https://mizan-law.ir/.netlify/functions/mux-webhook', {
      method: 'POST',
      headers: {
        'Mux-Signature': buildMuxWebhookSignatureHeader(
          errBody,
          BASE_ENV.MUX_WEBHOOK_SECRET,
          now,
        ),
      },
      body: errBody,
    }),
    {
      env: BASE_ENV,
      nowSeconds: () => now,
      findVideoById: async () => storedRow,
      findVideoByAssetId: async () => storedRow,
      findVideoByUploadId: async () => storedRow,
      updateVideo: async (_id, patch) => {
        storedRow = { ...storedRow, ...patch };
      },
      recordAuditLog: async () => {},
    },
  );

  assert.equal(res.status, 200);
  assert.equal(storedRow.processing_status, 'errored');
});

test('Mux handlers enforce request size limits using UTF-8 byte counts', async () => {
  const oversizedUploadBody = JSON.stringify({ title: 'آ'.repeat(9_000) });
  assert.ok(oversizedUploadBody.length < 16_384);
  assert.ok(new TextEncoder().encode(oversizedUploadBody).byteLength > 16_384);

  const uploadRes = await handleMuxCreateUpload(
    new Request('https://mizan-law.ir/api/mux-create-upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid.jwt.token' },
      body: oversizedUploadBody,
    }),
    { env: BASE_ENV },
  );
  assert.equal(uploadRes.status, 413);

  const oversizedWebhookBody = JSON.stringify({ note: 'آ'.repeat(140_000) });
  assert.ok(oversizedWebhookBody.length < 262_144);
  assert.ok(new TextEncoder().encode(oversizedWebhookBody).byteLength > 262_144);

  const webhookRes = await handleMuxWebhook(
    new Request('https://mizan-law.ir/api/mux-webhook', {
      method: 'POST',
      body: oversizedWebhookBody,
    }),
    { env: BASE_ENV },
  );
  assert.equal(webhookRes.status, 413);
});

test('Mux webhook uses a signed-body SHA-256 idempotency key when event ID is absent', async () => {
  const now = 1_750_000_000;
  let storedRow: MuxWebhookVideoRow = {
    id: SAMPLE_VIDEO_UUID,
    mux_upload_id: 'mux_upload_no_event_id',
    mux_asset_id: null,
    mux_playback_id: null,
    processing_status: 'uploading',
    last_mux_event_id: null,
    last_mux_event_digest: null,
  };
  let updateCount = 0;
  const rawBody = JSON.stringify({
    type: 'video.upload.asset_created',
    data: {
      id: 'mux_upload_no_event_id',
      asset_id: 'mux_asset_no_event_id',
      new_asset_settings: { passthrough: SAMPLE_VIDEO_UUID },
    },
  });
  const deps = {
    env: BASE_ENV,
    nowSeconds: () => now,
    findVideoById: async (id: string) => (id === storedRow.id ? storedRow : null),
    findVideoByAssetId: async () => null,
    findVideoByUploadId: async () => storedRow,
    updateVideo: async (_id: string, patch: MuxWebhookVideoPatch) => {
      updateCount += 1;
      storedRow = { ...storedRow, ...patch };
    },
    recordAuditLog: async () => {},
  };
  const makeRequest = () =>
    new Request('https://mizan-law.ir/api/mux-webhook', {
      method: 'POST',
      headers: {
        'Mux-Signature': buildMuxWebhookSignatureHeader(
          rawBody,
          BASE_ENV.MUX_WEBHOOK_SECRET,
          now,
        ),
      },
      body: rawBody,
    });

  const first = await handleMuxWebhook(makeRequest(), deps);
  assert.equal(first.status, 200);
  assert.equal(storedRow.last_mux_event_id, null);
  assert.equal(String(storedRow.last_mux_event_digest).startsWith('sha256:'), true);
  assert.equal(updateCount, 1);

  const second = await handleMuxWebhook(makeRequest(), deps);
  assert.equal(second.status, 200);
  assert.equal(((await second.json()) as { duplicate?: boolean }).duplicate, true);
  assert.equal(updateCount, 1);
});

test('ID-less Mux delivery does not overwrite prior event ID replay protection', async () => {
  const now = 1_750_000_000;
  let storedRow: MuxWebhookVideoRow = {
    id: SAMPLE_VIDEO_UUID,
    mux_upload_id: 'mux_upload_replay_guard',
    mux_asset_id: null,
    mux_playback_id: null,
    processing_status: 'uploading',
    last_mux_event_id: null,
    last_mux_event_digest: null,
  };
  let updateCount = 0;
  const deps = {
    env: BASE_ENV,
    nowSeconds: () => now,
    findVideoById: async () => storedRow,
    findVideoByAssetId: async () => storedRow,
    findVideoByUploadId: async () => storedRow,
    updateVideo: async (_id: string, patch: MuxWebhookVideoPatch) => {
      updateCount += 1;
      storedRow = { ...storedRow, ...patch };
    },
    recordAuditLog: async () => {},
  };
  const eventWithId = JSON.stringify({
    id: 'evt_asset_created_preserved',
    type: 'video.upload.asset_created',
    data: {
      id: 'mux_upload_replay_guard',
      asset_id: 'mux_asset_replay_guard',
      new_asset_settings: { passthrough: SAMPLE_VIDEO_UUID },
    },
  });
  const eventWithoutId = JSON.stringify({
    type: 'video.asset.ready',
    data: {
      id: 'mux_asset_replay_guard',
      upload_id: 'mux_upload_replay_guard',
      passthrough: SAMPLE_VIDEO_UUID,
      duration: 120,
      playback_ids: [{ id: 'DS00Spx1CV902MCtPj5WknGlR102V5HFkDe', policy: 'public' }],
    },
  });
  const deliver = (body: string) =>
    handleMuxWebhook(
      new Request('https://mizan-law.ir/api/mux-webhook', {
        method: 'POST',
        headers: {
          'Mux-Signature': buildMuxWebhookSignatureHeader(
            body,
            BASE_ENV.MUX_WEBHOOK_SECRET,
            now,
          ),
        },
        body,
      }),
      deps,
    );

  const first = await deliver(eventWithId);
  assert.equal(first.status, 200);
  assert.equal(storedRow.last_mux_event_id, 'evt_asset_created_preserved');
  assert.equal(storedRow.last_mux_event_digest, null);
  assert.equal(updateCount, 1);

  const idless = await deliver(eventWithoutId);
  assert.equal(idless.status, 200);
  assert.equal(storedRow.last_mux_event_id, 'evt_asset_created_preserved');
  assert.equal(String(storedRow.last_mux_event_digest).startsWith('sha256:'), true);
  assert.equal(updateCount, 2);

  const replayId = await deliver(eventWithId);
  assert.equal(replayId.status, 200);
  assert.equal(((await replayId.json()) as { duplicate?: boolean }).duplicate, true);
  assert.equal(updateCount, 2);

  const replayIdless = await deliver(eventWithoutId);
  assert.equal(replayIdless.status, 200);
  assert.equal(((await replayIdless.json()) as { duplicate?: boolean }).duplicate, true);
  assert.equal(updateCount, 2);
});

/* =========================== 4. CLIENT FALLBACK & VALIDATION =========================== */

test('validateVideoUploadFile and requestMuxDirectUpload Vercel -> Netlify fallback', async () => {
  assert.equal(
    validateVideoUploadFile({ name: 'session.mp4', type: 'video/mp4', size: 1024 * 1024 }).valid,
    true,
  );
  assert.equal(
    validateVideoUploadFile({ name: 'script.js', type: 'application/javascript', size: 512 }).valid,
    false,
  );
  assert.equal(
    validateVideoUploadFile({
      name: 'huge.mp4',
      type: 'video/mp4',
      size: 3 * 1024 * 1024 * 1024,
    }).valid,
    false,
  );

  assert.deepEqual(resolveMuxUploadEndpoints(), [
    '/api/mux-create-upload',
    '/.netlify/functions/mux-create-upload',
  ]);

  const visited: string[] = [];
  const fakeClient = {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'fake-access-token' } },
        error: null,
      }),
    },
  } as unknown as TypedSupabaseClient;

  const result = await requestMuxDirectUpload(
    fakeClient,
    { videoId: SAMPLE_VIDEO_UUID },
    {
      fetchImpl: (async (url: string | URL | Request) => {
        const target = String(url);
        visited.push(target);
        if (target === '/api/mux-create-upload') {
          return new Response('Not Found', { status: 404 });
        }
        return new Response(
          JSON.stringify({
            ok: true,
            videoId: SAMPLE_VIDEO_UUID,
            uploadId: 'up_netlify_1',
            uploadUrl: 'https://storage.googleapis.com/mux-direct-upload/test',
            processingStatus: 'uploading',
            message: 'OK',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch,
    },
  );

  assert.deepEqual(visited, [
    '/api/mux-create-upload',
    '/.netlify/functions/mux-create-upload',
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.uploadId, 'up_netlify_1');
});

/* =========================== 5. STATIC SECRET BOUNDARY CHECK =========================== */

test('server-only Mux and Supabase secret env vars never appear in client/public source trees', () => {
  const forbiddenTokens = [
    'MUX_TOKEN_ID',
    'MUX_TOKEN_SECRET',
    'MUX_WEBHOOK_SECRET',
    'SUPABASE_SECRET_KEY',
  ];

  const clientDirs = [
    join(process.cwd(), 'src/admin'),
    join(process.cwd(), 'src/pages'),
    join(process.cwd(), 'src/components'),
    join(process.cwd(), 'src/lib/repositories'),
  ];

  const violations: string[] = [];
  for (const dir of clientDirs) {
    for (const filePath of collectFilesRecursively(dir)) {
      if (filePath.endsWith('.test.ts')) continue;
      const content = readFileSync(filePath, 'utf8');
      for (const token of forbiddenTokens) {
        if (content.includes(token)) {
          violations.push(`${filePath} contains ${token}`);
        }
      }
    }
  }

  assert.deepEqual(violations, []);
});
