# Eco One website

The website for Eco One: mobile car and boat care, and quiet battery power, in Ikoyi, Victoria Island and Lekki Phase 1 and 2.
Black and light-grey bands, sharp green, translucent grey nav tabs, dot-matrix icons and silver monochrome photos. Plain HTML, Tailwind CSS v4 and a little JavaScript.

`main` is the live site and deploys by itself. New work goes on `staging` first.

## Pages

| Page | What it does |
|---|---|
| `index.html` | Home |
| `care.html` | Car and boat care, with prices |
| `book.html` | Book and pay for a car, or ask for a boat quote |
| `power.html` | Event and backup power, by quote |
| `business.html` | Fleets and estates, by quote |
| `sense`, `assist`, `supply`, `connect`, `membership` | Coming soon, with a form to register interest |
| `about`, `terms`, `privacy`, `cancellations` | About and legal |
| `receipt.html` | Receipt after payment |

## Change a page

The pages in the main folder are generated, except `receipt.html`. Edit these instead:

- `src/pages/`: the text and sections of each page
- `src/partials/`: shared parts such as the menu (`head.html`), the footer (`foot.html`) and the forms
- `src/services.json`: the seven services. Change `open` to `true` when one opens, then replace its page.
- `src/input.css`: colours, fonts and component styles
- `assets/js/config.js`: WhatsApp number, prices and the bookings link

Then build and check:

```bash
npm install        # once
npm run build      # pages, then CSS
npm test           # prices, bookings, payments, quotes and blocked days
```

Without Node, Deno does the same:

```bash
deno run -A --no-lock tools/build.mjs
deno run -A --no-lock npm:@tailwindcss/cli@4.3.5 -i src/input.css -o assets/css/styles.css --minify
deno run -A --no-lock tools/test-booking.mjs
```

When a script or the CSS changes, raise `VERSION` in `tools/build.mjs`, and the `?v=` numbers in `receipt.html` and `design-system/index.html`, so browsers load the new files.

## Test mode

Only `ecoonenergy.com` talks to the live bookings sheet. Everywhere else, including staging, the forms check the answers and open WhatsApp with them filled in, for the customer to send. Nothing is saved and no payment opens. To try real saving and test payments, make a second sheet with a Paystack test key (`booking/SETUP.md`) and put its link in `TEST_URL` in `assets/js/config.js`.

## Share a preview

```bash
deno run -A --no-lock tools/preview.mjs ../ecoonenergy-test
```

This copies the site, without the source files or the sheet script, into the folder of the `ecoonenergy-test` repo. Commit and push there to update the public preview at https://qbm3.github.io/ecoonenergy-test/. Forms on it finish in WhatsApp, and search engines are asked to skip it.

## Change a price

The prices in the code are what customers pay during the launch offer. The full price is worked out from them (divided by 0.85, rounded up to the next ₦100). The page and the sheet both switch to it by themselves on 1 February 2027.

Prices are in two places, and `npm test` fails if they differ: `PRICES` in `assets/js/config.js` (what the page shows) and `PRICES` in `booking/Code.gs` (what customers are charged). After changing `Code.gs`, publish a new version of the script.

## Before this goes live

1. Set the notice period and refund amount in `src/pages/cancellations.html`, and have the three legal pages approved.
2. The six reviews on the home page (names, photos and quotes) and the before and after wheel photo are placeholders. Swap them for real ones before launch, and check that the heading "Trusted by many" still fits.
3. Update the live Apps Script first (steps in `booking/SETUP.md`). The new script also works with the old landing page. The new pages don't work with the old script.
4. Merge `staging` into `main`.
5. Make one real booking and one quote request, and check both rows.
6. Later, empty `OLD_PRICES` in `booking/Code.gs`.

## Hero video

`assets/video/hero.mp4` loops muted behind the hero, under a 50% black overlay. It is cropped from the source clip to remove the watermark at the bottom. `assets/img/hero-poster.webp` shows while it loads. Phones load the lighter `assets/video/hero-sm.mp4`.

## Bubble pit under the footer

`assets/js/bubbles.js` runs the bubble drop at the very bottom of the page: bubbles fall into a lit pit under the footer, bounce and settle, then the footer drops and pops them. Tune it with the constants at the top of that file (gravity, bounce, rest time). The pit height is `--pit-h` in `src/input.css`. It is off for visitors who turn on reduced motion.

## Pixel dissolve buttons

`assets/js/pixels.js` gives a button a pixel-by-pixel colour fill on hover. Add `data-pix="#fill colour"` (and optionally `data-pix-ink="#text colour"`) to any button or link to use it. Pixel size and speed are set at the top of the file.

## Images

Photos are served as WebP in several widths (`name-640/960/1400/1600.webp`) through `srcset`, so each screen downloads only the size it needs. The original .jpg files are kept as masters. To add a photo, export it the same way (WebP, quality about 80) and copy an existing `<img>` tag.

## Booking, payment and receipt

Car bookings, quote requests and interest are saved to a Google Sheet through a small Apps Script (`booking/Code.gs`). Car payments go through Paystack, and `receipt.html` shows a receipt the customer can download, share, or send to Eco One on WhatsApp. Setup steps are in `booking/SETUP.md`.

## Design system

`design-system/index.html` shows the site's colours, type and components with their code, and `design-system/README.md` has the rules for building new pages. New work goes on the `staging` branch first; `main` is the live site.
