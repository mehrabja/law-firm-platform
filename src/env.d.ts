/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL?: string;
  readonly PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly PUBLIC_SITE_URL?: string;
  readonly PUBLIC_PRELAUNCH_MODE?: string;
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
  readonly PUBLIC_CONSULTATION_ENDPOINT?: string;
  readonly PUBLIC_PUBLISH_ENDPOINT?: string;
  readonly PUBLIC_MUX_UPLOAD_ENDPOINT?: string;
}
