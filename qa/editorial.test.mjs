import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = name => readFile(new URL('../'+name, import.meta.url));

test('the responsive cover uses two local WebP files and neither exceeds its web budget', async () => {
  const ui = String(await file('foodscan-studio-v1.mjs'));
  const sw = String(await file('sw.js'));
  for (const [mode,limit] of [['small',70000],['wide',145000]]) {
    const path = 'assets/editorial-groceries-'+mode+'-v1.webp';
    const b = await file(path);
    assert.ok(b.length<limit,path);
    assert.equal(b.toString('ascii',0,4),'RIFF');
    assert.equal(b.toString('ascii',8,12),'WEBP');
    assert.ok(ui.includes('/'+path),path);
    assert.ok(sw.includes('/'+path),path);
  }
  assert.match(ui,/art\.srcset = /);
  assert.match(ui,/art\.sizes = /);
  assert.match(ui,/poster\.setAttribute\('aria-hidden', 'true'\)/);
});

test('the editorial layer avoids existing grade and in-report switch selectors and loads on four real entry points', async () => {
  const css = String(await file('foodscan-editorial-v1.css'));
  const style = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(style, /\.(?:hero(?!21(?:\b|__))[\w-]*|snip[\w-]*|gradecard|gauge|fsi-[\w-]*)\b/);
  assert.doesNotMatch(style, /@import|https?:|@font-face/);
  assert.match(style, /max-height:520px/);
  const asset = '/foodscan-editorial-v1.css';
  for (const p of ['index.html','prices/index.html','demo/index.html','how/index.html']) {
    assert.ok(String(await file(p)).includes('href="'+asset+'"'),p);
  }
  assert.ok(JSON.parse(await file('_routes.json')).exclude.includes(asset));
});
