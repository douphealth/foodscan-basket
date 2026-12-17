# Deploy FoodScan to the named Cloudflare Worker

This repository supports two deployment formats. The root is still the existing Pages layout. The Worker at https://foodscan-basket.papalexios001.workers.dev/ uses `wrangler.jsonc` to run the same `_worker.js` with its public files in the ASSETS binding.

## Workers Builds configuration

- Worker name: `foodscan-basket`; repository root: `/`; production branch: `main`.
- Deploy command: `npx wrangler deploy`. Preview command: `npx wrangler versions upload`.
- Wrangler’s checked-in build command verifies the worker source and stages only public assets in `.worker-assets/`. Do not override the asset directory with the repository root.
- Static files use Cloudflare Assets directly; the selected API, report and shared comparison routes run the Worker first. Optional pricing databases and environment variables are not needed for the chart. This configuration makes no DNS or Pages changes.

Dry run: `npx wrangler deploy --dry-run`. Then check the target directly: `/api/health` must report `backend: ready` and `catalogue.status: ready`; `/sw.js` must contain `foodscan-ui11-108.6.0`; both swap-impact modules must return JavaScript. Check a public product and a shared comparison separately from a static homepage, which can load even when the API is missing.

An unindexed or temporarily unavailable upstream record is not a deployment failure. Verify with two known compatible public records and test unavailable labels separately.
