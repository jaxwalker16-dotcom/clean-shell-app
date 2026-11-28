# Clean Shell Jobs: phase 1 setup

## What it does
- **New job:** customer, phone, vehicle, address, services, agreed price, notes, status.
- **Signed checklist:** take a photo of the signed pre-detail sheet. It's stored separately from your detail shots.
- **Befores:** shoot them with the in-app camera (photo or video) or upload them. Photos stay inside the app and never go to your camera roll.
- **Afters:** tap "+ After" on any shot. The camera shows that shot's before as a see-through ghost so you can line up the after. A grid overlay is also available.
- **Compare:** tap a finished pair to drag a before/after slider.
- **Google Drive:** every photo and video uploads to `Clean Shell Jobs / <date> – <customer> – <vehicle> / Checklist, Before, After`. File names pair up, e.g. `before-03-driver-seat.jpg` and `after-03-driver-seat.jpg`. With no signal, items wait in the app and upload later.
- **Customer texting:** a placeholder for now, planned for later.

## One-time setup (about 20 minutes, on a computer)

### 1. Put the app online
The app needs a web address (https) to install and connect to Drive. If you'll use business texting (SETUP-TEXTING.md), deploy from GitHub instead of drag-and-drop, so the texting server gets built. Otherwise, the easiest way:
1. Go to **app.netlify.com/drop** and sign up (it's free).
2. Drag the whole `cleanshell-crm` folder onto the page.
3. Netlify gives you a web address, e.g. `https://cleanshell-jobs.netlify.app`. Rename it under **Site settings** if you want.

### 2. Create a Google sign-in key for Drive
1. Go to **console.cloud.google.com**, signed in as office@cleanshelldetailing.com, and create a project called "Clean Shell Jobs".
2. **APIs & Services → Library**: search "Google Drive API" and click **Enable**.
3. **Google Auth Platform → Branding (OAuth consent screen)**: set the app name to Clean Shell Jobs, enter your support email, and choose **External** as the audience. Under **Audience → Test users**, add office@cleanshelldetailing.com.
4. **Clients → Create client** (or Credentials → Create OAuth client ID): choose **Web application** as the type.
   - **Authorized JavaScript origins:** your Netlify address, e.g. `https://cleanshell-jobs.netlify.app`
   - **Authorized redirect URIs:** the same address with a slash at the end: `https://cleanshell-jobs.netlify.app/`
5. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`.

### 3. Connect and install on your phone
1. Open your Netlify address in **Safari** on your iPhone or iPad.
2. Tap **⚙︎ Settings**, paste the Client ID, then tap **Save & connect** and approve Drive access.
3. Tap Share → **Add to Home Screen**. Open the app from the home screen icon from now on.
4. Open Settings in the installed app and connect once more. The installed app keeps its own sign-in, separate from Safari.

## Good to know
- The app can only see the folders it creates in Drive. It has no access to the rest of your Drive.
- Google sign-ins expire after about an hour. When the cloud icon turns yellow, tap it to reconnect, and anything waiting will upload. Nothing is lost while you're signed out.
- Deleting a photo or job in the app doesn't delete the copy in Drive.
- To update the app later, drag the new folder onto your Netlify site again.
