# Scout: find local people asking about detailing

Scout is the tab with the radar icon. It lists local posts where someone asks about detailing: Nextdoor, Facebook groups like Cherokee Connect, Reddit, and Google Alerts. Each post comes with a suggested reply, a link to the post, and an **Add as lead** button that saves the person to Clients.

Scout never posts or replies for you. You copy the reply and post it from your own account, so none of your accounts break any site's rules.

## How posts get in
- **Alert emails (main path).** Nextdoor, Facebook, Reddit alert services and Google Alerts all email you. A small Google script in your Gmail forwards those emails to Scout every 10 minutes. Scout splits digests into single posts, keeps the ones asking about detailing, and skips ads from other detailers, job posts and items for sale.
- **RSS feeds.** Google Alerts can give you a feed link instead of email. Paste it in Scout → Setup and Scout checks it every 15 minutes.
- **By hand.** Tap **+** on Scout and paste any post you see.
- **Quick searches.** One-tap links on the Scout tab open Reddit, Nextdoor and your Facebook groups already searched for detailing posts.

## Why not read Reddit, Nextdoor and Facebook directly?
- **Nextdoor and Facebook groups** have no way for outside apps to read posts. Scraping them breaks their rules and can get your account banned.
- **Reddit** stopped accepting new API requests on Oct 31, 2026, ended RSS feeds on Nov 13, 2026, and is closing the rest of its public API by March 2027. Scout uses a Reddit alert service that emails you instead.

## Setup (about 20 minutes)
1. **Deploy this version.** The site needs to be deployed from GitHub or the Netlify CLI, the same way as texting, because Scout's server parts are Netlify functions. Drag-and-drop doesn't build them. The `APP_KEY` you already set up for online features is all Scout needs. No new keys.
2. **Turn on alert emails** (the Scout → Setup screen has the same steps):
   - **Nextdoor:** Settings → Notifications → Email. Turn on the Daily Digest and post emails for your neighborhood and nearby ones.
   - **Facebook groups:** in each group, ··· → Notifications → **All posts**. Then Settings → Notifications → Groups → turn on **Email**. Facebook doesn't email every group post, so also add your groups in Scout → Setup to get a one-tap group search link.
   - **Reddit:** sign up for **F5Bot** (f5bot.com) or **KWatch.io** with the same Gmail. Add keywords such as `detailing Atlanta`, `detailer Marietta`, `ceramic coating Woodstock`, `car detail Canton`. F5Bot is free for personal use. Its business plan is $49.99/month. KWatch is free for 2 keywords and $19/month for more. Prices were checked Nov 19, 2026.
   - **Google Alerts:** google.com/alerts. Try `"car detailing" Canton GA`, `"mobile detailing" Woodstock`, `"ceramic coating" Marietta`.
3. **Connect Gmail:** in the app, open Scout → Setup → **Copy Gmail script**. Then:
   1. Go to **script.google.com** with the Gmail account that gets the alerts, and choose **New project**.
   2. Replace the sample code with the script.
   3. Choose **setup** in the function menu and press **Run**. Approve the Gmail permission. Google may warn that the app isn't verified, because you wrote it yourself. Choose Advanced → Go to project.
   4. That's all. It runs every 10 minutes.

## Good to know
- The script only reads emails from the senders listed at its top: nextdoor.com, facebookmail.com, f5bot.com, kwatch.io, syften.com and Google Alerts. Add more senders to that list if you like.
- The script contains your APP_KEY. Keep it in your own Google account.
- Scout keeps about 400 posts. Posts you replied to or added as leads are kept first.
- Adjust **How picky** and **Extra keywords** in Scout → Setup if you see too much or too little.
- Many Facebook groups only allow business replies when someone asks for a recommendation. Follow each group's rules.

## Phone notifications
Scout → Setup → **Turn on notifications**. You'll get one ping for every new Scout post, whatever the source. On iPhone, add the CRM to your Home Screen and open it from that icon first, because iOS only allows notifications for installed web apps (iOS 16.4 or later). Turn them on separately on each phone or iPad you use. No keys or setup on Netlify are needed.

## Nextdoor watcher (Claude in Chrome)
`skills/nextdoor-scout/SKILL.md` is a Claude skill that reads your logged-in Nextdoor in Chrome every 1–2 hours and sends matching posts to Scout. It never posts or replies.
- **One time:** in Chrome, open the CRM and enter your APP_KEY under Money → Services, prices & settings → Business texting. The watcher uses it from there.
- **Keep open:** the Claude desktop app with Claude in Chrome connected, Chrome running with Nextdoor logged in, and the computer awake.
- **Schedule it** in the Claude desktop app as a scheduled task every 1–2 hours with the prompt "Run the nextdoor-scout skill".
- Nextdoor's terms don't allow automated access, so use it at your own risk. Each run uses some of your Claude usage.
