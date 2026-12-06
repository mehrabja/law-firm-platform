# Phase 8 Report — Mux Video Upload & Streaming

**Date:** 2026-12-06  
**Status:** Completed (Code & Automated Verification Passed; Live Mux Credentials Required for End-to-End Production Upload/Streaming)

---

## 1. Completed Deliverables

### A. Provider-Agnostic Mux Serverless Core (`src/lib/mux/`) + Dual Vercel/Netlify Entrypoints
- **`src/lib/mux/muxSecurity.ts`**:
  - Cryptographic `verifyMuxWebhookSignature` using Node `crypto.createHmac('sha256', ...)` + `crypto.timingSafeEqual` over the exact raw unparsed request body (`t=<unix>,v1=<hex>`), supporting Mux secret-rotation headers and enforcing a 5-minute replay tolerance (`300s`).
  - Strict `isValidMuxPlaybackId`, `buildMuxThumbnailUrl`, `formatDurationDisplay`, server-only `resolveMuxApiCredentials`, non-wildcard `resolveAllowedRequestOrigin` / `resolveMuxCorsOrigin`, and monotonic `canWebhookTransitionProcessingStatus` guard.
- **`src/lib/mux/createUploadHandler.ts`**:
  - Pure Web Standard `handleMuxCreateUpload(request, deps?)`: verifies Supabase Bearer JWT via `auth.getUser(token)`, enforces active profile role (`admin`, `editor`, `lawyer` — denies `reviewer` and inactive users with `403`), enforces Migration 005 RLS ownership scoping for `lawyer` and non-published edit limits for `editor`/`lawyer`, calls `POST https://api.mux.com/video/v1/uploads` with `playback_policy: ['public']`, `passthrough: videoId`, and non-wildcard `cors_origin`, records `mux_upload_id` and `processing_status = 'uploading'`, logs to `activity_logs`, and returns only `{ ok, videoId, uploadId, uploadUrl, processingStatus, message }` with zero credential leakage.
- **`src/lib/mux/webhookHandler.ts`**:
  - Pure Web Standard `handleMuxWebhook(request, deps?)`: reads raw unparsed body (`await request.text()`) before JSON parsing, verifies `Mux-Signature`, enforces idempotency via `educational_videos.last_mux_event_id`, prevents out-of-order regressions from `ready`, handles `video.upload.asset_created`, `video.asset.ready`, `video.asset.errored`, `video.upload.errored`, and `video.upload.cancelled`, and logs transitions to `activity_logs`.
- **Dual Hosting Adapters (Identical Runtime Behavior)**:
  - Vercel: `api/mux-create-upload.ts` (`/api/mux-create-upload`), `api/mux-webhook.ts` (`/api/mux-webhook`).
  - Netlify: `netlify/functions/mux-create-upload.ts` (`/.netlify/functions/mux-create-upload`), `netlify/functions/mux-webhook.ts` (`/.netlify/functions/mux-webhook`).

### B. Admin Videos CMS & Direct-to-Mux Uploader
- **`src/admin/muxClient.ts`**: Video MIME/size validation (MP4/MOV/WebM/MKV up to 2 GB), auto-detecting `requestMuxDirectUpload` (tries `/api/mux-create-upload`, falls back to `/.netlify/functions/mux-create-upload`, or honors `PUBLIC_MUX_UPLOAD_ENDPOINT`), and `uploadVideoFileDirectToMux` streaming directly from browser to Mux via `XMLHttpRequest` `PUT` with live progress percentage, cancellation, and retry support.
- **`src/admin/components/cms/VideosManager.tsx`**: Full Persian RTL CRUD for `educational_videos` (including `video_practice_areas` & `video_related_articles` relations, `MediaPickerModal` cover selection, key takeaways, SEO fields, Mux processing status refresh, publish-readiness warning, and admin-only auto rebuild trigger via `notifyAdminPublishTrigger`).
- Wired `'videos'` into `src/admin/AdminApp.tsx` and added `'video'` entity permission scoping to `src/admin/cmsUtils.ts`.

### C. Public Lazy-Loaded Mux Video Player & Repository Integration
- Updated `src/types/content.ts` and `src/lib/repositories/publicContent.ts` to map live Mux `playbackId`, `processingStatus`, and automatic Mux thumbnail fallback (`https://image.mux.com/<playbackId>/thumbnail.webp?time=2`) when no custom cover is set.
- Created `src/components/media/MuxVideoPlayer.astro` (zero React hydration): renders static cover + play affordance initially, lazily loads `@mux/mux-player` ESM web component ONLY on Play click, mounts `<mux-player>` safely via DOM APIs (zero `innerHTML`) with validated `playback-id`, and displays honest Persian preview/processing notices for non-ready/demo videos.
- Upgraded `src/pages/videos/index.astro`, `src/pages/videos/[slug].astro`, and `src/components/cards/VideoCard.astro` to load asynchronously from `@/lib/repositories/publicContent`.
- Cleaned up 5 stray 0-byte `%5Bslug%5D.astro` files from snapshot restoration so static build output returns cleanly to 43 HTML routes.

---

## 2. Verification & Remaining Real-World Requirements

- **Automated Tests:** Verified `src/lib/mux/phase8.test.ts` alongside all 7 prior test suites (webhook HMAC signature validation, RBAC/ownership scoping, idempotency, monotonic transitions, Vercel→Netlify fallback, and zero secret exposure in client/public source trees).
- **Build & Type Checks:** `npm run lint` (`astro check`) and `npm run build` executed cleanly with zero errors, zero warnings, zero hints, and zero secret leaks in `dist/`.
- **Pending Live Environment Configuration:** End-to-end live video transcoding and streaming requires configuring `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET`, `PUBLIC_SITE_URL`, and `SUPABASE_SECRET_KEY` on Vercel or Netlify and registering the webhook URL in the Mux Dashboard (documented in `docs/mux-video-setup.md`).
