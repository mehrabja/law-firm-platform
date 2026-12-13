# Phase 9 Report — Consultation Forms & Visitor Interactions

**Date:** 2026-12-13  
**Status:** Implemented with built-in anti-abuse controls as the Production default; no third-party CAPTCHA required.

---

## 1. Completed Deliverables

### A. Provider-Agnostic Consultation & Optional Comments Serverless Layer
- **`src/lib/consultation/consultationValidation.ts`**:
  - Strict validation for consultation and comment payloads with control-character stripping, honeypot anti-bot trap detection, Persian/Arabic-Indic/international phone normalization (`normalizePersianPhone` → canonical E.164 `+98...`), and canonical `PreferredContactMethod` mapping (`phone`, `video`, `in_person`, `email`).
- **`src/lib/consultation/turnstile.ts`**:
  - Proxy-aware IP extraction, one-way salted HMAC-SHA256 IP hashing (raw IPs are never stored), in-memory sliding-window limiting, and persistent atomic Supabase rate limiting.
  - Optional Cloudflare Turnstile verification remains available only as an explicit opt-in. Unless `REQUIRE_TURNSTILE=true`, no external CAPTCHA challenge is rendered and no request is sent to Cloudflare.
- **`src/lib/consultation/submitConsultationHandler.ts`** + **`submitCommentHandler.ts`**:
  - Web Standard handlers with strict non-wildcard CORS, body size limits, silent honeypot trap handling, dual-layer rate limiting (`429` + `Retry-After`), server-side Supabase inserts, sanitized non-PII `activity_logs` audit entries, and generic Persian confirmation responses echoing zero PII or database internals.
  - Comments endpoint strictly enforces `site_settings.comments_enabled` (default off → `403`) and saves accepted entries as `status = 'pending'`.
- **Dual Hosting Adapters (Vercel + Netlify)**:
  - Vercel: `api/submit-consultation.ts`, `api/submit-comment.ts`
  - Netlify: `netlify/functions/submit-consultation.ts`, `netlify/functions/submit-comment.ts`

### B. Live Public Consultation Form (Zero-React Static Astro)
- Created `src/lib/consultation/consultationClient.ts` with automatic `/api/submit-consultation` (Vercel) → `/.netlify/functions/submit-consultation` (Netlify) fallback.
- `src/components/conversion/ConsultationFormPreview.astro` renders accessible Persian validation, the honeypot field, loading/disabled submit guard, and clear success/error feedback banners.
- A Turnstile widget and its third-party script are rendered only when `REQUIRE_TURNSTILE=true` and a public Site Key is configured.

### C. Admin Consultation Triage & Comments Moderation Modules
- **`src/admin/components/cms/ConsultationsManager.tsx`**:
  - Role-scoped consultation queue and triage detail workspace: `admin` gets full queue filtering, lawyer assignment, status updates, confidential internal notes, direct `tel:`/`mailto:` quick actions, and deletion; `lawyer` is strictly scoped to `assigned_lawyer_id = profile.lawyerId` and may update status/notes without reassigning or deleting.
- **`src/admin/components/cms/CommentsManager.tsx`**:
  - Role-scoped comment moderation queue displaying `site_settings.comments_enabled` status; `admin` can approve/reject/spam/delete with `moderated_by` & `moderated_at` timestamps; `editor`/`reviewer` remain strictly read-only per Migration 005 RLS.
- Wired both modules into `src/admin/AdminApp.tsx`.

---

## 2. Verification & Remaining Live Requirements

- **Automated Tests:** `src/lib/consultation/phase9.test.ts` covers phone normalization, payload validation, honeypot trap, explicit Turnstile opt-in/skip behavior, in-memory & persistent rate limiting, non-PII responses, default-off comments toggle, Vercel → Netlify fallback, and static secret-boundary scanning.
- **Built-in Production Anti-Abuse Configuration:** Set `TRUSTED_PROXY_PLATFORM=vercel` and a dedicated random `CONSULTATION_RATE_LIMIT_SALT` in Vercel Production. Keep `REQUIRE_TURNSTILE=false` and leave both Turnstile keys empty for the default configuration.
- **Database:** The Production project must have migrations 001–009 applied; do not run demo seed data in Production.
