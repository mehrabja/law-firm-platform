# Local Persian Font Assets (`public/fonts/`)

The design system currently configures **Vazirmatn** (SIL Open Font License 1.1) via Google Fonts with an immediate system fallback stack (`'Vazirmatn', 'Vazir', 'Segoe UI', Tahoma, system-ui, sans-serif`) and **Cormorant Garamond** for embedded Latin legal citations.

## Adding Self-Hosted Production Fonts (Optional / Recommended for Iran Local CDN)

To eliminate external font network dependency in production:

1. Place your licensed `.woff2` files here (for example: `Vazirmatn-Regular.woff2`, `Vazirmatn-Medium.woff2`, `Vazirmatn-SemiBold.woff2`, `Vazirmatn-Bold.woff2`, or commercial fonts such as `IRANYekanX` / `YekanBakh` with a valid domain license).
2. Declare `@font-face` rules with `font-display: swap;` at the top of `src/styles/tokens.css`.
3. Update `--font-sans` and `--font-display` in `src/styles/tokens.css`.
4. Remove the external `<link>` in `src/layouts/BaseLayout.astro`.
