# Grocery Labels, Decoded (UI11)

- Bring a bright, contrasting masthead, concise sans-serif typography and an original grocery still life to the existing action-first home. The photo is illustrative, not a real product, nutrition claim, or scannable instruction.
- Package two locally served WebP sizes from the same artwork; the browser selects the useful size. No new font, remote image host, dependency, tracker, or account.
- Echo the design across the native Search, scanner, Choices, Prices, profile and comparison surfaces. The existing grade card, sources, allergen safeguards, in-report switch, comparison calculations, routes and saved data are unchanged.
- The built-in image generator produced the illustration: editorial unbranded grocery still life, cream oat carton with a stylized barcode, green glass jar and orange on a green crate in sunlight; no logos, claims, words or interface. The locally encoded release assets are assets/editorial-groceries-small-v1.webp and assets/editorial-groceries-wide-v1.webp.
- Verify named Worker cache foodscan-ui11-108.6.0, exact new assets, an actual barcode and a shared comparison. Rollback: revert this release's source changes to UI10, set a **new** cache fingerprint in sw.js and prices/native-v83.js, run the standard tests, then verify the exact Worker again. Do not clear browser or database data.
