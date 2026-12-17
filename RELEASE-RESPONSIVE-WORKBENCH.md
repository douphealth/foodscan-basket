# FoodScan Responsive Workbench (UI10)

- Use a single visual system across the original Home, Search, scanner, Choices, Me, comparison, Prices, Tour and Method screens. Small phones get Scan, lookup, and examples before decorative artwork; tablets get a two-column home; short landscape layouts keep the controls together.
- Search moves the original form and its validation inside the native route, keeps the same results, and links directly to the scanner. The no-camera view keeps manual entry, photo and name search and reveals its original barcode label.
- Preserve the original grade card, evidence, hard filters and inline switch panel. No data logic, formulas, storage migration, URL, API Worker, Cloudflare binding, or third-party dependency is changed.
- Release verification: node build.mjs --check, node --test qa/*.test.mjs, node --test price-refresh/refresh/test/pricelink.test.mjs, and the optional qa/swap-impact-browser.py. Check the named Worker's cache marker foodscan-ui10-108.6.0 and actual assets, and exercise a public barcode and a shared comparison.
- Rollback, only if needed: revert the UI10 merge to restore the previous UI9 files, then use a **new** frontend cache revision in sw.js and prices/native-v83.js, not the previously installed UI9 cache name. Run the same checks and confirm replacement bytes on the named Worker. No database or browser data reset.
