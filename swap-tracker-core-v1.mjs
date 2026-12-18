/* FoodScan 108.7 · Swap tracker: the swaps a shopper chose to make, and what they added up to. No DOM here (qa/swap-tracker.test.mjs).
 *
 * A tracked swap keeps the two products' per-100 numbers AS REPORTED when it was tracked (never an estimate from similar foods), the
 * shopper's portion and weekly pattern, and the days they made it. What it "avoided" is measured, not assumed:
 *  - a day counts when the shopper logged the alternative in the daily check-in (the logged amount is used), or tapped "Swapped today"
 *    (their usual portion is used). Nothing is counted for a day with neither.
 *  - the change is (alternative − original) × amount / 100 per nutrient, only where BOTH products report it. Missing is never zero.
 *  - the plan (portion × times per week ÷ 7 per average day) is shown beside it as a projection, and never added to the measured total.
 * Local to this device, like the rest of the daily check-in. */
import { computeStreak, gtin14 } from './daily-v98-core.mjs';

export const TRACK_KEY = 'foodscan:swaps:v1';
export const TRACK_MAX = 12;           // swaps tracked at once
export const DONE_KEEP = 400;          // days of "swapped today" kept per swap
export const TRACK_KEYS = Object.freeze(['sugars', 'salt', 'saturatedFat', 'kcal', 'protein', 'fiber']);
const LESS = new Set(['sugars', 'salt', 'saturatedFat']), MORE = new Set(['protein', 'fiber']);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = 86400000;
const toUtc = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromUtc = ms => new Date(ms).toISOString().slice(0, 10);
const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const plausible = (key, v, basis) => num(v) != null && v <= (key === 'kcal' ? 1000 : basis === 'ml' ? 150 : 100);
const letter = g => (/^[A-E]$/.test(String(g || '')) ? String(g) : null);
const side = x => ({ code: String(x?.code || ''), gtin: gtin14(x?.code), name: String(x?.name || x?.code || '').trim().slice(0, 80), grade: letter(x?.grade) });

/** The pair id: original GTIN-14 > alternative GTIN-14. */
export const swapId = (orig, alt) => { const a = gtin14(orig), b = gtin14(alt); return a && b && a !== b ? `${a}>${b}` : null; };

/** Per-100 pairs [original, alternative] for the nutrients both report (same basis, plausible values). */
export function pairNumbers(a, b, basis) {
  const out = {};
  for (const k of TRACK_KEYS) {
    const x = a?.[k], y = b?.[k];
    if (plausible(k, x, basis) && plausible(k, y, basis)) out[k] = [x, y];
  }
  return out;
}

/** Adds (or updates) a tracked swap. input: { orig:{code,name,grade}, alt:{code,name,grade}, basis:'g'|'ml', amount, frequency,
 *  numbers:{orig:{sugars,...}, alt:{sugars,...}} } (per 100, as reported). Returns the new list, newest first; the list is unchanged when
 *  the input is not a usable swap. Re-tracking the same pair keeps its start day and its "swapped today" days. */
export function trackSwap(list, input, today, at = Date.now()) {
  const base = Array.isArray(list) ? list.filter(Boolean) : [];
  const id = swapId(input?.orig?.code, input?.alt?.code), basis = input?.basis;
  const amount = num(input?.amount), frequency = input?.frequency;
  if (!id || !['g', 'ml'].includes(basis) || amount == null || amount < 1 || amount > 1000 || !Number.isInteger(frequency) || frequency < 1 || frequency > 21 || !DAY.test(String(today))) return base;
  const per100 = pairNumbers(input?.numbers?.orig, input?.numbers?.alt, basis);
  if (!Object.keys(per100).length) return base;
  const prev = base.find(x => x?.id === id);
  const row = { v: 1, id, at, start: prev?.start && DAY.test(prev.start) ? prev.start : today, basis, amount: Math.round(amount * 10) / 10, frequency,
    orig: side(input.orig), alt: side(input.alt), per100, done: Array.isArray(prev?.done) ? prev.done.filter(d => DAY.test(d)).slice(-DONE_KEEP) : [] };
  return [row, ...base.filter(x => x?.id !== id)].slice(0, TRACK_MAX);
}
export const untrackSwap = (list, id) => (Array.isArray(list) ? list : []).filter(x => x?.id !== id);
export const isTracked = (list, orig, alt) => { const id = swapId(orig, alt); return !!id && (Array.isArray(list) ? list : []).some(x => x?.id === id); };

/** Marks (on) or unmarks a day as "swapped" for one swap. */
export function markSwapped(list, id, day, on = true) {
  if (!DAY.test(String(day))) return Array.isArray(list) ? list : [];
  return (Array.isArray(list) ? list : []).map(x => {
    if (x?.id !== id) return x;
    const set = new Set((x.done || []).filter(d => DAY.test(d)));
    if (on) set.add(day); else set.delete(day);
    return { ...x, done: [...set].sort().slice(-DONE_KEEP) };
  });
}

/** Only well-formed rows (storage written by an older or a damaged copy is ignored, not repaired). */
export function validSwaps(list) {
  return (Array.isArray(list) ? list : []).filter(x => x && x.v === 1 && typeof x.id === 'string' && /^\d{14}>\d{14}$/.test(x.id) && ['g', 'ml'].includes(x.basis) &&
    num(x.amount) != null && Number.isInteger(x.frequency) && x.per100 && typeof x.per100 === 'object' && DAY.test(String(x.start)));
}

/** What one occurrence of a swap of `grams` changes, per nutrient (alternative − original; negative = less). Unknown nutrients are absent. */
export function occurrenceDelta(swap, grams) {
  const out = {};
  if (!(grams > 0)) return out;
  for (const [k, pair] of Object.entries(swap?.per100 || {})) if (Array.isArray(pair) && pair.length === 2 && num(pair[0]) != null && num(pair[1]) != null) out[k] = (pair[1] - pair[0]) * grams / 100;
  return out;
}

/** The amount actually swapped on `day`: what the check-in logged of the alternative (same unit), else the usual portion when the shopper
 *  tapped "Swapped today", else null. */
export function occurrence(swap, day, log) {
  let logged = 0;
  for (const e of log || []) if (e?.day === day && gtin14(e.gtin || e.barcode) === swap?.alt?.gtin && (e.basis || 'g') === swap.basis && num(e.grams)) logged += e.grams;
  if (logged > 0) return { grams: Math.round(logged * 10) / 10, source: 'logged' };
  if ((swap?.done || []).includes(day)) return { grams: swap.amount, source: 'tap' };
  return null;
}

/** The plan's change on an average day (portion × times a week ÷ 7). */
export function planDay(swap) { return occurrenceDelta(swap, swap.amount * swap.frequency / 7); }

const add = (into, from) => { for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v; return into; };
/** The check-in log grouped by day, read once per window (a long log is not rescanned for every day and swap). */
const byDay = log => { const m = new Map(); for (const e of Array.isArray(log) ? log : []) if (e && DAY.test(String(e.day))) { const a = m.get(e.day); if (a) a.push(e); else m.set(e.day, [e]); } return m; };

/** `days` days ending `today`: per day the measured change (sum over swaps made that day) and the plan for the swaps tracked by then;
 *  totals over the window; how many occurrences and on how many days. */
export function impactWindow(list, log, today, days = 30) {
  const swaps = validSwaps(list), t0 = toUtc(today), rows = [], index = byDay(log);
  const total = {}, plan = {};
  let occurrences = 0, activeDays = 0;
  for (let i = days - 1; i >= 0; i--) {
    const day = fromUtc(t0 - i * dayMs), actual = {}, expected = {};
    let made = 0;
    for (const s of swaps) {
      if (day >= s.start) add(expected, planDay(s));
      const o = occurrence(s, day, index.get(day));
      if (o) { made++; add(actual, occurrenceDelta(s, o.grams)); }
    }
    if (made) activeDays++;
    occurrences += made;
    add(total, actual); add(plan, expected);
    rows.push({ day, actual, plan: expected, made });
  }
  return { days, rows, total, plan, occurrences, activeDays };
}

/** Consecutive days with at least one swap made, ending today (or yesterday, so the streak is not lost before today's swap). */
export function swapStreak(list, log, today, lookback = 400) {
  const swaps = validSwaps(list), days = new Set(), t0 = toUtc(today), index = byDay(log);
  for (let i = 0; i < lookback; i++) {
    const day = fromUtc(t0 - i * dayMs);
    if (swaps.some(s => occurrence(s, day, index.get(day)))) days.add(day);
    else if (i > 1) break;
  }
  return computeStreak(days, today);
}

/** The plan's change over a year (365 average days), per nutrient. */
export function yearPace(list) {
  const out = {};
  for (const s of validSwaps(list)) add(out, occurrenceDelta(s, s.amount * s.frequency * 365 / 7));
  return out;
}

/** Whether a change is good for the usual goals (less sugars, saturated fat, salt; more protein, fibre): 'good', 'bad', 'neutral' (energy)
 *  or 'same'. Not a health verdict. */
export function changeTone(key, delta) {
  if (!Number.isFinite(delta) || Math.abs(delta) < 1e-9) return 'same';
  if (LESS.has(key)) return delta < 0 ? 'good' : 'bad';
  if (MORE.has(key)) return delta > 0 ? 'good' : 'bad';
  return 'neutral';
}
