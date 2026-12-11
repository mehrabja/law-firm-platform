import { DEFAULT_SITE_CANONICAL_BASE, resolveCanonicalBase, resolvePrelaunchMode } from '../config';
import { resolveDeployHookConfig } from '../publish/deployHook';
import {
  validatePublicSupabaseEnv,
  validateServerSupabaseEnv,
  type EnvRecord,
} from '../supabase/env';

export type ReleaseTarget = 'staging' | 'production';

export type AuditSeverity = 'error' | 'warning';

export interface ReleaseCheckItem {
  readonly code: string;
  readonly severity: AuditSeverity;
  readonly message: string;
}

export interface ReleaseAuditReport {
  readonly target: ReleaseTarget;
  readonly ready: boolean;
  readonly errors: readonly ReleaseCheckItem[];
  readonly warnings: readonly ReleaseCheckItem[];
  readonly summary: {
    readonly canonicalBase: string;
    readonly prelaunchMode: boolean;
    readonly deployHookProvider: string | null;
    readonly turnstileRequired: boolean;
    readonly muxConfigured: boolean;
  };
}

/**
 * Evaluates whether an environment configuration is safe and complete for
 * deploying to either `staging` (prelaunch-protected) or `production` (live public launch).
 *
 * Pure function — never mutates process.env and never includes raw secret values in output.
 */
export function evaluateReleaseReadiness(
  env: EnvRecord & Record<string, string | undefined>,
  target: ReleaseTarget,
): ReleaseAuditReport {
  const errors: ReleaseCheckItem[] = [];
  const warnings: ReleaseCheckItem[] = [];

  // 1. Prevent any secret key prefix from leaking into PUBLIC_* variables
  for (const [key, value] of Object.entries(env)) {
    if (!key.startsWith('PUBLIC_') || !value) continue;
    const trimmed = value.trim();
    if (trimmed.startsWith('sb_secret_') || trimmed.includes('service_role')) {
      errors.push({
        code: 'PUBLIC_SECRET_LEAK',
        severity: 'error',
        message: `Forbidden server secret prefix detected in public variable ${key}.`,
      });
    }
  }

  // 2. Supabase Public & Server modern keys
  try {
    validatePublicSupabaseEnv(env);
  } catch (err) {
    errors.push({
      code: 'SUPABASE_PUBLIC_ENV',
      severity: 'error',
      message: err instanceof Error ? err.message : 'Invalid public Supabase environment.',
    });
  }

  try {
    validateServerSupabaseEnv(env);
  } catch (err) {
    errors.push({
      code: 'SUPABASE_SERVER_ENV',
      severity: 'error',
      message: err instanceof Error ? err.message : 'Invalid server Supabase environment.',
    });
  }

  // 3. Canonical domain & Prelaunch safety gate
  const canonicalBase = resolveCanonicalBase(env);
  const prelaunchMode = resolvePrelaunchMode(env);
  const strictBuild = (env.STRICT_SUPABASE_BUILD ?? '').trim().toLowerCase() === 'true';

  if (target === 'production') {
    if (!env.PUBLIC_SITE_URL?.trim() || canonicalBase === DEFAULT_SITE_CANONICAL_BASE) {
      errors.push({
        code: 'PROD_PLACEHOLDER_DOMAIN',
        severity: 'error',
        message:
          'PUBLIC_SITE_URL must be set to the firm’s real HTTPS production domain before launch.',
      });
    } else if (!canonicalBase.startsWith('https://')) {
      errors.push({
        code: 'PROD_NON_HTTPS_SITE_URL',
        severity: 'error',
        message: 'PUBLIC_SITE_URL must use HTTPS in production.',
      });
    }

    if (prelaunchMode) {
      warnings.push({
        code: 'PROD_PRELAUNCH_STILL_ON',
        severity: 'warning',
        message:
          'PUBLIC_PRELAUNCH_MODE is still enabled (noindex + Disallow: /). Set PUBLIC_PRELAUNCH_MODE=false only when ready for public search indexing.',
      });
    }

    if (!strictBuild) {
      errors.push({
        code: 'PROD_STRICT_BUILD_DISABLED',
        severity: 'error',
        message:
          'STRICT_SUPABASE_BUILD must be set to "true" in production CI/CD so builds never silently fall back to demo data.',
      });
    }
  } else {
    // Staging must keep prelaunch indexing protection enabled
    if (!prelaunchMode) {
      errors.push({
        code: 'STAGING_INDEXING_EXPOSED',
        severity: 'error',
        message:
          'Staging deployments must keep PUBLIC_PRELAUNCH_MODE=true so staging URLs are never indexed.',
      });
    }
  }

  // 4. Provider-agnostic Deploy/Build Hook (Vercel or Netlify)
  const deployHook = resolveDeployHookConfig(env);
  if (!deployHook.valid) {
    const item: ReleaseCheckItem = {
      code: 'DEPLOY_HOOK_MISSING',
      severity: target === 'production' ? 'error' : 'warning',
      message: deployHook.error ?? 'Deploy build hook URL is not configured.',
    };
    if (item.severity === 'error') errors.push(item);
    else warnings.push(item);
  }

  // 5. Cloudflare Turnstile & Consultation Rate-Limit Salt
  const turnstileSiteKey = (env.PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
  const turnstileSecretKey = (env.TURNSTILE_SECRET_KEY ?? '').trim();
  const turnstileRequired = (env.REQUIRE_TURNSTILE ?? '').trim().toLowerCase() === 'true';
  const rateLimitSalt = (env.CONSULTATION_RATE_LIMIT_SALT ?? '').trim();

  if (target === 'production') {
    if (!turnstileSiteKey || !turnstileSecretKey) {
      errors.push({
        code: 'TURNSTILE_MISSING',
        severity: 'error',
        message:
          'Both PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are required in production to protect /consultation.',
      });
    }
    if (!turnstileRequired) {
      errors.push({
        code: 'TURNSTILE_NOT_FAIL_CLOSED',
        severity: 'error',
        message: 'REQUIRE_TURNSTILE must be set to "true" in production so spam protection fails closed.',
      });
    }
    if (rateLimitSalt.length < 16) {
      errors.push({
        code: 'RATE_LIMIT_SALT_WEAK',
        severity: 'error',
        message:
          'CONSULTATION_RATE_LIMIT_SALT must be set to a random secret (>= 16 chars) in production.',
      });
    }

    const trustedProxyPlatform = (env.TRUSTED_PROXY_PLATFORM ?? '').trim().toLowerCase();
    if (!['cloudflare', 'netlify', 'vercel'].includes(trustedProxyPlatform)) {
      errors.push({
        code: 'TRUSTED_PROXY_PLATFORM_INVALID',
        severity: 'error',
        message:
          'TRUSTED_PROXY_PLATFORM must explicitly match the production ingress proxy: cloudflare, netlify, or vercel.',
      });
    }

    if (
      trustedProxyPlatform === 'netlify' &&
      (env.APP_DEPLOY_ENV ?? '').trim().toLowerCase() !== 'production'
    ) {
      errors.push({
        code: 'NETLIFY_APP_DEPLOY_ENV_MISSING',
        severity: 'error',
        message:
          'APP_DEPLOY_ENV=production must be set with Functions scope for Netlify Production. Configure context-specific Preview/Staging values explicitly.',
      });
    }
  } else if (!turnstileSiteKey || !turnstileSecretKey) {
    warnings.push({
      code: 'STAGING_TURNSTILE_OPTIONAL',
      severity: 'warning',
      message: 'Turnstile keys are not set on staging (recommended to test with Cloudflare test keys).',
    });
  }

  // 6. Mux Video credentials (optional warning if firm does not upload videos immediately, required for video workflow)
  const muxTokenId = (env.MUX_TOKEN_ID ?? '').trim();
  const muxTokenSecret = (env.MUX_TOKEN_SECRET ?? '').trim();
  const muxWebhookSecret = (env.MUX_WEBHOOK_SECRET ?? '').trim();
  const muxConfigured = Boolean(muxTokenId && muxTokenSecret && muxWebhookSecret);

  if (!muxConfigured) {
    warnings.push({
      code: 'MUX_NOT_CONFIGURED',
      severity: 'warning',
      message:
        'Mux credentials (MUX_TOKEN_ID, MUX_TOKEN_SECRET, MUX_WEBHOOK_SECRET) are incomplete; video uploads remain disabled until configured.',
    });
  }

  return {
    target,
    ready: errors.length === 0,
    errors,
    warnings,
    summary: {
      canonicalBase,
      prelaunchMode,
      deployHookProvider: deployHook.valid ? deployHook.provider : null,
      turnstileRequired,
      muxConfigured,
    },
  };
}
