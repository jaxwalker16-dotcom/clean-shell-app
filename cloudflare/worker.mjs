// Cloudflare Worker for the Clean Shell CRM: serves the app's files and runs the /api/* server parts.
// The handlers are the same ones Netlify used (netlify/functions/_*.mjs); only storage differs (D1, see d1.mjs).
import { blobStore, syncHandlerD1, scheduleReader } from './d1.mjs';
import { migrateHandler } from './migrate.mjs';
import { ingestHandler, leadsHandler, runFeeds, sendPush } from '../netlify/functions/_leads.mjs';
import { publishHandler, imageHandler, inboxHandler, viewHandler, actionHandler, followupsSyncHandler, followupsRun, quoteHandler, quotePhotoHandler } from '../netlify/functions/_portal.mjs';
import { bookingHandler, bookingDecideHandler } from '../netlify/functions/_booking.mjs';
import { workFeedHandler, workImageHandler, workPublishHandler } from '../netlify/functions/_work.mjs';
import { sendHandler, inboundHandler, threadsHandler } from '../netlify/functions/_sms.mjs';
import { lookupHandler } from '../netlify/functions/_lookup.mjs';
import { payResultHandler } from '../netlify/functions/_pay.mjs';
import { startHandler, callbackHandler, tokenHandler, disconnectHandler } from './drive.mjs';
import { ladderRoutes, ladderAlerts } from './ladder.mjs';

// Workers can't reach private networks at all, so the "is this a public address?" DNS check isn't needed here.
const lookup = async () => [{ address: '198.51.100.1' }];

const stores = env => ({ leads: blobStore(env.DB, 'leads'), portal: blobStore(env.DB, 'portal'), sms: blobStore(env.DB, 'sms'), drive: blobStore(env.DB, 'drive') });

// A ping on every device that turned on notifications in the app.
const notify = env => payload => sendPush(stores(env).leads, payload, env);

const ROUTES = {
  sync: (req, env) => syncHandlerD1(req, { db: env.DB, env }),
  migrate: (req, env) => migrateHandler(req, { db: env.DB, stores: stores(env), env }),
  leads: (req, env) => leadsHandler(req, { store: stores(env).leads, env, lookup }),
  'leads-ingest': (req, env) => ingestHandler(req, { store: stores(env).leads, env }),
  'portal-publish': (req, env) => publishHandler(req, { store: stores(env).portal, env }),
  'portal-image': (req, env) => imageHandler(req, { store: stores(env).portal, env }),
  'portal-inbox': (req, env) => inboxHandler(req, { store: stores(env).portal, env }),
  'portal-view': (req, env) => viewHandler(req, { store: stores(env).portal, env }),
  'portal-action': (req, env) => actionHandler(req, { store: stores(env).portal, env }),
  booking: (req, env) => bookingHandler(req, { store: stores(env).portal, load: scheduleReader(env.DB), notify: notify(env) }),
  'booking-decide': (req, env) => bookingDecideHandler(req, { store: stores(env).portal, env }),
  'followups-sync': (req, env) => followupsSyncHandler(req, { store: stores(env).portal, env }),
  quote: (req, env) => quoteHandler(req, { store: stores(env).portal, notify: notify(env) }),
  'quote-photo': (req, env) => quotePhotoHandler(req, { store: stores(env).portal }),
  work: (req, env) => workFeedHandler(req, { store: stores(env).portal }),
  'work-image': (req, env) => workImageHandler(req, { store: stores(env).portal, env }),
  'work-publish': (req, env) => workPublishHandler(req, { store: stores(env).portal, env }),
  'sms-send': (req, env) => sendHandler(req, { store: stores(env).sms, env }),
  'sms-inbound': (req, env) => inboundHandler(req, { store: stores(env).sms, env }),
  'sms-threads': (req, env) => threadsHandler(req, { store: stores(env).sms, env }),
  'pay-result': (req, env) => payResultHandler(req, { store: stores(env).portal }),
  'product-lookup': (req, env) => lookupHandler(req, { env, lookup }),
  'drive-start': (req, env) => startHandler(req, { store: stores(env).drive, env }),
  'drive-token': (req, env) => tokenHandler(req, { store: stores(env).drive, env }),
  'drive-disconnect': (req, env) => disconnectHandler(req, { store: stores(env).drive, env }),
  // Ladder, the personal tracker at /ladder/ (see ladder.mjs).
  ...ladderRoutes,
  // Lets the app tell which host it's on (and that this server is the Cloudflare one).
  health: () => new Response(JSON.stringify({ ok: true, host: 'cloudflare' }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }),
};

async function followups(env) {
  const st = stores(env);
  const send = async (to, body) => {
    const r = await sendHandler(new Request('https://local/api/sms-send', { method: 'POST', headers: { 'x-app-key': env.APP_KEY }, body: JSON.stringify({ to, body }) }), { store: st.sms, env });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'send failed');
  };
  return followupsRun({ store: st.portal, env, send });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/api\/([a-z-]+)\/?$/);
    if (m) {
      if (!env.DB) return new Response(JSON.stringify({ error: 'The database isn\'t connected to this Worker yet' }), { status: 500, headers: { 'content-type': 'application/json' } });
      const h = ROUTES[m[1]];
      if (!h) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'content-type': 'application/json' } });
      try { return await h(req, env); }
      catch (e) { console.error(m[1], e && e.stack || e); return new Response(JSON.stringify({ error: 'Server error' }), { status: 500, headers: { 'content-type': 'application/json' } }); }
    }
    // Google sends the browser back here after the Drive sign-in (see drive.mjs).
    if (url.pathname === '/auth/google/callback') {
      if (!env.DB) return new Response('The database isn\'t connected to this Worker yet', { status: 500 });
      try { return await callbackHandler(req, { store: stores(env).drive, env }); }
      catch (e) { console.error('drive-callback', e && e.stack || e); return Response.redirect(url.origin + '/?drive=error&why=' + encodeURIComponent('Server error during Google sign-in') + '#/settings', 302); }
    }
    return env.ASSETS.fetch(req);
  },
  // Cron (see wrangler.jsonc): Scout's RSS feeds every 15 minutes, follow-up texts every 10.
  async scheduled(event, env, ctx) {
    if (event.cron === '*/15 * * * *') {
      ctx.waitUntil(runFeeds({ store: stores(env).leads, lookup, env }));
      ctx.waitUntil(ladderAlerts(env).catch(e => console.error('ladder-alerts', e && e.stack || e)));
    } else ctx.waitUntil(followups(env));
  },
};
