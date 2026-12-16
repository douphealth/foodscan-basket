import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('visual polish scopes changes outside the original grade and never hides app features', async () => {
  const css = await readFile(new URL('../daily-v98.css', import.meta.url), 'utf8');
  const shell = css.split('/* UI8 · App shell and utility surfaces.')[1];
  assert.ok(shell, 'missing isolated visual block');
  const styling = shell.slice(shell.indexOf('*/') + 2).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(styling, /\.(?:hero(?!21\b)|snip|gradecard|gauge)\b/, 'do not restyle original grade selectors');
  assert.doesNotMatch(styling, /\b(?:display\s*:\s*none|visibility\s*:\s*hidden|order\s*:)/, 'keep existing content and reading order');
  assert.match(styling, /dock[^\n]*focus-visible/);
  assert.match(styling, /scan\.no-camera/);
  assert.match(styling, /prefers-reduced-motion/);
});
