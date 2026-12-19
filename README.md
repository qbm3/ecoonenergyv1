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

`assets/video/hero.mp4` loops muted behind the hero, under a 25% black overlay. It is cropped from the source clip to remove the watermark at the bottom. `assets/img/hero-poster.jpg` shows while it loads, and stays still for visitors who turn on reduced motion.
