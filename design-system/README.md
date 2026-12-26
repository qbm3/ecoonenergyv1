# Eco One design system

Taken from the live landing page. Open `index.html` in this folder to see every colour, text style and component working, each with its code.

The examples load the site's own `assets/css/styles.css`, so they are the real components, not copies. `ds.css` and `ds.js` only lay out this reference page. Never load them on a customer page.

## Building a new page

1. Start from `receipt.html` for a simple page or `index.html` for a full one. Keep the same `<head>` font links and the same `?v=` number on the stylesheet.
2. Copy the icon `<svg>` block into the page. Icons only work when their `<symbol>` is on the same page.
3. Build sections from the section frame and the blocks in `index.html` here. Reuse a component before making a new one.
4. If you use a Tailwind class that no page has used before, run `npm run build`, or it will have no effect.
5. When `styles.css` or a script changes, raise its `?v=` number on every page.
6. New shared styles go in `src/input.css`. Add an example here in the same commit.

Pages are built from `src/pages` and `src/partials` (see the main README), so start a new page there. `main.js` skips anything a page does not have.

## Rules

Logo files are in `assets/img/logo/`: black on green, green and white on dark, green and black on light. Use them as they are. Do not redraw or recolour them.

**Colour**
- Green `#37FC4D` is for the main action, the price, the footer card and icons on dark.
- Text on green is black or green ink `#0B3D10`, never white (1.4:1).
- Green text and icons go on dark only. On Light they can't be read (1.2:1).
- Grey `#8E8E8E` is for dark backgrounds only. On Light use `#3A3A3A` for paragraphs and `#555` for side notes.
- Backgrounds step from black to `d1`, `d2`, then `d3`: page, section, card, field.
- The wider brand palette also has `#FCBD16`, `#D2FF28`, `#193618`, `#2AA7E1`, `#DCFFDF`, `#020502` and `#EEEEEE`. The landing page uses none of them, so they are not part of this system yet.

**Type**
- Headings: `.hd`, Roda Sans Light. Body: Google Sans, 400 and 500.
- Leave the Roda Sans `@font-face` in `src/input.css` as it is. The wide light face is the approved look.
- Roda Sans is a paid font and its web file is not in the repo. People without it installed see Archivo, so check new headings in both. Archivo is narrower, so lines break differently.
- Section headings are sentence case, one or two lines.

**Layout**
- `.wrap` sets the side padding. There is no centred maximum width.
- Sections use `py-24 md:py-32 lg:py-[140px]` and alternate dark and light.
- Corners: 6 for controls, 14 for card photos and tags, 18 for cards and panels, 20 for the footer card and dialogs, 0 for the before and after slider.
- No drop shadows.
- Breakpoints: 640, 768, 1024.

**Components**
- One green button per group. The second button is translucent grey on dark and soft on green.
- The pixel dissolve hover (`data-pix`) belongs only to the nav Book a detail, footer Reserve a detail, Pay and What we offer buttons.
- The small label (`.lbl`) names a card. The labels above section headings are switched off on the landing page, so leave them off new pages too.
- Every field has a visible label, and its error text says what to do.

**Icons and photos**
- Icons are dots on a 20-unit grid. Draw new ones the same way: radius 1.3, positions 2, 6, 10, 14, 18.
- Photos are black and white with strong contrast. Customer portraits and pictures of the van stay in colour.
- The van pictures (`power-*`) match the van in use now. Change them when the van changes.
- Export photos as WebP at 640, 960, 1400 and 1600 wide and use `srcset`, as on the landing page.

**Motion**
- Short and quiet: .1s press, .2s colour, .5 to .7s for photos.
- Anything that moves by itself pauses on hover and stops when the visitor asks for reduced motion. The hero video is the one exception.

**Words**
- Professional, clear and confident. No slang, luxury hype, generic eco messages or "cheap car wash" language.

## Branches

`main` is the live site and deploys by itself. New work goes on `staging` first and reaches `main` only once it is approved.

Forms on `staging` finish in WhatsApp: they send nothing to the bookings sheet or Paystack.

## Parts added with the full website

| Part | Where | Use |
|---|---|---|
| Subpage hero | `{{> hero}}` | Photo, heading, one line and one or two buttons, set at the top of the page file |
| Panel | `.panel` | The card a list sits in: white on light sections, dark on dark ones |
| List | `{{> list icon title items}}`, `.list`, `.list-lg` | A titled list with green dots. Rules go only between items |
| Fact list | `.facts` | A title and a line of text for each item. Rules go only between items |
| Price cards | `{{carprices}}`, `{{boatprices}}` | Prices from `config.js`, one white card for each package or service |
| Choices | `{{choose:…}}`, `{{tick:…}}` | One answer, or several. End with `|pick-line` to keep every choice on one line |
| Equipment list | `{{equipment:…}}` | Rows that open to ask how many and watts |
| Coming-soon label | `{{soon}}` | Any service that is not open |
| Start card | `{{> start}}` | Dot icon, title, one line and a button that turns green when the card is hovered |
| Savings cards | `{{fleetcards}}`, `{{repeatcards}}` | Fleet rates and repeat care from `config.js`, one white card per step on a light section |
| Interest form | `{{> interest …}}` | The last section of each coming-soon page |

New icons: `drop`, `plus`, `link`, `mail`, `car`, `boat`, `canopy` and `building`, in `src/partials/foot.html`.
