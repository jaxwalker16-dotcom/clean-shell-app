// Networking events from network-events.json: added once, never duplicated or brought back, and his own PowerCore entry is kept.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = read('index.html');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const { netFeedPlan, netOccurs } = new Function('DAY', grab('const netKeyDate', 'function netTitle') .replace('function netNth', 'const dayKey = 0; function netNth') + grab('const isPowerCore', 'const NetFeed') + '; return { netFeedPlan, netOccurs };')(864e5);
const feed = JSON.parse(read('network-events.json')).events, today = '2026-12-23';

test('every event in the file is complete', () => {
  assert.equal(new Set(feed.map(e => e.id)).size, feed.length);
  for (const e of feed) {
    assert.match(e.date, /^\d{4}-\d\d-\d\d$/); assert.match(e.time, /^\d\d:\d\d$/); assert.ok(e.name && e.duration);
    if (e.kind === 'event') { assert.ok(e.location, e.id); assert.match(e.url, /^https:\/\//); }
  }
});

test('first run adds everything, second run adds nothing, and a deleted event stays deleted', () => {
  const a = netFeedPlan(feed, [], {}, today);
  assert.equal(a.puts.length, feed.length);
  assert.equal(netFeedPlan(feed, a.puts, a.seen, today).puts.length, 0);
  assert.equal(netFeedPlan(feed, [], a.seen, today).puts.length, 0);
});

test('PowerCore lands on Wednesdays and skips the no-meeting weeks', () => {
  const p = netFeedPlan(feed, [], {}, today).puts.find(e => e.name === 'PowerCore');
  assert.ok(netOccurs(p, '2026-12-30') && netOccurs(p, '2027-01-06'));
  assert.ok(!netOccurs(p, '2027-01-07') && !netOccurs(p, '2027-11-24'));
});

test('a PowerCore group he already has is not duplicated, and is only changed if it is not a weekly Wednesday', () => {
  const mine = { id: 'x', kind: 'group', name: 'Power Core Canton', date: '2026-12-02', time: '07:30', repeat: 'weekly', notes: 'dues' };
  assert.ok(!netFeedPlan(feed, [mine], {}, today).puts.some(e => /power\s*core/i.test(e.name)));
  const moved = netFeedPlan(feed, [{ ...mine, date: '2026-12-03' }], {}, today).puts.filter(e => /power\s*core/i.test(e.name));
  assert.equal(moved.length, 1); assert.equal(moved[0].id, 'x'); assert.equal(moved[0].date, '2026-12-30'); assert.equal(moved[0].notes, 'dues');
});

test('past one-time events are not added, and a higher rev updates the saved copy but keeps his notes', () => {
  const f = [{ id: 'e', kind: 'event', name: 'Mixer', date: '2027-01-12', time: '16:30', notes: 'n' }];
  assert.equal(netFeedPlan(f, [], {}, '2027-01-13').puts.length, 0);
  const [u] = netFeedPlan([{ ...f[0], time: '17:00', rev: 2 }], [{ ...f[0], notes: 'met Sam' }], { e: 1 }, today).puts;
  assert.equal(u.time, '17:00'); assert.equal(u.notes, 'met Sam'); assert.equal(u.rev, undefined);
});
