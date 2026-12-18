import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('named Cloudflare Worker deploys the FoodScan backend with the scoped asset build', async () => {
  const read = path => readFile(new URL(path,import.meta.url), 'utf8');
  const [config,pack,worker] = await Promise.all([read('../wrangler.jsonc'),read('../tools/build-worker-assets.mjs'),read('../_worker.js')]);
  const cfg = JSON.parse(config);
  assert.equal(cfg.name,'foodscan-basket');
  assert.equal(cfg.main,'_worker.js');
  assert.equal(cfg.assets.binding,'ASSETS');
  assert.equal(cfg.assets.directory,'./.worker-assets');
  assert.equal(cfg.assets.not_found_handling,'404-page');
  for (const route of ['/','/api/*','/p/*','/compare/*','/prices/service/*']) assert.ok(cfg.assets.run_worker_first.includes(route), route);
  assert.ok(!cfg.routes && !cfg.route && !cfg.account_id, 'do not alter custom domains or hard-code an account');
  assert.match(cfg.build.command,/node build\.mjs --check && node tools\/build-worker-assets\.mjs/);
  assert.match(worker,/worker_default as default/);
  for (const file of ['index.html','sw.js','_headers','swap-impact-ui-v1.mjs','swap-impact-core-v1.mjs','swap-tracker-core-v1.mjs','foodscan-studio-v1.css','foodscan-studio-v1.mjs','foodscan-workbench-v1.css','foodscan-editorial-v1.css','assets']) assert.ok(pack.includes("'"+file+"'"), file);
  for (const file of ['.git','src','qa','tools','_worker.js','price-refresh']) assert.ok(!pack.includes("'"+file+"'"), file+' must not be a public asset');
});
