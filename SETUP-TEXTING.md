# Online features setup: texting, customer links, booking, auto follow-ups

Once the app is on Netlify with the APP_KEY below, these turn on:
- **Customer links** (quotes with Good/Better/Best, signatures and deposits, invoices, condition reports, memberships): `https://YOUR-SITE/portal.html#t=…`
- **Online booking:** `https://YOUR-SITE/book.html`. Put it on Google, Instagram and your website. Requests show up at the top of Jobs.
- **Automatic follow-ups:** a server job runs every 10 minutes and sends texts that are due (quiet hours 8 PM–8 AM). These need the Twilio steps below.
- **Business texting:** texts go out from a Clean Shell number, and replies land in the Messages tab.

The customer links and booking page only need steps 2, 3 (APP_KEY and PUBLIC_URL) and 5. Twilio is only needed for texting and automatic follow-ups.

## What you need
- A **Twilio** account (twilio.com) with a local number, such as an Atlanta area code.
- US carrier registration ("A2P 10DLC"). Carriers require it before a business number can text customers. Sign up for:
  - **Sole Proprietor**, if Clean Shell has **no EIN** (you file taxes under your SSN).
  - **Low Volume Standard**, if Clean Shell **has an EIN**. Don't choose Sole Proprietor with an EIN.
  - Approval usually takes a few days to a couple of weeks. Twilio walks you through it in the Console under Messaging → Regulatory Compliance.
- The app hosted on **Netlify, deployed from GitHub** so the texting server gets built. Netlify's drag-and-drop page only hosts plain files, so it can't run the texting server.

## Steps
1. **Twilio:** create the account, buy a local number with SMS turned on, and complete the A2P registration above. Describe the use case as: "Appointment updates, arrival notices, invoices and follow-ups for mobile car detailing customers who booked a service." Add a sample message, such as the On my way text.
2. **Deploy the app from GitHub to Netlify.** Claude can do this part if you connect GitHub.
3. **In Netlify, open Site settings → Environment variables** and add:
   - `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` (from the Twilio Console home page)
   - `TWILIO_FROM`: your Twilio number, like `+14705551234`. If you use a Messaging Service, set `TWILIO_MESSAGING_SERVICE_SID` instead.
   - `APP_KEY`: make up a long password. The app sends it so nobody else can use your texting server.
   - `PUBLIC_URL`: your site address, like `https://cleanshell-jobs.netlify.app`
   
   Then redeploy.
4. **Back in Twilio, open your number → Messaging → "A message comes in"**: set Webhook, HTTP POST, `https://YOUR-SITE/api/sms-inbound`
5. **In the app, open Money → Services, prices & messages → Business texting**: tick "Send texts from the business number", paste your APP_KEY, then tap **Test connection**. It should say Connected and show your number.

## Good to know
- Only text people who gave you their number for their detail. Twilio handles STOP / opt-outs automatically.
- New replies show a red badge on Customers. The app checks every 30 seconds while it's open, and every few seconds inside a chat. It doesn't send phone notifications yet.
- Messages are stored on your Netlify site (Netlify Blobs). The app keeps the last 500 per customer.
- Rough cost: about $1–2/month for the number, around a cent per text, plus a small monthly registration fee.

## Sync across devices
Once `APP_KEY` is set on Netlify, paste the same key into the app on each device (Money → Services, prices & settings → Online features). Clients, jobs, schedule, products, expenses, networking and settings then stay the same on every device. They sync within a few seconds, and right away when you open the app.
- Set up your main device first (the one with your real data). When you add the key on another device that already has data, the app asks whether to replace it with the online copy (choose this) or combine both.
- Photos aren't synced. They go to Google Drive. Product photos and receipt photos stay on the device that took them.
- Offline edits wait on the device and sync when you're back online. If the same thing is edited on two devices, the newest edit wins.
