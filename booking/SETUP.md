# Bookings sheet and Paystack: setup

Once this is set up, every booking and quote request made on the website lands in a Google Sheet. Payments go through Paystack, and the customer gets a receipt page that they can download or share.

```
Website form ──> Google Sheet (via Apps Script) ──> Paystack checkout
                         ^                                 │
                         └────── checks the payment <──────┘
                                         │
                                 receipt.html?ref=EC-SUVIKY499&k=…
```

Setup takes about 15 minutes. You only do it once.

## 1. Create the sheet

1. Sign in to the Google account that will own the bookings.
2. Create a new Google Sheet called **Eco One bookings**.
3. Share it with your team members. Give **Editor** access to anyone who updates statuses.

## 2. Add the script

1. In the sheet, open **Extensions → Apps Script**. Always open the script this way, from inside the sheet. A script made at script.google.com isn't attached to any sheet.
2. Delete everything in `Code.gs`. Paste in the whole of `booking/Code.gs` from this repo, then click **Save** (the disk icon).
3. Click the **gear icon (Project Settings)**:
   - Set **Time zone** to **(GMT+01:00) Lagos**.
   - Under **Script properties**, click **Add script property**. Enter:
     - Property: `PAYSTACK_SECRET_KEY`
     - Value: your Paystack **test** secret key (`sk_test_…`).
   - To find that key in Paystack, go to **Developers → API configuration** and scroll down past "Restricted API keys" and "IP whitelisting" to the API keys section. Copy the **Test Secret Key** (it starts with `sk_test_`). You don't need the public key or a restricted key.
   - Save. The secret key only ever lives here. Never put it in the website code and never send it in chat.

## 3. Run setup once

1. In the editor's top bar, make sure the function box next to **Run** says **setup**. Don't leave it on `doGet` or anything else. Running another function also says "Execution completed", but it builds nothing.
2. Click **Run**. The first time, Google asks for permission:
   - Click **Review permissions** and choose your account.
   - If you see "Google hasn't verified this app", click **Advanced**, then **Go to … (unsafe)**. This is your own script, so it's safe.
   - Click **Allow**.
3. Switch back to the sheet tab. The **Bookings** tab has these 15 columns:

| # | Column | Filled by |
|---|---|---|
| 1 | Full name | Website |
| 2 | Automobile or marine | Website |
| 3 | Vehicle type | Website |
| 4 | Package | Website. Add-ons follow it, e.g. "Standard + Wax or sealant (to quote)" |
| 5 | Quantity | Website |
| 6 | Area | Website |
| 7 | Address | Website |
| 8 | Date & time | Website |
| 9 | WhatsApp number | Website |
| 10 | Email | Website |
| 11 | Coupon | Website (if used) |
| 12 | Booking code | Script, e.g. **EC-SUVIKY499** (a repeat gets -2) |
| 13 | Amount paid | Script, once Paystack confirms |
| 14 | Payment status | Script: Awaiting payment → Paid (or Failed) |
| 15 | Fulfilment status | Team: Pending, Scheduled, In progress, Done, Cancelled |

A few hidden helper columns sit to the right of column 15 (price, discount, Paystack reference and so on). The script needs them, so leave them alone.

Setup also makes three more tabs:

| Tab | What it holds | What the team does |
|---|---|---|
| **Quotes** | Boats, power, fleets, buses and trucks | Reply on WhatsApp, fill in **Quoted price** and move **Status** along: New, Quoted, Accepted, Paid, Done or Declined. **Flag** says what to check first, such as a power load that is too high. |
| **Interest** | People who want to know when a service opens | Message them when it does |
| **Blocked days** | Days you can't work | Type a date, and a reason if you like. The website refuses that day at once. |

The script also refuses a time that overlaps a paid booking. An unpaid booking keeps its time for 30 minutes. Changing **Date & time** in the sheet (same format, e.g. `Thu 24 Dec 2026, 10:00 AM`) or setting **Fulfilment status** to Cancelled frees the old time.

After you refresh the sheet, there's also an **Eco One** menu with **Set up the bookings sheet**. It does the same thing as running setup.

**Prices, the launch discount, coupons and times** are at the top of the script, in `PRICES`, `LAUNCH_DISCOUNT`, `COUPONS`, `MINUTES` and `WORKING_HOURS`. After changing them, publish a new version (see "Changing the script" below).

## 4. Publish it as a web app

1. Click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set:
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.
5. Paste it into `assets/js/config.js` as `LIVE_URL`, or as `TEST_URL` if this is a separate sheet for testing. You can also send the URL to Claude to do it.

## 5. Tell Paystack where to send payment updates

In Paystack, go to **Developers → Webhooks**. Paste the same web app URL as the **test** webhook URL and save.

This means a booking still turns **Paid** if the customer closes the page before the receipt loads. As a second safety net, the script also re-checks unpaid bookings every 15 minutes.

## 6. Test it

1. Open the site, fill in the booking form, and click **Pay securely**.
2. Use Paystack's test card:
   - Card: 4084 0840 8408 4081
   - Expiry: any future date
   - CVV: 408
   - PIN: 0000
   - OTP: 123456
3. You should land on the receipt, and the row's **Payment status** should turn **Paid** (green).

## Changing the script

After you edit the code (or paste in a new version), click **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**. The web app link stays the same. Don't create a brand-new deployment, because that gives you a new link.

### Moving to the version with quotes and blocked days

1. Keep a copy of the script that is there now.
2. Paste in the new `Code.gs`, save, and run **setup** once. It adds the three new tabs and leaves your bookings as they are.
3. Publish it as a new version of the same deployment, as above.
4. Do this before the new website goes live. The old landing page keeps working with the new script.

## Going live

1. In Script properties, replace the test secret key with the **live** one (`sk_live_…`).
2. In Paystack, put the same URL in **Live Webhook URL**.
3. Nothing changes on the website.
