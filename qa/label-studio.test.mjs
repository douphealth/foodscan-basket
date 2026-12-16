import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('home moves native controls inside their own router and retains the original example', async () => {
  const ui = await read('foodscan-studio-v1.mjs');
  assert.match(ui, /querySelector\(':scope > \.view'\)/);
  assert.match(ui, /routeView\.prepend\(studio\)/);
  assert.match(ui, /entry\.append\(name, title, lead, scanbox\)/);
  assert.match(ui, /tools\.append\(samples, workspace\)/);
  assert.match(ui, /studio\.append\(entry, poster, tools, trust\)/);
  assert.match(ui, /example\.classList\.add\('fs-studio-example'\)/);
  assert.doesNotMatch(ui, /\b(?:fetch|localStorage|sessionStorage|innerHTML|cloneNode)\b/);
  const daily = await read('daily-v98.js');
  assert.match(daily, /studio\.after\(hub\)/);
  assert.match(daily, /enhanceStudioScanner\(view\)/);
});

test('studio can run offline and does not target the original grade, evidence or chart drawing', async () => {
  const [css, sw, html, routes, art] = await Promise.all([
    'foodscan-studio-v1.css','sw.js','index.html','_routes.json','assets/studio-shelf-v1.svg'
  ].map(read));
  const style = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(style, /\.(?:hero(?!21(?:\b|__))[\w-]*|snip[\w-]*|gradecard[\w-]*|gauge[\w-]*|fsi-(?:chart|axis|periods)[\w-]*)\b/);
  assert.match(style, /prefers-reduced-motion/);
  assert.match(html, /href="\/foodscan-studio-v1\.css"/);
  for (const asset of ['/foodscan-studio-v1.css','/foodscan-studio-v1.mjs','/assets/studio-shelf-v1.svg']) assert.ok(sw.includes("'" + asset + "'"));
  assert.ok(JSON.parse(routes).exclude.includes('/foodscan-studio-v1.mjs'));
  assert.ok(JSON.parse(routes).exclude.includes('/foodscan-studio-v1.css'));
  assert.ok(art.length < 11000);
  assert.doesNotMatch(art, /<script|<foreignObject|<image|\bhref=/i);
});
