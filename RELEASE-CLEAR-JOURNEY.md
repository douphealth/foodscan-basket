# FoodScan: a clearer shopping journey

## Audit and changes

- **Home:** scan and search precede the food log. There is one sample link, one visible link to dietary rules, and named sections for tools, backup and learning rather than several competing onboarding cards.
- **Scan and search:** the existing camera, photo and manual routes remain. The photo control works by keyboard, and the search screen says what it accepts. There is no new camera or network work.
- **Product:** a compact label takeaway, grade, source and allergen information appear before the comparison action. Known allergy warnings and enforced rules are not hidden. Detailed scoring, prices, raw facts, secondary recommendations and guides are still available on demand. Per-alternative charts no longer expand by themselves.
- **Compare:** measured daily, weekly and 30-day changes are visible first. The portion editor and the older label tables are clearly labelled disclosures. The chart and exact label facts stay separate from an overall health verdict. All nutrition, recommendation and allergen logic is unchanged.
- **Navigation:** Home, Search, Scan, Compare and Settings are the main destinations. Saved foods, prices, the tour, logs and backup are one intentional step away. Existing URLs, local records and optional encrypted sync remain unchanged.

## Release verification

`node --test qa/*.test.mjs`, `node --test price-refresh/refresh/test/pricelink.test.mjs`, `node build.mjs --check`. The real-browser smoke test in `qa/swap-impact-browser.py` checks the full scan/lookup/comparison path using public-style synthetic fixtures at mobile and desktop widths. The production Worker must serve the `foodscan-ui5-108.6.0` service worker, both journey assets and the real comparison route. The separate Pages/custom hostname is not part of this release.
