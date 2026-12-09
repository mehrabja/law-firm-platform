# Self-Hosted Production Font Assets (`public/fonts/`)

All typography assets in this directory are **SIL Open Font License 1.1** open-source fonts served locally from `/fonts/` with zero third-party CDN calls:

- **Estedad Variable (`estedad-arabic-wght-normal.woff2`, `estedad-latin-wght-normal.woff2`):** Architectural Persian display and heading typeface (`font-weight: 100 900`), chosen for crisp geometric proportions in hero display copy, section titles, and institutional wordmarks.
- **Vazirmatn Variable (`vazirmatn-arabic-wght-normal.woff2`, `vazirmatn-latin-wght-normal.woff2`):** Primary Persian body, navigation, UI, and tabular numeral typeface (`font-weight: 100 900`), engineered for sustained long-form legal reading and CMS forms.
- **Cormorant Garamond (`cormorant-garamond-latin-500-normal.woff2`, `cormorant-garamond-latin-600-normal.woff2`):** Restrained Latin editorial serif used exclusively for secondary English legal nomenclature.

Declarations, `unicode-range` subsets, and `font-display: swap` rules live in `src/styles/tokens.css`, and primary Persian Arabic-script variable subsets are preloaded in `src/layouts/BaseLayout.astro`.
