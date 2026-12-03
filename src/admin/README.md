# Isolated Admin Dashboard Location (`src/admin/`)

This directory is reserved for the custom Persian RTL CMS administration panel scheduled for **Phase 5** and **Phase 6**.

## Architectural Rules
- React 19 is mounted exclusively via an isolated Astro entry page (`/admin` using `client:only="react"`).
- Public Astro pages must never import admin dashboard components or admin state dependencies.
- All administrative pages must include `<meta name="robots" content="noindex, nofollow" />`.
- No authentication, Supabase client, or CRUD forms are implemented in Phase 2.
