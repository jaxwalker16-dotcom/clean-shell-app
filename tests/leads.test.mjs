import assert from 'node:assert/strict';
import { score, postsFromEmail, postsFromFeed, ingestHandler, leadsHandler } from '../netlify/functions/_leads.mjs';

// Who is asking about detailing, and who isn't
assert.ok(score('Can anyone recommend a good mobile detailer in Woodstock?').score >= 70);
assert.ok(score('My car smells like sour milk, my kid spilled a bottle. Help!').score >= 50);
assert.equal(score('Now booking! Mobile detailing in Marietta, DM me to book').score, 0);
assert.equal(score('Who does ceramic tile installation near Roswell?').score, 0);
assert.equal(score('There is a weird smell in my basement, any suggestions?').score, 0);
assert.equal(score('Anyone know a good place to fix water spots on my shower glass?').score, 0);

// A Nextdoor digest splits into posts; only the detailing one is kept, with its own link
const nd = { from: 'Nextdoor <no-reply@rs.email.nextdoor.com>', subject: 'Today on Nextdoor', text: 'Lost dog near Sixes Rd\nHas anyone seen a brown lab?\nView post <https://nextdoor.com/p/AAA>\n\nCar detailing recommendations?\nSarah M. · Towne Lake\nCan anyone recommend someone to detail a minivan? Dog hair everywhere.\nView post <https://nextdoor.com/p/BBB>\n\nUnsubscribe <https://nextdoor.com/unsubscribe/x>' };
const ndPosts = postsFromEmail(nd);
assert.equal(ndPosts.length, 1);
assert.equal(ndPosts[0].url, 'https://nextdoor.com/p/BBB');
assert.equal(ndPosts[0].town, 'Towne Lake');
assert.ok(!/Lost dog/.test(ndPosts[0].snippet));

// Facebook group notification (HTML only)
const fb = postsFromEmail({ from: 'Facebook <notification@facebookmail.com>', subject: 'Jen K. posted in Cherokee Connect', html: '<p>"Does anyone know a mobile car detail service that does odor removal?"</p><a href="https://www.facebook.com/groups/1/posts/2/">View post</a><a href="https://www.facebook.com/settings?tab=notifications">Settings</a>' });
assert.equal(fb.length, 1);
assert.equal(fb[0].url, 'https://www.facebook.com/groups/1/posts/2/');

// Google Alerts feed: unwraps the google.com/url link
const feed = postsFromFeed('<feed><entry><title>Who does ceramic coating in Marietta?</title><link href="https://www.google.com/url?rct=j&amp;url=https://forum.example.com/t/1&amp;ct=ga"/><content>For my truck</content></entry></feed>', 'https://www.google.com/alerts/feeds/1/2');
assert.equal(feed[0].url, 'https://forum.example.com/t/1');

// Handlers: key required, duplicates skipped, status updates stick
const m = new Map(); const store = { get: async k => m.has(k) ? JSON.parse(m.get(k)) : null, setJSON: async (k, v) => m.set(k, JSON.stringify(v)) };
const env = { APP_KEY: 'k' };
const req = (body, key = 'k', method = 'POST') => new Request('https://x/api', { method, headers: { 'x-app-key': key }, body: body ? JSON.stringify(body) : undefined });
assert.equal((await ingestHandler(req({ emails: [nd] }, 'wrong'), { store, env })).status, 401);
assert.equal((await (await ingestHandler(req({ emails: [nd] }), { store, env })).json()).added, 1);
assert.equal((await (await ingestHandler(req({ emails: [nd] }), { store, env })).json()).added, 0);
const { items } = await (await leadsHandler(req(null, 'k', 'GET'), { store, env })).json();
await leadsHandler(req({ update: { id: items[0].id, status: 'lead', customerId: 'c1' } }), { store, env });
const after = await (await leadsHandler(req(null, 'k', 'GET'), { store, env })).json();
assert.equal(after.items[0].status, 'lead');
assert.equal(after.meta.lastEmailAt > 0, true);
console.log('leads tests passed');

// Nextdoor watcher batch: dedupes against the same post from a Nextdoor email
{
  const m2 = new Map(); const st = { get: async k => m2.has(k) ? JSON.parse(m2.get(k)) : null, setJSON: async (k, v) => m2.set(k, JSON.stringify(v)) };
  await ingestHandler(req({ emails: [nd] }), { store: st, env });
  const r = await (await ingestHandler(req({ posts: [
    { source: 'nextdoor', title: 'Car detailing recommendations?', text: 'Can anyone recommend someone to detail a minivan?', url: 'https://nextdoor.com/p/BBB?share=1', town: 'Towne Lake' },
    { source: 'nextdoor', title: 'Ceramic coating?', text: 'Who does ceramic coating near Canton? Worth it for a new truck?', url: 'https://nextdoor.com/p/CCC' },
    { source: 'nextdoor', title: 'Now booking', text: 'Now booking mobile detailing, DM me to book!', url: 'https://nextdoor.com/p/DDD' },
  ] }), { store: st, env })).json();
  assert.equal(r.added, 1); // BBB already came in by email, DDD is an ad
  const all = await (await leadsHandler(req(null, 'k', 'GET'), { store: st, env })).json();
  assert.ok(all.items.some(i => i.url === 'https://nextdoor.com/p/CCC' && i.source === 'Nextdoor' && i.town === 'Canton'));
  // push subscriptions
  assert.equal((await leadsHandler(req({ subscribe: { endpoint: 'http://bad' } }), { store: st, env })).status, 400);
  const pk = await (await leadsHandler(new Request('https://x/api?vapid=1', { headers: { 'x-app-key': 'k' } }), { store: st, env })).json();
  assert.ok(pk.publicKey.length > 80);
}
console.log('watcher + push tests passed');
