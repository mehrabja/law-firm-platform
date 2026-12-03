# Production Font Assets (`public/fonts/`)

## Development vs. Production Font Strategy

- **Current Development Setup:** `src/layouts/BaseLayout.astro` loads **Vazirmatn** (SIL Open Font License 1.1) and **Cormorant Garamond** from Google Fonts with immediate system fallbacks (`'Vazirmatn', 'Vazir', 'Segoe UI', Tahoma, system-ui, sans-serif`).
- **Recommended Production Configuration (Self-Hosted Licensed WOFF2):** For production deployment, self-hosting licensed `.woff2` font files directly inside `public/fonts/` is **strongly recommended** to eliminate third-party CDN latency, avoid external font blocking in restricted networks, improve Largest Contentful Paint (LCP), and maintain strict visitor privacy.

> **Licensing Policy:** Never commit unlicensed commercial font files to the repository. Only commit open-source fonts (e.g., Vazirmatn under SIL OFL 1.1) or properly licensed commercial Persian typefaces (e.g., IRANYekanX, YekanBakh) covered by a verified domain license.

## Steps to Switch to Self-Hosted Production Fonts

1. Place your verified `.woff2` files in `public/fonts/` (for example: `Vazirmatn-Regular.woff2`, `Vazirmatn-Medium.woff2`, `Vazirmatn-SemiBold.woff2`, `Vazirmatn-Bold.woff2`).
2. Add `@font-face` declarations with `font-display: swap;` at the top of `src/styles/tokens.css`.
3. Update `--brand-font-sans` and `--brand-font-display` in `src/styles/tokens.css` (mapped automatically to Tailwind v4 `--font-sans` / `--font-display` via `@theme inline`).
4. Add `<link rel="preload" href="/fonts/Vazirmatn-Regular.woff2" as="font" type="font/woff2" crossorigin />` and remove the Google Fonts `<link>` tags from `src/layouts/BaseLayout.astro`.
