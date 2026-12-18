# FoodScan 108.7.0 · Swap Lab you can feel, and a daily "Swap impact" on Home

Base: 108.6.0 (`main`, FoodScan Basket). Tests: 392 of 392 (`node --test qa/*.test.mjs`, 383 before; 9 new or extended), also
on a clean extract of the release zip. `node build.mjs --check` OK (23 modules rebuild `_worker.js` exactly).
Front-end revision `foodscan-ui12-108.7.0` (service worker cache and the reload handshake), API `VERSION` 108.7.0.

## Fixed

1. **Drinks read live from Open Food Facts had no Swap Lab chart** (`daily-v98-core.mjs`, `confirmedBasis`, new `liquidEvidence`).
   Open Food Facts stores `nutrition_data_per: "100g"` for liquids too (it means per 100 ml). The check treated that as a
   unit conflict, so for practically every drink read live (Coca-Cola, juices, milk) the Swap Lab showed "confirm the unit"
   instead of the chart, and the sugar band, My Lens and the compare highlights were withheld. A drink now counts as per 100 ml
   only with positive liquid evidence (serving unit ml, or a pack size such as `330 ml`, `1,5 L`, `6 x 33 cl`) and no solid
   evidence (`500 g`, serving unit g). Category-only guesses still ask. Tests: `qa/swap-impact-v1.test.mjs` (a live Coca-Cola
   record through `parseProduct` gives 10.6 g sugars per 100 ml and a confirmed basis).
2. **Home dials, the 7-day bars and the data meter never filled** (`daily-v98.js`). The site's CSP is `style-src 'self'`
   (`src/worker/routes.js`), which blocks `style="…"` written as HTML. The four "Today's totals" dials (`--p`), the week bars
   (`height`) and the product data-completeness meter (`width`) were all set that way, so the browser dropped them (one CSP error
   per element in the console). Sizes are now written as `data-fs-style` and applied through the CSSOM in `paint()`, the
   convention `prices/reader-v85.js` already uses. Test: `qa/swap-tracker.test.mjs`.
3. **The running-total chart was scaled to twice its data** (`projectionScale`): 1,079 g drew on a 0–2,000 g axis. The axis now
   uses only as many round steps as the data needs (0–1,500 g). Existing cases (771 g → 800 g, 0.83 → 1) are unchanged.

## New: the Swap Lab (product page and `/compare/`)

- **Product cards** with the pack photo, the Nutri-Score letter (dashed outline when estimated) and the lead nutrient per 100 g/ml.
- **Upgrade ribbon**: "Nutri-Score E → C · 2 grades better".
- **Four periods**: an average day, 7 days, 30 days, **1 year**, each a button with its own number.
- **Hero number** that counts up (no motion with reduced-motion), with what it means in a day:
  - a ring showing the share of the EU reference intake (Reg. (EU) 1169/2011 Annex XIII: sugars 90 g, salt 6 g, saturated fat 20 g, energy 2,000 kcal; fibre uses the EFSA 25 g);
  - sugar cubes (4 g) or teaspoons of salt (6 g);
  - the UK front-of-pack band (food ≤ 5 / > 22.5 g sugars per 100 g, drinks ≤ 2.5 / > 11.25 g per 100 ml).
- **Every nutrient at your portion**: a diverging bar per nutrient as a share of its reference intake (less to the left), coloured by
  whether it is a gain or a trade-off for the usual goals. Tapping a row puts that nutrient in the hero and the chart.
- **Track this swap**: saves the pair, the portion, the weekly pattern and both products' reported per-100 numbers (never
  estimates) to `foodscan:swaps:v1` (included in the backup).

## New: "Swap impact" on Home (`daily-v98.js`, `swap-tracker-core-v1.mjs`)

- **Today / 7 days / 30 days**: what the swaps actually made added up to, for the nutrient that matters most (largest planned
  change as a share of its reference intake). It shows the share of a day's reference intake and the sugar cubes, a bar per day
  with the plan as a dashed line, the other nutrients as chips (a trade-off such as `salt +0.69 g` is shown, not hidden), the
  streak of days with a swap, and the yearly pace of the plan.
- **Measured, not assumed**: a day counts only when the shopper taps **Swapped today** (their usual portion is used) or logs the
  alternative in the check-in (the logged amount, same unit, is used automatically). The plan is drawn beside it and never
  added in. Nutrients missing on either pack are left out, never counted as zero.
- The check-in log is grouped by day once per window, so a long log is not rescanned for every day and swap.
- English and Greek; theme variables only (light and dark); container-friendly at 320 px; reduced motion and forced colours.

## Audit: how reliable the grades are (`tools/*.mjs` on the bundled catalogue, 12,601 products)

| What the app shows | Share | Measured against the published Nutri-Score |
| --- | --- | --- |
| Published grade | 34.8 % | the source itself |
| Calculated from the product's own numbers | 29.1 % | one letter shown for 55.7 %, exact 95.7 %; two letters 96.9 % contain it; three 98.4 % |
| Missing numbers borrowed from similar products | 9.5 % | real value inside the shown range: sugars 87.4 %, saturated fat 89.0 %, salt 84.7 % |
| Typical for similar products (no numbers) | 9.3 % | published letter inside the shown letters 92.9 %; the single "likely" letter 59.4 % |
| Maker's / category's similar products | 2.1 % | inside 87.0 % / 88.2 % |
| Not rated, or the label photo only | 15.2 % | nothing invented |

The engine already does what was asked: with no published grade it calculates from the label, borrows a missing number from
similar products, or shows the letters typical of similar products, as a **range**, and shows nothing when the range would
span four or five letters. The single "likely" letter for products with no numbers is right only about 6 times in 10, which is
why it is shown as a range and never as a published grade. Better swaps: 87.6 % of graded products get one, on average
1.89 letters better. Matching to similar products uses the name, brand and categories; products from outside the catalogue are
matched on name and brand only.

## Packaging

- New module `swap-tracker-core-v1.mjs`: precached by `sw.js`, excluded from the worker in `_routes.json`, and packed by
  `tools/build-worker-assets.mjs` (without it a Workers deploy could not load `daily-v98.js`).
- Version 108.7.0 in the four shell pages, `src/worker/core.js` (rebuilt `_worker.js`), `verify-deploy.mjs`, `SETUP.md`,
  `WORKERS-DEPLOY.md`; backup files name 108.7.0.

## Not verified

- No real phones; checked in a Chromium pane at 375 px and desktop width, English and Greek, dark theme.
- `qa/swap-impact-browser.py` (Playwright) was not run.
- No Cloudflare preview deploy.
