# Google Drive setup (stays connected)

The CRM uploads job photos, videos, signed checklists and receipts to your Google Drive, into a **Clean Shell Jobs** folder with one folder per job (Checklist, Interior, Exterior, Marketing) and a Receipts folder. The Google sign-in lives on the server, so you connect once and it stays connected on every device that has your app key.

Already done in Google Cloud (project **Clean Shell CRM** on jaxwalker16@gmail.com): Drive API on, sign-in screen published, access limited to files the app creates, and a Web client with:
- JavaScript origin: `https://cleanshellcrm.jaxwalker16.workers.dev`
- Redirect URI: `https://cleanshellcrm.jaxwalker16.workers.dev/auth/google/callback`

## Steps
1. **Merge the pull request** on GitHub. Cloudflare deploys it automatically.
2. **Add the two Google settings to the Worker.** Cloudflare → Workers & Pages → cleanshellcrm → Settings → Variables and Secrets → Add:
   - `GOOGLE_CLIENT_ID` (type **Text**): the `client_id` from the JSON file you downloaded from Google.
   - `GOOGLE_CLIENT_SECRET` (type **Secret**): the `client_secret` from that file.
   - Save and deploy.
3. **Connect.** In the app: Settings (gear) → Google Drive → set "Google account to use" to the account whose Drive you want → **Save & connect** → pick that account and allow Drive access. You land back in Settings with "Connected and stays signed in."

## Notes
- If you change the app's address (your own domain, say), add the new address as an origin and `<new address>/auth/google/callback` as a redirect URI in Google Cloud → Google Auth Platform → Clients → Clean Shell CRM Web.
- Disconnect in Settings signs the CRM out of Google. Files already in Drive stay there.
- Don't upload a logo on Google's Branding page: that makes Google require a review.
- The privacy page Google's sign-in screen links to is `/privacy` (privacy.html).
