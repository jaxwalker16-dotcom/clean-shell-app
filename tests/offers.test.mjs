// New Year offers: who gets asked, what the text says, and which reminders show up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const DAY = 864e5, now = Date.now();
const src = grab('const digits', '\n') + grab('function custJobs', '\n') + grab('const CLIENT_TAGS', 'const tagPill') + grab('const LEAD_OPEN', 'const LOST_WHY') + grab('const OFFER_MONTHS', 'async function setOffer') + grab('function offerTasks', 'const TaskState');
const { offerPeople, offerText, offerTasks, offerUntil, offerSaved } = new Function('DAY', 'jobDate', 'fmtDate', 'dayKey', src + '; return { offerPeople, offerText, offerTasks, offerUntil, offerSaved };')(DAY, j => j.at, t => String(t), d => d.toISOString().slice(0, 10));
const ph = n => '770555' + String(1000 + n);

test('past clients come first; members, lost clients, duplicates and people with no phone are left out', () => {
  const cs = [
    { id: 'a', name: 'Past', phone: ph(1) }, { id: 'b', name: 'Member', phone: ph(2), membership: { active: true } }, { id: 'c', name: 'Lost', phone: ph(3), tag: 'lost' },
    { id: 'd', name: 'No phone' }, { id: 'e', name: 'Lead client', phone: ph(5), tag: 'lead' }, { id: 'f', name: 'Unlinked', phone: ph(6) },
  ];
  const jobs = [{ customerId: 'a', at: now - 300 * DAY, vehicle: 'Tahoe', size: 'L', status: 'Done' }, { customerId: 'd', at: now - 9 * DAY, status: 'Done' }];
  const leads = [
    { id: '1', stage: 'new', name: 'Lead client', phone: ph(5), customerId: 'e', at: now }, { id: '2', stage: 'quoted', name: 'Dup of member', phone: ph(2), at: now },
    { id: '3', stage: 'lost', name: 'Lost lead', phone: ph(7), at: now }, { id: '4', stage: 'contacted', name: 'Past again', phone: ph(1), at: now }, { id: '5', stage: 'new', name: 'Asked not to', phone: ph(3), at: now },
  ];
  const got = offerPeople(cs, jobs, leads);
  assert.deepEqual(got.map(p => p.key).sort(), ['c:a', 'c:f', 'l:1']);
  assert.equal(got[0].key, 'c:a'); assert.equal(got[0].size, 'L'); assert.equal(got[0].group, 'past');
});

test('someone who signed up stays on the list, and shows as ended if their membership stops', () => {
  const offer = { kind: 'detail', status: 'joined', at: now, until: now + 180 * DAY };
  const [on] = offerPeople([{ id: 'a', phone: ph(1), offer, membership: { active: true } }], [], []);
  assert.equal(on.ended, false);
  const [off] = offerPeople([{ id: 'a', phone: ph(1), offer, membership: { active: false } }], [], []);
  assert.equal(off.ended, true);
});

test('texts use the right prices for the size', () => {
  assert.match(offerText('detail', { name: 'Sam Lee', size: 'L' }), /^Hey Sam, .*\$159 instead of \$286/);
  assert.match(offerText('coating', { name: '', size: 'S' }), /^Hey there, .*\$899 instead of \$1,149/);
  assert.match(offerText('reply', { size: 'M' }), /\$139 instead of \$253/);
  assert.match(offerText('ask', { name: 'Sam', vehicle: 'Civic' }), /your Civic detailed\?$/);
});

test('six months lands on the same day, or the last day of a shorter month', () => {
  assert.equal(new Date(offerUntil(new Date(2027, 0, 15, 12))).toDateString(), new Date(2027, 6, 15).toDateString());
  assert.equal(new Date(offerUntil(new Date(2027, 7, 31, 12))).toDateString(), new Date(2028, 1, 29).toDateString());
});

test('reminders: no reply after 4 days, a yes that never started, and six months nearly up', () => {
  const p = (key, offer, extra) => ({ key, name: 'Sam Lee', offer, ...extra });
  const keys = offerTasks([
    p('a', { status: 'texted', at: now - 2 * DAY }), p('b', { status: 'texted', at: now - 5 * DAY }), p('c', { status: 'yes', at: now - 2 * DAY }),
    p('d', { status: 'joined', at: 0, until: now + 10 * DAY }), p('e', { status: 'joined', at: 0, until: now + 60 * DAY }), p('f', { status: 'joined', at: 0, until: now + 10 * DAY }, { ended: true }), p('g', { status: 'no', at: 0 }),
  ], now).map(t => t.key.split(':').slice(0, 2).join(':'));
  assert.deepEqual(keys, ['offer:b', 'offeryes:c', 'offerend:d']);
});

test('stopping early owes back exactly what they saved, and nothing is guessed for a custom price', () => {
  assert.equal(offerSaved({ offer: { kind: 'detail' }, membership: { price: 119 } }), 97);
  assert.equal(offerSaved({ offer: { kind: 'coating' }, membership: { price: 139 } }), 300);
  assert.equal(offerSaved({ offer: { kind: 'coating' }, membership: { price: 100 } }), null);
});
