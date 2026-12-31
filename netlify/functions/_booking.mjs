// Online booking (cleanshelldetailing.com/book). A visitor picks a package, a day and an arrival window; Jax approves it in the CRM.
// Open times come straight from the synced schedule, so they stay right even when no phone has the app open.
import crypto from 'node:crypto';
import { e164 } from './_sms.mjs';
import { pushInbox, updateJSON, cors, cjson, authed } from './_portal.mjs';
import { priceBooking, publicMenu, PACKAGES } from './_bookmenu.mjs';

const clip = (s, n) => String(s ?? '').slice(0, n);
const TZ = 'America/New_York', DAY = 864e5;
const LATEST = 21 * 60;        // a job has to be done by 9 PM
const NOTICE = 12 * 60;        // minutes of notice before a window opens
export const DEFAULTS = { on: true, bookDays: [0, 3, 4, 5], openDates: [], windows: [{ start: '08:00', end: '09:00' }, { start: '12:00', end: '13:00' }, { start: '16:00', end: '17:00' }], span: 42 };

// Jax's January 2027 days: Thursdays open, three Saturdays open, five days reserved. The app copies these into the synced
// settings (applyJanuary in index.html) and marks them booking.jan2027; until that has happened they apply from here.
export const JANUARY = { openDates: ['2027-01-09', '2027-01-16', '2027-01-23'], off: ['2027-01-02', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-30'] };

const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + (m || 0); };
const hhmm = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
const addDays = (k, n) => new Date(Date.parse(k + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
const dow = k => new Date(k + 'T12:00:00Z').getUTCDay();
export function localNow(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
// Closed on New Year's Day, Thanksgiving and Christmas, unless that date is switched on in the CRM's schedule.
const holiday = k => /-(01-01|12-25)$/.test(k) || (k.slice(5, 7) === '11' && dow(k) === 4 && Math.ceil(+k.slice(8) / 7) === 4);
// Same rules as netOccurs() in the app: does a networking event fall on this date?
export function occurs(e, k) {
  if (!e.date || k < e.date || (e.until && k > e.until) || (e.skips || []).includes(k)) return false;
  const diff = Math.round((Date.parse(k) - Date.parse(e.date)) / DAY), n = d => Math.ceil(+d.slice(8) / 7);
  switch (e.repeat || '') {
    case '': return k === e.date;
    case 'weekly': return diff % 7 === 0;
    case 'biweekly': return diff % 14 === 0;
    case 'monthly': return k.slice(8) === e.date.slice(8);
    case 'nth': return dow(k) === dow(e.date) && (n(e.date) >= 5 ? addDays(k, 7).slice(0, 7) !== k.slice(0, 7) : n(k) === n(e.date));
  }
  return false;
}
export function bookingConfig(settings) {
  const s = settings || {}, b = s.booking || {};
  const windows = (Array.isArray(b.windows) ? b.windows : []).filter(w => w && hhmm(w.start) && hhmm(w.end) && w.end > w.start).sort((x, y) => x.start.localeCompare(y.start));
  const bookDays = Array.isArray(b.bookDays) ? b.bookDays : DEFAULTS.bookDays, openDates = Array.isArray(b.openDates) ? b.openDates : [], off = s.offDates || [];
  const cfg = { ...DEFAULTS, on: b.on !== false, bookDays, openDates, windows: windows.length ? windows : DEFAULTS.windows, off, extra: s.extraDates || [] };
  return b.jan2027 ? cfg : { ...cfg, bookDays: [...new Set([...bookDays, 4])], openDates: [...openDates, ...JANUARY.openDates], off: [...off, ...JANUARY.off] };
}

// data = { jobs: [{id, rec|null}], network: [rec], settings }, holds = requests from this page.
// Each window gets `room`: how many minutes of work fit if the visit starts in it. 0 = taken.
export function openDays({ data, holds, now }) {
  const cfg = bookingConfig(data.settings), t = localNow(now), days = [];
  const known = new Set(data.jobs.map(j => j.id));
  const live = data.jobs.map(j => j.rec).filter(j => j && j.date && j.time);
  // A waiting request keeps its time. An approved one does too, until its job has synced; from then on the job decides.
  const held = holds.filter(h => h.status === 'pending' || (h.status === 'approved' && !known.has(h.jobId)));
  const ask = new Map(); for (const h of holds) if (h.jobId) ask.set(h.jobId, h);
  for (let i = 1; i <= cfg.span; i++) {
    const k = addDays(t.date, i);
    if (!(cfg.bookDays.includes(dow(k)) || cfg.openDates.includes(k)) || cfg.off.includes(k) || (holiday(k) && !cfg.extra.includes(k))) continue;
    const busy = [];
    // late = the latest arrival that still keeps that visit's promise
    for (const j of live) if (j.date === k) { const s = toMin(j.time); busy.push({ s, e: s + (+j.duration || 3) * 60, late: j.arrive && j.arrive.from === j.time && hhmm(j.arrive.to) ? toMin(j.arrive.to) : s }); }
    for (const h of held) if (h.date === k) { const s = toMin(h.start); busy.push({ s, e: s + h.mins, late: toMin(h.end) }); }
    for (const e of data.network) if (e.time && e.active !== false && occurs(e, k)) { const s = toMin(e.time); busy.push({ s, e: s + (+e.duration || 60), late: s }); }
    const windows = cfg.windows.map(w => {
      const s = toMin(w.start), e = toMin(w.end);
      let from = s, till = LATEST;
      for (const b of busy) {
        if (b.s === s) return { ...w, room: 0 };
        if (b.s < s) from = Math.max(from, b.e); else till = Math.min(till, b.late);
      }
      if (from > e || (i - 1) * 1440 + (1440 - t.min) + s < NOTICE) return { ...w, room: 0 };
      return { ...w, room: Math.max(0, till - from) };
    });
    days.push({ date: k, windows });
  }
  return { on: cfg.on, days };
}
const fits = (days, date, start, b) => {
  const d = days.find(x => x.date === date), i = d ? d.windows.findIndex(w => w.start === start) : -1;
  return i >= 0 && d.windows[i].room >= b.mins && (!b.allDay || i === 0) ? d.windows[i] : null;
};

const fmtWhen = (date, w) => {
  const t = x => { const [h, m] = x.split(':').map(Number); return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : ''); };
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }) + `, ${t(w.start)} to ${t(w.end)} ${+w.end.slice(0, 2) < 12 ? 'AM' : 'PM'}`;
};
const TAKEN = 'That time was just taken. Please pick another one.';

// Public. GET = menu and open times. POST = send a booking request.
export async function bookingHandler(req, { store, load, notify, now = Date.now() }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const holds = async () => (await store.get('bookings', { type: 'json' })) || [];
  if (req.method === 'GET') return cjson(req, { ...publicMenu(), ...openDays({ data: await load(), holds: await holds(), now }) });
  if (req.method !== 'POST') return cjson(req, { error: 'POST only' }, 405);
  const b = await req.json().catch(() => null);
  if (!b) return cjson(req, { error: 'Something went wrong. Please text us instead.' }, 400);
  if (b.website) return cjson(req, { ok: true }); // honeypot: bots fill hidden fields
  const name = clip(b.name, 80).trim(), phone = e164(b.phone), vehicle = clip(b.vehicle, 120).trim(), address = clip(b.address, 200).trim(), city = clip(b.city, 80).trim();
  if (!name || !phone) return cjson(req, { error: 'Please add your name and a US mobile number.' }, 400);
  if (!vehicle || !address || !city) return cjson(req, { error: 'Please add your car, street address and city.' }, 400);
  const quote = priceBooking(b);
  if (!quote) return cjson(req, { error: 'Please pick your package again.' }, 400);

  const data = await load(), id = crypto.randomUUID();
  const ip = req.headers.get('cf-connecting-ip'), from = ip ? crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16) : '';
  let fail = null, win = null;
  // Checked and saved in one step, so two people can't get the same time.
  await updateJSON(store, 'bookings', [], list => {
    fail = null;
    const recent = list.filter(h => now - h.at < 36e5 && (h.phone === phone || (from && h.from === from)));
    if (recent.length >= 3) { fail = [429, 'We already have your request. We\'ll text you soon.']; return list; }
    const open = openDays({ data, holds: list, now });
    if (!open.on) { fail = [503, 'Online booking is closed right now. Please call or text us.']; return list; }
    win = fits(open.days, b.date, b.start, quote);
    if (!win) { fail = [409, TAKEN, open.days]; return list; }
    const today = localNow(now).date;
    return [...list.filter(h => h.date >= today || now - h.at < DAY), { id, at: now, status: 'pending', date: b.date, start: win.start, end: win.end, mins: quote.mins, phone, from }];
  });
  if (fail) return cjson(req, { error: fail[1], days: fail[2] }, fail[0]);

  const pack = PACKAGES.find(p => p.id === b.pkg);
  const ev = { type: 'booking', name, phone, email: clip(b.email, 120).trim(), vehicle, size: b.size, trim: quote.items.some(i => i.trim) ? b.trim || 'S' : '', address, city,
    service: quote.items.map(i => i.name).join(', '), pkg: b.pkg, items: quote.items, total: quote.total, mins: quote.mins, offer: quote.offer,
    date: b.date, time: win.start, timeEnd: win.end, dirty: b.dirty === true, utilities: ['yes', 'unsure'].includes(b.utilities) ? b.utilities : '', heard: clip(b.heard, 40).trim(), heardNote: clip(b.heardNote, 80).trim(), referredBy: clip(b.referredBy, 80).trim(), notes: clip(b.notes, 2000).trim() };
  try { await pushInbox(store, ev, id); }
  catch (e) { await setHold(store, { id, status: 'declined' }); throw e; } // don't keep a time for a request nobody will see
  if (notify) await notify({ title: 'New booking to approve', body: clip(`${name} · ${pack.full} · ${fmtWhen(b.date, win)} · $${quote.total}`, 160), url: '/#/request/' + id, tag: 'booking-' + id }).catch(() => {});
  return cjson(req, { ok: true, id, when: fmtWhen(b.date, win) });
}

const setHold = (store, { id, status, jobId }) => updateJSON(store, 'bookings', [], list => list.map(h => h.id === id ? { ...h, status, jobId: clip(jobId, 64) } : h));
// App only. POST { id, status: 'approved' | 'declined', jobId } after Jax decides. Declining frees the time.
export async function bookingDecideHandler(req, { store, env }) {
  if (req.method !== 'POST') return cjson(req, { error: 'POST only' }, 405);
  if (!authed(req, env)) return cjson(req, { error: 'Wrong or missing app key' }, 401);
  const b = await req.json().catch(() => null);
  if (!b || !b.id || !['approved', 'declined'].includes(b.status) || (b.status === 'approved' && !b.jobId)) return cjson(req, { error: 'Bad request' }, 400);
  await setHold(store, b);
  return cjson(req, { ok: true });
}
