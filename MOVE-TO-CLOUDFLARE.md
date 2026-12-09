# Moving the CRM from Netlify to Cloudflare (free)

Cloudflare's free plan has no deploy credits, so updates can go out as often as needed. The CRM runs there as one Cloudflare Worker: it serves the app and runs the same server parts (sync, Scout, quote form, notifications, texting, booking, customer links). Data lives in a free Cloudflare D1 database that's created automatically on the first deploy.

Free plan limits that matter: 100,000 requests a day (the app uses roughly 10 a minute per open phone), 5 GB of storage, and 100,000 saved changes a day.

## What changes for you
- New address: `https://cleanshellcrm.<your-subdomain>.workers.dev` (Cloudflare shows it after the first deploy). You can add your own domain later.
- Re-add the Home Screen app, type the app key once per device, and turn notifications back on.
- Point the website quote form, the Gmail script and the Nextdoor shortcut at the new address.

## Steps
1. **Merge the pull request** on GitHub. The Netlify site keeps working as before until you switch.
2. **Make a Cloudflare account** at dash.cloudflare.com/sign-up (free, no card).
3. **Connect the repo.** Workers & Pages → Create application → Import a repository (GitHub) → allow access to `clean-shell-app` → pick it.
   - Project name: **cleanshellcrm** (it must match, or the build fails).
   - Leave the build command empty. Deploy command: `npx wrangler deploy` (the default).
   - Save and Deploy. The first deploy also creates the database.
4. **Add your app key.** In the new Worker: Settings → Variables and Secrets → Add → type **Secret**, name `APP_KEY`, value: the same key you used on Netlify (Netlify → Site configuration → Environment variables shows it). Using the same key is what lets Cloudflare copy your data from Netlify.
   - Also add `PUBLIC_URL` = your new address (plain text).
   - If you set up business texting, copy `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` (or `TWILIO_MESSAGING_SERVICE_SID`) the same way.
5. **Bring your data over.** On your phone, open the new address in Safari → Money → Services, prices & settings → Online features → paste the app key → scroll to **Bring data from the old address** → **Bring my data over**.
   - This needs the old Netlify address to be online. If Netlify has paused it, do this step after your Netlify credits reset. Until then the new address works, just without your old data.
   - Job photos are kept only on each phone. To bring them too: open the OLD address, Settings → Backup → Save backup (Include photos on). Then on the new address, Backup → Restore that file.
6. **Home Screen app:** delete the old icon. In Safari on the new address, Share → Add to Home Screen. Open it from the icon and type the app key if asked. Repeat on each phone or iPad.
7. **Notifications:** Scout → Setup → Turn on notifications (on each device).
8. **Website quote form:** in Squarespace, change the form's address from `https://cleanshellcrm.netlify.app/api/quote` to `https://<new address>/api/quote`.
9. **Gmail script:** in the new app, Scout → Setup → Copy Gmail script, then paste it over the old code at script.google.com and save. (Its address and key update with it.)
10. **Nextdoor shortcut (Claude in Chrome):** change the CRM address in the shortcut to the new one, and open the new address once in that Chrome to type the app key.
11. **Texting (if used):** in Twilio, set the number's incoming message webhook to `https://<new address>/api/sms-inbound`.
12. **Links you already sent:** customer portal links and the booking page point at the old address. New ones you send from the new app use the new address. Update any booking link on your website.
13. **When everything works:** in Netlify, Site configuration → Build & deploy → Stop builds, so new updates don't try to use Netlify credits. You can delete the Netlify site later.

## For developers
- `wrangler.jsonc`: Worker config (static assets from the repo root, filtered by `.assetsignore`; D1 binding `DB`; crons for Scout feeds and follow-up texts).
- `cloudflare/worker.mjs`: routes `/api/*` to the same handlers Netlify uses in `netlify/functions/_*.mjs`.
- `cloudflare/d1.mjs`: a Netlify-Blobs-shaped store on D1, and sync stored one row per record.
- `cloudflare/migrate.mjs`: `POST /api/migrate` copies data from the old Netlify site step by step.
- Local run: `npx wrangler dev` with `APP_KEY=...` in `.dev.vars`. Tests: `node --test tests/<file>.test.mjs`.
