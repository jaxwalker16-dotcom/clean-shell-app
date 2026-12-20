// One to-do list, one lead list, and posts required to close out a job.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const DAY = 864e5;

test('a job needs all four core posts done or skipped before it can close', () => {
  const closeoutProgress = new Function(grab('const CORE_POSTS', '/* ---------- Search everything') + '; return closeoutProgress;')();
  assert.deepEqual(closeoutProgress({}), { done: 0, total: 4, ready: false });
  const j = { drafts: { nextdoor: { posted: true }, google: { posted: true }, story: {} }, postSkip: { website: 'No good photos' } };
  assert.equal(closeoutProgress(j).done, 3);
  j.postSkip.story = 'Other';
  assert.equal(closeoutProgress(j).ready, true);
});

test('lead stats count new, open, close rate and booked value', () => {
  const src = grab('const LEAD_OPEN', 'const LOST_WHY') + grab('function leadStats', 'async function renderLeads');
  const leadStats = new Function('DAY', src + '; return leadStats;')(DAY);
  const now = new Date(2026, 11, 20).getTime();
  const s = leadStats([
    { stage: 'new', at: now - DAY }, { stage: 'quoted', at: now - 2 * DAY },
    { stage: 'won', at: now - 5 * DAY, stageAt: now - DAY, value: 300 }, { stage: 'lost', at: now - 10 * DAY },
    { stage: 'won', at: now - 200 * DAY, value: 999 },
  ], now);
  assert.equal(s.fresh, 1); assert.equal(s.open, 2); assert.equal(s.rate, 50); assert.equal(s.wonValue, 300); assert.equal(s.monthWon, 1);
});

test('to-dos and app tasks sort into overdue, today, tomorrow, later and anytime', () => {
  const dayKey = d => d.toISOString().slice(0, 10);
  const today = dayKey(new Date()), tmrw = dayKey(new Date(Date.now() + DAY)), past = dayKey(new Date(Date.now() - 3 * DAY)), later = dayKey(new Date(Date.now() + 9 * DAY));
  const tdKeys = () => ({ today, tmrw });
  const taskGroups = new Function('tdKeys', 'dayKey', grab('function taskGroups', 'function taskRowHtml') + '; return taskGroups;')(tdKeys, dayKey);
  const g = taskGroups([{ key: 'a', date: past }, { key: 'b', date: today }, { key: 'c', date: tmrw }, { key: 'd', date: later }, { key: 'e', date: '' }]);
  assert.deepEqual(Object.fromEntries(Object.entries(g).map(([k, l]) => [k, l.map(t => t.key)])), { overdue: ['a'], today: ['b'], tomorrow: ['c'], later: ['d'], someday: ['e'], done: [] });
});

test('leads and the task state sync across devices and go in backups', () => {
  assert.match(html, /leads: 'cs_leads', taskstate: 'cs_taskstate'/);
  assert.match(html, /BK_KEYS = \[[^\]]*'cs_leads', 'cs_taskstate'\]/);
});
