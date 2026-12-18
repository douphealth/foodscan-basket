import test from 'node:test';
import assert from 'node:assert/strict';
import { trackSwap, untrackSwap, isTracked, markSwapped, validSwaps, occurrence, occurrenceDelta, planDay, impactWindow, swapStreak, yearPace, changeTone, pairNumbers, swapId, TRACK_MAX } from '../swap-tracker-core-v1.mjs';
import { nutritionEvidence, impactPeriods, referenceShare, leadNutrient, sugarCubes, gradeSteps, scenario, PERIOD_DAYS, REFERENCE_INTAKE } from '../swap-impact-core-v1.mjs';

const cola = { code: '5449000000996', name: 'Cola', grade: 'E' }, zero = { code: '5449000131805', name: 'Cola Zero', grade: 'B' };
const input = (extra = {}) => ({ orig: cola, alt: zero, basis: 'ml', amount: 330, frequency: 7,
  numbers: { orig: { sugars: 10.6, salt: 0, kcal: 42, saturatedFat: 0 }, alt: { sugars: 0, salt: 0.02, kcal: 0.2, saturatedFat: 0 } }, ...extra });

test('a tracked swap keeps only nutrients both products report, newest first, one row per pair', () => {
  let list = trackSwap([], input(), '2026-12-10', 1);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, swapId(cola.code, zero.code));
  assert.deepEqual(Object.keys(list[0].per100).sort(), ['kcal', 'salt', 'saturatedFat', 'sugars']);
  assert.equal(list[0].start, '2026-12-10');
  // re-tracking keeps the start day and the days already made, updates the portion
  list = markSwapped(list, list[0].id, '2026-12-11');
  list = trackSwap(list, input({ amount: 500, frequency: 3 }), '2026-12-15', 2);
  assert.equal(list.length, 1); assert.equal(list[0].start, '2026-12-10'); assert.deepEqual(list[0].done, ['2026-12-11']);
  assert.equal(list[0].amount, 500); assert.equal(list[0].frequency, 3);
  assert.ok(isTracked(list, cola.code, zero.code)); assert.equal(isTracked(list, zero.code, cola.code), false);
  assert.equal(untrackSwap(list, list[0].id).length, 0);
});

test('unusable swaps are not tracked', () => {
  for (const bad of [input({ amount: 0 }), input({ amount: 1001 }), input({ frequency: 2.5 }), input({ frequency: 22 }), input({ basis: 'oz' }),
    input({ alt: cola }), input({ numbers: { orig: { sugars: null }, alt: { sugars: 3 } } }), input({ numbers: { orig: { sugars: 160 }, alt: { sugars: 3 } } })])
    assert.deepEqual(trackSwap([], bad, '2026-12-10'), []);
  assert.deepEqual(trackSwap([], input(), '10/12/2026'), []);
  assert.deepEqual(pairNumbers({ sugars: 3, salt: undefined }, { sugars: 1, salt: 0.1 }, 'g'), { sugars: [3, 1] });
  let many = [];
  for (let i = 0; i < TRACK_MAX + 3; i++) many = trackSwap(many, input({ alt: { code: String(40000000 + i * 10 + 3).padStart(8, '0'), name: 'x' + i } }), '2026-12-10', i);
  assert.equal(many.length <= TRACK_MAX, true);
});

test('only made swaps are counted: a logged amount of the alternative wins over a tap, and nothing is assumed', () => {
  let list = trackSwap([], input(), '2026-12-10');
  const id = list[0].id;
  list = markSwapped(list, id, '2026-12-16');
  const log = [{ day: '2026-12-17', gtin: '05449000131805', grams: 500, basis: 'ml' }, { day: '2026-12-17', gtin: '05449000000996', grams: 330, basis: 'ml' }];
  const s = validSwaps(list)[0];
  assert.deepEqual(occurrence(s, '2026-12-16', log), { grams: 330, source: 'tap' });
  assert.deepEqual(occurrence(s, '2026-12-17', log), { grams: 500, source: 'logged' });
  assert.equal(occurrence(s, '2026-12-15', log), null);
  const w = impactWindow(list, log, '2026-12-17', 7);
  assert.equal(w.occurrences, 2); assert.equal(w.activeDays, 2);
  assert.ok(Math.abs(w.total.sugars - (-10.6 * 3.3 - 10.6 * 5)) < 1e-9);       // 330 ml tapped + 500 ml logged
  assert.ok(Math.abs(w.total.salt - (0.02 * 3.3 + 0.02 * 5)) < 1e-9);          // the trade-off is kept, not hidden
  // the plan counts from the start day only: 10th to 17th inside a 7-day window that starts on the 11th
  assert.ok(Math.abs(w.plan.sugars - (-10.6 * 3.3 * 7)) < 1e-9);
  assert.equal(w.rows.length, 7); assert.equal(w.rows.at(-1).day, '2026-12-17');
});

test('plan per average day, year pace and the streak', () => {
  let list = trackSwap([], input({ amount: 500, frequency: 3 }), '2026-12-01');
  const s = validSwaps(list)[0];
  assert.ok(Math.abs(planDay(s).sugars + 10.6 * 5 * 3 / 7) < 1e-9);
  assert.ok(Math.abs(yearPace(list).sugars + 10.6 * 5 * 3 * 365 / 7) < 1e-9);
  for (const d of ['2026-12-14', '2026-12-15', '2026-12-16']) list = markSwapped(list, s.id, d);
  assert.equal(swapStreak(list, [], '2026-12-16'), 3);
  assert.equal(swapStreak(list, [], '2026-12-17'), 3);     // today not yet made: yesterday keeps it
  assert.equal(swapStreak(list, [], '2026-12-19'), 0);
  list = markSwapped(list, s.id, '2026-12-15', false);
  assert.equal(swapStreak(list, [], '2026-12-16'), 1);
});

test('occurrence deltas leave unknown nutrients out and tones follow the usual goals only', () => {
  const s = validSwaps(trackSwap([], input(), '2026-12-10'))[0];
  const d = occurrenceDelta(s, 100);
  assert.equal(d.protein, undefined); assert.equal(d.sugars, -10.6);
  assert.deepEqual(occurrenceDelta(s, 0), {});
  assert.equal(changeTone('sugars', -3), 'good'); assert.equal(changeTone('salt', 0.1), 'bad');
  assert.equal(changeTone('protein', 2), 'good'); assert.equal(changeTone('fiber', -1), 'bad');
  assert.equal(changeTone('kcal', -40), 'neutral'); assert.equal(changeTone('sugars', 0), 'same');
  assert.deepEqual(validSwaps([{ id: 'x' }, null, 3]), []);
});

test('reference intakes, a year of the same pattern, cubes, grades and the lead nutrient', () => {
  const p = (code, n) => ({ barcode: code, name: code, basis: 'ml', basisSource: 'label', nutrition: n });
  const a = nutritionEvidence(p('12345678', { sugars: 10.6, salt: 0, saturatedFat: 0, kcal: 42 })), b = nutritionEvidence(p('12345679', { sugars: 0, salt: 0.02, saturatedFat: 0, kcal: 0.2 }));
  const rows = impactPeriods(a, b, 330, 7), sugar = rows.find(r => r.key === 'sugars');
  assert.ok(Math.abs(sugar.year.delta - (-10.6 * 3.3 * 365)) < 1e-9);
  assert.ok(Math.abs(referenceShare(sugar) - (-10.6 * 3.3 / 90)) < 1e-12);
  assert.equal(REFERENCE_INTAKE.salt, 6); assert.equal(PERIOD_DAYS.month, 30);
  assert.equal(leadNutrient(rows), 'sugars');
  assert.equal(sugarCubes(35), 9); assert.equal(sugarCubes(1.9), 0); assert.equal(sugarCubes(-5), 0);
  assert.equal(gradeSteps('E', 'B'), 3); assert.equal(gradeSteps('A', 'C'), -2); assert.equal(gradeSteps(null, 'A'), null);
  assert.deepEqual(scenario(a, b, 330, 7, 'decade'), []);
  // a salt advantage that is a larger share of its reference intake leads over a small sugar one
  const c = nutritionEvidence(p('12345680', { sugars: 5, salt: 2 })), d = nutritionEvidence(p('12345681', { sugars: 4.5, salt: 0.5 }));
  assert.equal(leadNutrient(impactPeriods(c, d, 100, 7)), 'salt');
  // nothing comparable: sugars stays the default rather than another nutrient being invented
  assert.equal(leadNutrient([]), 'sugars');
});

test('a long check-in log is read once per window, and only the alternative logged in the same unit counts', () => {
  const list = trackSwap([], input(), '2026-11-01', 1), id = list[0].id;
  const log = [];
  for (let d = 1; d <= 30; d++) for (let k = 0; k < 150; k++) log.push({ day: `2026-11-${String(d).padStart(2, '0')}`, gtin: '04006381333931', basis: 'g', grams: 50 });
  log.push({ day: '2026-11-30', gtin: zero.code, basis: 'ml', grams: 500 }, { day: '2026-11-30', gtin: zero.code, basis: 'g', grams: 999 });
  const w = impactWindow(markSwapped(list, id, '2026-11-29'), log, '2026-11-30', 30);
  assert.equal(w.occurrences, 2); assert.equal(w.activeDays, 2);
  assert.ok(Math.abs(w.total.sugars - (-10.6 * 3.3 - 10.6 * 5)) < 1e-9, 'tap = usual 330 ml, log = the 500 ml logged; the gram entry is another unit');
  const t0 = performance.now(); swapStreak(list, log, '2026-11-30'); assert.ok(performance.now() - t0 < 1000, 'the streak does not rescan the log for every day');
});

test('Home: the swap impact card is wired, CSP-safe and part of the hub signature', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = path => readFile(new URL(path, import.meta.url), 'utf8');
  const [daily, css, sw, pack] = await Promise.all([read('../daily-v98.js'), read('../daily-v98.css'), read('../sw.js'), read('../tools/build-worker-assets.mjs')]);
  // the site CSP is style-src 'self': a style attribute written as HTML is blocked, so the dials, week bars and the new card set sizes through the CSSOM
  assert.doesNotMatch(daily, / style="/);
  assert.match(daily, /n\.style\.cssText = n\.dataset\.fsStyle/);
  assert.match(daily, /el\.innerHTML = html; applyStyles\(el\);/);
  // card variables must not reuse the registered <number> property --p of the dials
  assert.match(css, /@property --p \{ syntax: '<number>'/);
  assert.doesNotMatch(daily, /data-fs-style="--(?:h|w|n):/);
  assert.match(daily, /\$\{swapsHtml\(log, records\.size > 0\)\}/);
  assert.match(daily, /readSig\(TRACK_KEY\)/);
  assert.match(daily, /markSwapped\(getTracked\(\), id, todayKey\(\), on\)/);
  assert.match(daily, /data-fs108-range/);
  for (const x of ['Swapped today', 'Το άλλαξα σήμερα']) assert.ok(daily.includes(x), x);
  assert.ok(sw.includes("'/swap-tracker-core-v1.mjs'"));
  assert.ok(pack.includes("'swap-tracker-core-v1.mjs'"), 'Workers deploys need the module too, or daily-v98.js cannot load');
});
