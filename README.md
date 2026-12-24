# Eco One website · v1 (dotted tech, metallic)

Landing page for Eco One, premium mobile car and boat detailing in Ikoyi, Victoria Island and Lekki Phase 1 and 2.
Built from the "Hi-fi v3 · Dotted tech, metallic" design: black and light-grey bands, sharp green, translucent grey nav tabs, dot-matrix icons and silver monochrome photos. Responsive for desktop, tablet and mobile, styled with Tailwind CSS v4.

## Open it

Double-click `index.html`. The compiled CSS (`assets/css/styles.css`) is committed, so no build is needed just to view the page.

## Change the styles

Styles live in `src/input.css` (brand colours, fonts and the shared button, field and panel styles). Layout uses Tailwind classes in `index.html`.

```bash
npm install        # once
npm run dev        # rebuilds assets/css/styles.css on every save
npm run build      # minified build before you commit
```

Run `npm run build` before committing so `assets/css/styles.css` matches your changes.

## Settings to fill in before launch

At the top of `assets/js/main.js`:

- `WHATSAPP_NUMBER`: digits only (set to `2348165309432`). Every WhatsApp and phone link and the number shown in the nav and footer update from this.
- `PAYSTACK_PUBLIC_KEY`: your Paystack public key. Until it is set, the "Pay" button sends the booking details to WhatsApp instead.
- `PRICES` and `DISCOUNT`: draft prices from the planning notes. Confirm before launch.

## Still placeholders

Anything in `[square brackets]` on the page: phone number, email, Instagram handle, boat sizes, reviews and customer photos. Photos are monochrome Unsplash stand-ins.

Roda Sans (headings) is a paid font, so Archivo stands in. Add the licensed `.woff2` files to `assets/fonts/` and uncomment the `@font-face` block at the top of `src/input.css`.

## Files

```
index.html             the page
src/input.css          Tailwind source
assets/css/styles.css  compiled CSS (generated, committed)
assets/js/main.js      price card, booking form, service list, slider, reviews, menu
assets/img/            photos, logo, favicon
assets/icons/          your dot phone and WhatsApp icons (the other dot icons are inline in index.html)
```

## Hero video

`assets/video/hero.mp4` loops muted behind the hero, under a 40% black overlay. It is cropped from the source clip to remove the watermark at the bottom. `assets/img/hero-poster.jpg` shows while it loads. Phones load the lighter `assets/video/hero-sm.mp4`.

## Bubble pit under the footer

`assets/js/bubbles.js` runs the bubble drop at the very bottom of the page: bubbles fall into a lit pit under the footer, bounce and settle, then the footer drops and pops them. Tune it with the constants at the top of that file (gravity, bounce, rest time). The pit height is `--pit-h` in `src/input.css`. It is off for visitors who turn on reduced motion.

## Pixel dissolve buttons

`assets/js/pixels.js` gives a button a pixel-by-pixel colour fill on hover. Add `data-pix="#fill colour"` (and optionally `data-pix-ink="#text colour"`) to any button or link to use it. Pixel size and speed are set at the top of the file.

## Images

Photos are served as WebP in several widths (`name-640/960/1400/1600.webp`) through `srcset`, so each screen downloads only the size it needs. The original .jpg files are kept as masters. To add a photo, export it the same way (WebP, quality about 80) and copy an existing `<img>` tag.

## Booking, payment and receipt

Bookings are saved to a Google Sheet through a small Apps Script (`booking/Code.gs`). Payments go through Paystack, and `receipt.html` shows a receipt the customer can download, share, or send to Eco One on WhatsApp. Setup steps are in `booking/SETUP.md`. Site settings (WhatsApp number, bookings link, fallback prices) are in `assets/js/config.js`.


## Design system

`design-system/index.html` shows the site's colours, type and components with their code, and `design-system/README.md` has the rules for building new pages. New work goes on the `staging` branch first; `main` is the live site.
