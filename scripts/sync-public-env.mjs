import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Strictly allowlisted browser-safe public environment variables to bridge
 * from Astro/Vite startup process.env into ignored `.env.local`.
 *
 * SECURITY:
 * - NEVER include SUPABASE_SECRET_KEY, MUX_TOKEN_SECRET, TURNSTILE_SECRET_KEY,
 *   DEPLOY_BUILD_HOOK_URL, GEMINI_API_KEY, or any other server-only secret.
 * - NEVER log, print, or expose actual variable values.
 */
export const ALLOWED_PUBLIC_ENV_KEYS = Object.freeze([
  'PUBLIC_SUPABASE_URL',
  'PUBLIC_SUPABASE_PUBLISHABLE_KEY',
]);

const ALLOWED_KEY_SET = new Set(ALLOWED_PUBLIC_ENV_KEYS);

function sanitizeSingleLineEnvValue(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/[\r\n\0]/.test(trimmed)) {
    throw new Error('Environment variable value contains invalid control/newline characters.');
  }
  return trimmed;
}

function parseDotEnvEntries(rawContent) {
  const entries = new Map();
  for (const line of rawContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      entries.set(key, value);
    }
  }
  return entries;
}

function formatDotEnvValue(value) {
  if (/^[A-Za-z0-9._:/-]+$/.test(value)) {
    return value;
  }
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
  return `"${escaped}"`;
}

export function syncPublicEnvFile(options = {}) {
  const rootDir = options.rootDir ?? process.cwd();
  const envFilePath = path.join(rootDir, '.env.local');
  const sourceEnv = options.sourceEnv ?? process.env;

  const existingEntries = fs.existsSync(envFilePath)
    ? parseDotEnvEntries(fs.readFileSync(envFilePath, 'utf8'))
    : new Map();

  const mergedPublicEntries = new Map();
  for (const [existingKey, existingValue] of existingEntries.entries()) {
    // Preserve only PUBLIC_* entries from any existing .env.local; never persist server secrets.
    if (existingKey.startsWith('PUBLIC_') && existingValue.trim()) {
      mergedPublicEntries.set(existingKey, existingValue.trim());
    }
  }

  let updatedFromProcessEnv = false;
  for (const key of ALLOWED_PUBLIC_ENV_KEYS) {
    if (!ALLOWED_KEY_SET.has(key)) continue;
    const candidate = sanitizeSingleLineEnvValue(sourceEnv[key]);
    if (candidate) {
      mergedPublicEntries.set(key, candidate);
      updatedFromProcessEnv = true;
    }
  }

  if (mergedPublicEntries.size === 0) {
    return {
      written: false,
      envFilePath,
      hasUrl: false,
      hasPublishableKey: false,
      updatedFromProcessEnv: false,
    };
  }

  // Write `.env.local` only when we have process.env updates or when normalizing existing file
  if (updatedFromProcessEnv || fs.existsSync(envFilePath)) {
    const lines = [
      '# Auto-generated local Astro/Vite bridge for browser-safe PUBLIC_* variables only.',
      '# Ignored by Git (.env*). Never store server-only secret keys in this file.',
    ];

    for (const [key, val] of mergedPublicEntries.entries()) {
      if (!key.startsWith('PUBLIC_')) continue;
      lines.push(`${key}=${formatDotEnvValue(val)}`);
    }
    lines.push('');

    fs.writeFileSync(envFilePath, lines.join('\n'), { encoding: 'utf8', mode: 0o600 });
  }

  return {
    written: updatedFromProcessEnv || fs.existsSync(envFilePath),
    envFilePath,
    hasUrl: Boolean(mergedPublicEntries.get('PUBLIC_SUPABASE_URL')),
    hasPublishableKey: Boolean(mergedPublicEntries.get('PUBLIC_SUPABASE_PUBLISHABLE_KEY')),
    updatedFromProcessEnv,
  };
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const result = syncPublicEnvFile();
  // Safe diagnostic log: booleans/status only, NEVER actual values.
  console.log(
    `[env-bridge] .env.local synced=${result.written} PUBLIC_SUPABASE_URL=${result.hasUrl ? 'present' : 'missing'} PUBLIC_SUPABASE_PUBLISHABLE_KEY=${result.hasPublishableKey ? 'present' : 'missing'}`,
  );
}
