# Swap Impact v2 — weekly and monthly comparison

- One comparison control per alternative card; the first comparison opens when visible, not every link or every card.
- Same-quantity projections display both 7 and 30 days simultaneously, with before/after numbers and paired bars. Conditional advantages, trade-offs, goal-dependent changes, uncertainty and unavailable metrics are separated.
- Unconfirmed nutrition units require the shopper to match the source figures against the actual per-100 package column. The confirmation applies only to the scenario, never the saved record or Nutri-Score. No rescaling from an unverified serving.
- Reported values render first; peer estimates arrive only when available, and ranges crossing zero do not claim a direction. The existing profile, product compatibility and data-quality guards remain.
- Cache identifier updates to foodscan-ui2-108.6.0; the Worker API version stays unchanged. No new dependencies, third-party APIs, or price changes.

Validation: run node --test qa/*.test.mjs and node build.mjs --check. Before production, inspect a confirmed and an unconfirmed product pair in a Cloudflare Pages preview on desktop and a 320/390 px viewport. Test label confirmation, closing/reopening, route changes and the camera flow. Revert this commit to roll back.
