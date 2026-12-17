import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = name => readFile(new URL('../'+name, import.meta.url), 'utf8');

test('search groups the existing form and live validation on its native route', async () => {
  const ui = await file('foodscan-studio-v1.mjs');
  const search = ui.slice(ui.indexOf('export function mountStudioSearch'));
  assert.match(search, /querySelector\(':scope > \.view > \.page:has\(>#results\)'\)/);
  assert.match(search, /action\.append\(form,status,scan\)/);
  assert.match(search, /scan\.href = '#\/scan'/);
  assert.doesNotMatch(search, /\b(?:fetch|localStorage|sessionStorage|innerHTML|cloneNode)\b/);
});

test('responsive stylesheet never targets protected grade and switch selectors', async () => {
  const style = (await file('foodscan-workbench-v1.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(style, /\.(?:hero(?!21(?:\b|__))[\w-]*|snip[\w-]*|gradecard|gauge|fsi-[\w-]*)\b/);
  assert.match(style, /max-height:520px/);
  assert.match(style, /min-width:700px/);
  assert.match(style, /min-width:1000px/);
  assert.match(style, /@media\(prefers-reduced-motion:reduce\)/);
});

test('same responsive package is loaded by the primary app and separate utility entry points', async () => {
  const asset = '/foodscan-workbench-v1.css';
  for (const page of ['index.html','prices/index.html','demo/index.html','how/index.html']) {
    assert.ok((await file(page)).includes('href="'+asset+'"'),page);
  }
  assert.ok(JSON.parse(await file('_routes.json')).exclude.includes(asset));
  assert.ok((await file('sw.js')).includes("'"+asset+"'"));
  assert.match(await file('tools/build-worker-assets.mjs'), /'foodscan-workbench-v1\.css'/);
});
