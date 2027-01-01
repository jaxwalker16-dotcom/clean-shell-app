// Process pages, client preferences on the final check, and the monthly scorecard.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PACKAGES, ADDONS } from '../netlify/functions/_bookmenu.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const src = grab('const PROC_GROUPS', 'function stepListHtml') + grab('function scoreData', 'async function renderScorecard') + grab('const DEFAULT_CATALOG', 'const Catalog =');
const names = 'PROC_GROUPS, PROCS, procList, cleanSteps, procKeysFor, jobProcs, finalSteps, finalReady, scoreData, growthCheck, monthAdd, DEFAULT_CATALOG';
const P = new Function('localStorage', 'workStage', 'billStatus', 'jobDate', 'jobTotal', 'dayKey', 'digits', src + `; return { ${names} };`)(
  { getItem: () => null }, j => j.stage ?? 0, j => (j.billing || {}).status || 'none', j => new Date(j.date + 'T12:00:00').getTime(), j => ({ total: j.total || 0 }),
  d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), s => String(s || '').replace(/\D/g, ''));

test('every process has a group and steps with no repeats', () => {
  for (const p of P.PROCS) { assert.ok(P.PROC_GROUPS.some(([g]) => g === p.g), p.k); assert.ok(p.s.length >= 4, p.k); assert.equal(new Set(p.s).size, p.s.length, p.k); }
  assert.equal(new Set(P.PROCS.map(p => p.k)).size, P.PROCS.length);
});

test('every bookable service leads to its process pages', () => {
  for (const s of [...PACKAGES, ...ADDONS]) assert.ok(P.procKeysFor(s.full).length, s.full);
  const k = n => P.procKeysFor(n).join(' ');
  assert.equal(k('Premium Package (Medium)'), 'ext-premium int-premium'); assert.equal(k('Protection Interior'), 'int-protection'); assert.equal(k('Basic interior + exterior'), 'ext-basic int-basic');
  assert.equal(k('Crystal Serum Light + Exo V5 Ceramic Coating'), 'prep csl exo'); assert.equal(k('Leather Protection'), 'leather'); assert.equal(k('Wheel Face Ceramic Coating'), 'wheelcoat'); assert.equal(k('Trim Protection'), 'trimprotect');
  assert.equal(k('Mold Removal'), ''); assert.equal(k(''), '');
});

test('edited steps win, and an added process runs on the service with its name', () => {
  const list = P.procList({ engine: { s: ['Mine'] }, x1: { own: true, n: 'Mold Removal', s: ['Kill it'] } });
  assert.deepEqual(list.find(p => p.k === 'engine').s, ['Mine']);
  assert.deepEqual(P.jobProcs({ items: [{ name: 'Mold Removal' }, { name: 'Engine Bay Detail' }] }, list).map(p => p.k), ['engine', 'x1']);
  assert.deepEqual(P.cleanSteps('1. Wash\n\n- Dry\nWash\n 2) C2 first'), ['Wash', 'Dry', 'C2 first']);
});

test('the final check includes what the client likes, and holds the job until done or skipped', () => {
  const c = { prefs: { likes: 'Matte tires', reach: 'Text' } }, steps = P.finalSteps(c);
  assert.equal(steps.at(-1), 'Likes: Matte tires');
  assert.equal(P.finalReady({ steps: { final: steps.slice(1) } }, c), false); assert.equal(P.finalReady({ steps: { final: steps } }, c), true); assert.equal(P.finalReady({ finalSkip: 1 }, c), true);
});

test('the scorecard counts a month', () => {
  const at = new Date('2027-01-10T12:00:00').getTime(), jobs = [
    { id: 'a', customerId: '1', date: '2026-11-02', stage: 6, total: 100 }, { id: 'b', customerId: '1', date: '2027-01-05', stage: 6, total: 200, redos: [{ at, by: 'client' }] },
    { id: 'c', customerId: '2', date: '2027-01-06', stage: 4, total: 400 }, { id: 'd', customerId: '3', date: '2027-01-20', stage: 0, total: 900 }];
  const s = P.scoreData(jobs, '2027-01', { reviews: 2 });
  assert.deepEqual([s.jobs, s.avg, s.repeat, s.people, s.repeatPct, s.redos, s.byClient, s.reviews], [2, 300, 1, 2, 50, 1, 1, 2]);
  assert.equal(P.monthAdd('2027-01', -1), '2026-12');
  assert.equal(P.growthCheck({ jobs: 4, redos: 1, reviews: 2 }, { jobs: 4, redos: 1, reviews: 2 }).ok, true); assert.equal(P.growthCheck({ jobs: 4, redos: 2, reviews: 2 }, { jobs: 4, redos: 1, reviews: 2 }).ok, false); assert.equal(P.growthCheck({ jobs: 1 }, { jobs: 0 }).ok, null);
});

test('process pages sync, back up and open', () => {
  assert.equal(html.split("playbook: 'cs_playbook'").length, 3); assert.match(html, /BK_KEYS = \[[^\]]*'cs_playbook'/); assert.match(html, /Sync\.mark\('kv', 'playbook'\)/);
  for (const r of ["h === '#/processes'", "h.startsWith('#/process/')", "h === '#/scorecard'"]) assert.ok(html.includes(r), r);
});
