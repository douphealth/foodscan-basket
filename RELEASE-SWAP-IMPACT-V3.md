# FoodScan comparison audit and Swap Lab (UI revision 4)

Baseline: d4b5f61 (PR #3). The root remains the Cloudflare Pages site. No schema, price pipeline or grading-engine change.

## Audit findings and fixes

* The old panel was limited to suggested swaps. Shared comparison URLs and the pinned tray could omit the scenario altogether. Both now reuse the same lazy panel. With three pins, choose any pair. Reverse the direction without changing either record.
* Per-occasion changes were easy to confuse with a daily average. For each nutrient the calculation is (alternative − original) × quantity / 100. Repeat by the chosen weekly frequency; divide weekly totals by 7 for a daily mean and multiply that mean by 30 for a projected month. Keep full precision until display. Two lines share a zero origin, y scale and 30-day x axis. Buttons select a period for the numbers, graph marker and trade-offs.
* Example, not a product claim: swapping 500 ml of a drink with 12 g total sugars / 100 ml for one with 2 g / 100 ml, three times a week, means 50 g less per occasion, 21.43 g less on an average day, 150 g less in a week and 642.86 g less over 30 days. A change in salt from 0.01 to 0.04 g / 100 ml would add 1.93 g over those 30 days. A single lower value is not a verdict on the food.
* Previous warning cutoffs were arbitrary and the dashboard compared total sugars with a free-sugar guideline. The UI now uses the [UK government concentration tables 2/3](https://assets.publishing.service.gov.uk/media/5a80cd03ed915d74e33fc7c5/FoP_Nutrition_labelling_UK_guidance.pdf#page=20) only for a matching category and unit. Low ≤5, high >22.5 g per 100 g food; low ≤2.5, high >11.25 g per 100 ml drink. This is not a complete front-of-pack rating: separate large labelled-portion rules can apply. No conversion of total sugars to added or [free sugars](https://www.who.int/publications/i/item/9789241549028).
* A food category or an explicit unit conflict now requires checking the package. Equal-quantity comparisons do not convert grams to millilitres. Label overrides cannot carry missing nutrients across units. Missing is not zero. Peer medians no longer turn into product-specific savings. The separate evidence lookup runs only if opened; no background catalogue scan is needed to show the chart.
* The compact Greek suggestion index lacks ingredient evidence. It is not shown for users with active dietary or allergen rules. The graph checks both records, handles changed profiles and discloses cached fallback records. This is not a guarantee of allergen absence. Always check the package.
* Source dates remain visible. Quantities, frequency and personal rules are processed locally. No new library, analytics endpoint or chart service. Frontend cache and reload handshake are both foodscan-ui4-108.6.0; mutable daily assets revalidate. The API version stays 108.6.0.

## Swap Lab redesign
* The weekly takeaway leads, alongside an average-day figure and the 30-day projection. The three periods update the time marker, exact totals and balanced trade-offs. Portion size and weekly frequency stay visible and editable.
* The chart uses a labelled zero-based scale shared by both products. A solid and a dashed line remain distinguishable without colour; a text equivalent covers each period. Explicit zero and coincident-line states are not blank. Missing sugar stays unavailable while other known nutrients remain usable.
* “What you gain” and “What to weigh” show only measured changes in the nutrients relevant to a goal. They do not label a product healthy or suitable. A reported sugar concentration band can appear from high to low (or vice versa) according to the linked UK per-100 reference, not a medical target.

## Reproduce

1. Run `node --test qa/*.test.mjs`, `node --test price-refresh/refresh/test/pricelink.test.mjs` and `node build.mjs --check`.
2. Optional real-browser test: with Python Playwright and Chromium available run `python qa/swap-impact-browser.py` (or specify CHROMIUM_PATH). Synthetic lookups in an isolated context exercise hash and shared routes, 320/390/1040 widths, keyboard control, reversals, pinned pairs, Greek and a milk exclusion. No real shopper data or third-party requests. This does not test a physical camera or certify an upstream label.
3. At release, check the target hostname separately. A green build for a different Cloudflare project is not proof of deployment. Verify /sw.js reports the UI revision above, /swap-impact-ui-v1.mjs and /swap-impact-core-v1.mjs return JavaScript, and a known compatible /compare/ pair shows the chart. Do not redirect a live hostname just to update frontend assets.
