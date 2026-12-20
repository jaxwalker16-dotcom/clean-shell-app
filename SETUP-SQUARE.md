# Tap to Pay with Square

This adds a **Tap to Pay with Square** button to each job's payment step. Tap it, and the Square app opens with the job's balance filled in. The customer taps their card or phone on the back of your phone. When the charge ends, you come back to the CRM and the job is marked paid by itself.

Cost: Square's free plan charges 2.6% + 15¢ per tap (about $5.35 on a $200 detail). No monthly fee, no card reader needed.

## One-time setup (about 10 minutes)

1. **Square account.** Sign up free at [squareup.com](https://squareup.com/signup) if you don't have one.
2. **Square app on your phone.** Install **Square Point of Sale** (the plain "Square" app, not "Square for Retail" or "Square for Restaurants"). Sign in, then turn on Tap to Pay on iPhone when the app offers it (or under Settings → Hardware / Checkout → Tap to Pay). Take one test charge in the app so you know it works.
3. **Make a Square "application" for the CRM.** Go to [developer.squareup.com/apps](https://developer.squareup.com/apps), sign in with the same Square account, and press **+** to create an app. Name it "Clean Shell CRM".
4. **Tell Square where to send you back.** In that app, open **Point of Sale API** on the left. Switch to **Production** at the top. Under **Web**, set the **Web callback URL** to your CRM address followed by `/square-done.html`, for example:

   `https://cleanshellcrm.jaxwalker16.workers.dev/square-done.html`

   Use the exact address you open the CRM at. Press **Save**.
5. **Copy the Application ID.** Open **Credentials**, make sure **Production** is selected, and copy the **Application ID** (it starts with `sq0idp-`). This ID is not a secret.
6. **Paste it in the CRM.** In the CRM go to **More → Services, prices & app key**. Under **Getting paid**, paste it into **Square application ID**.

Do steps 2 and 6 on each phone you charge from.

## Taking a payment

1. Open the job and go to **Finish & pay**.
2. Tap **Tap to Pay with Square · $___**. The Square app opens with the amount.
3. The customer taps their card. Square shows its receipt screen.
4. **iPhone:** Square opens a page in Safari that says "Payment received". Switch back to the Clean Shell app; the job shows **Paid via Square** within a second or two.
   **Android:** you're taken straight back to the CRM.

If the customer cancels, nothing is charged and the job stays unpaid. If the CRM can't be reached right then (no signal), the payment is still in Square; the CRM picks it up the next time you open it, for up to two days. You can always use **Mark paid** by hand.

## If something goes wrong

- **"Square didn't accept the application ID"**: check the ID in step 5 is the *Production* one, and the callback URL in step 4 matches your CRM address exactly.
- **Nothing happens when you tap the button**: the Square Point of Sale app isn't installed on that phone.
- **"Sign in to the Square app"**: open Square, sign in, and try again.
- **Moved the CRM to a new address?** Update the Web callback URL in step 4.
