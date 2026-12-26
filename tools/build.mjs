/* Builds the pages at the root of this folder from src/pages and src/partials.
   Run "npm run build" (or: deno run -A tools/build.mjs). Edit src/, never the built pages.

   What a page can use:
     {{> name key="value"}}                  a file from src/partials, with {{key}} filled in
     {{icon:arrow text-[14px]}}              a dot icon
     {{photo:name|alt|sizes|classes}}        a photo with its WebP sizes
     {{input:name|Label|type|placeholder|error}}   a form field (an error text makes it required)
     {{select:name|Label|One;Two}}  {{choose:name|Label|One;Two}}  {{tick:name|Label|One;Two}}
     {{carprices}}  {{boatprices}}  {{from:car|Basic}}   prices, read from assets/js/config.js
     {{cards}}  {{footlinks}}      lists made from src/services.json */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const services = JSON.parse(read('src/services.json'));
const CONFIG = new Function('location', read('assets/js/config.js') + '\nreturn CONFIG;')({ hostname: '' });
const VERSION = '22'; // raise this when styles.css or a script changes

const VIEW = { car: '0 0 52 32', boat: '0 0 52 36', canopy: '0 0 52 36', building: '0 0 52 36', mail: '0 0 24 24', chev: '0 0 20 12', check: '0 0 20 16', drag: '0 0 28 12', wa: '0 0 24 24', ig: '0 0 24 24', phone: '0 0 24 24' };
const icon = (name, cls = 'text-[14px]') => `<svg class="ico ${cls}" viewBox="${VIEW[name] || '0 0 20 20'}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const arrow = `<span class="text-green flex">${icon('arrow')}</span>`;
const naira = n => '₦' + n.toLocaleString('en-US');

// The largest file of some photos is narrower than its name says.
const REAL = { 'approach-tyre-1400': 1350, 'boat-deck-1400': 1350, 'before-after-wheel-1400': 1350, 'approach-interior-1400': 1200, 'car-exterior-1400': 1200 };
function photo(name, alt = '', sizes = '100vw', cls = 'size-full object-cover', load = 'lazy') {
  const set = [640, 960, 1400, 1600].filter(w => fs.existsSync(path.join(root, `assets/img/${name}-${w}.webp`)))
    .map(w => `assets/img/${name}-${w}.webp ${REAL[`${name}-${w}`] || w}w`).join(', ');
  if (!set) throw new Error('No photo called ' + name);
  return `<img class="${cls}" src="assets/img/${name}-960.webp" srcset="${set}" sizes="${sizes}" decoding="async" alt="${alt}"${load === 'lazy' ? ' loading="lazy"' : ' fetchpriority="high"'}>`;
}

const AUTO = { name: 'name', email: 'email', whatsapp: 'tel', address: 'street-address', company: 'organization' };
const used = {}; // two forms on one page need different ids
const newId = name => { used[name] = (used[name] || 0) + 1; return 'f-' + name + (used[name] > 1 ? '-' + used[name] : ''); };
function input(name, label, type = 'text', hint = '', err = '') {
  const id = newId(name);
  const tag = type === 'area'
    ? `<textarea id="${id}" name="${name}" class="inp inp-area" rows="4" placeholder="${hint}"${err ? ' required' : ''}></textarea>`
    : `<input id="${id}" name="${name}" class="inp" type="${type}"${hint ? ` placeholder="${hint}"` : ''}${AUTO[name] ? ` autocomplete="${AUTO[name]}"` : ''}${type === 'number' ? ' min="0" inputmode="numeric"' : ''}${err ? ' required' : ''}>`;
  return `<div><label class="lab" for="${id}">${label}</label>${tag}${err ? `<p class="err">${err}</p>` : ''}</div>`;
}
const select = (name, label, opts) => { const id = newId(name); return `<div><label class="lab" for="${id}">${label}</label><select id="${id}" name="${name}" class="inp">${opts.split(';').map(o => `<option>${o}</option>`).join('')}</select></div>`; };
const choice = type => (name, label, opts) => `<fieldset data-label="${label}"><legend class="lab">${label}</legend><div class="pick">${opts.split(';').map((o, i) => `<label class="dseg"><input type="${type}" name="${name}" value="${o}"${type === 'radio' && !i ? ' checked' : ''}>${o}</label>`).join('')}</div></fieldset>`;

const equipment = list => `<div class="flex flex-col gap-1.5">${list.split(';').map(o => `<div class="eq"><label class="eq-name"><input type="checkbox" data-eq="${o}"><span>${o}</span></label><div class="eq-more"><label><span class="lab">How many</span><input class="inp" type="number" min="1" max="99" value="1" data-eq-qty></label><label><span class="lab">Watts each, if you know</span><input class="inp" type="number" min="1" placeholder="Optional" data-eq-watts></label></div></div>`).join('')}</div>`;

// Launch price with the full price crossed out. main.js redraws these, so they change when the offer ends.
const money = (key, n) => `<span class="price" data-price="${key}"><s><span class="sr-only">Full price </span><span data-was>${naira(CONFIG.full(n))}</span></s> <span class="sr-only">Now </span><span data-now>${naira(n)}</span></span>`;
const table = (first, heads, rows) => `<table class="ptable" role="table"><thead><tr role="row"><th role="columnheader" scope="col">${first}</th>${heads.map(t => `<th role="columnheader" scope="col">${t}</th>`).join('')}</tr></thead><tbody>
          ${rows.map(([name, cells]) => `<tr role="row"><th role="rowheader" scope="row">${name}</th>${cells.map(c => `<td role="cell">${c}</td>`).join('')}</tr>`).join('\n          ')}
        </tbody></table>`;
const priced = Object.entries(CONFIG.PRICES).filter(p => p[1]);
const carprices = () => table('Package', priced.map(p => p[0]), CONFIG.PACKAGES.map(k => [k, priced.map(([type, p]) => money(`car|${k}|${type}`, p[k]))]));
const boatprices = () => table('Service', CONFIG.LENGTHS, Object.entries(CONFIG.BOAT_PRICES).map(([name, p]) => [name, CONFIG.LENGTHS.map(l => money(`boat|${name}|${l}`, p[l]))]));
// Savings as cards, one per step: how much comes off, and what it takes to get it.
const savings = (cols, unit, rows) => `<ul class="grid ${cols} gap-3">${rows.map(([step, off]) => `<li class="save"><span class="text-[17px] leading-[1.4]">${step}</span><span><span class="save-n">${off}</span><span class="block text-[15px] text-[#555] mt-3">${unit}</span></span></li>`).join('')}</ul>`;
const fleetcards = () => savings('md:grid-cols-3', 'off each car', Object.entries(CONFIG.FLEET_OFF).map(([k, n]) => [k.replace('vehicles', 'cars'), naira(n)]));
const repeatcards = () => savings('grid-cols-2 lg:grid-cols-4', 'off each visit', Object.entries(CONFIG.REPEAT_OFF).map(([k, n]) => [k, n + '%']));
const repeatrates = () => table('Commitment', ['Off each visit'], Object.entries(CONFIG.REPEAT_OFF).map(([k, n]) => [k, [n + '%']]));
const from = (kind, item) => `<span data-from="${kind}|${item}">From ${naira(Math.min(...(kind === 'boat' ? Object.values(CONFIG.BOAT_PRICES[item]) : priced.map(p => p[1][item]))))}</span>`;
const soon = (cls = 'text-grey') => `<span class="lbl live !text-[11px] ${cls}">Coming soon</span>`;

const here = ' aria-current="page"';
const menu = page => services.map(s => `<a class="svc" href="${s.slug}.html"${s.slug === page ? here : ''}><span class="text-green flex">${icon(s.icon, 'text-lg')}</span><span class="svc-name">${s.name}</span>${s.open ? '' : soon('text-silver')}</a>`).join('\n        ');
const cards = () => services.filter(s => !s.open).map(s => `<li class="w-[78%] sm:w-auto flex-none"><a href="${s.slug}.html" class="card-link bg-d2 rounded-[18px] p-6 min-h-[220px] lg:min-h-[260px] flex flex-col justify-between gap-8 text-white h-full">
          <span class="flex justify-between items-start"><span class="text-green flex">${icon(s.icon, 'text-2xl')}</span>${soon()}</span>
          <span class="block"><span class="hd !font-normal text-[23px] leading-[1.15] tracking-[-.015em] flex justify-between items-center gap-3">${s.name} ${icon('arrow')}</span><span class="block text-sm leading-normal text-grey mt-2.5">${s.line}</span></span>
        </a></li>`).join('\n        ');
const footlinks = () => services.filter(s => !s.open).map(s => `<a href="${s.slug}.html" class="hover:underline">${s.name}</a>`).join(' · ');

const MACROS = { icon, photo, input, select, choose: choice('radio'), tick: choice('checkbox'), equipment, carprices, boatprices, fleetcards, repeatcards, repeatrates, from, soon, cards, footlinks, go: () => arrow, v: () => VERSION };

function render(text, vars = {}) {
  const fill = t => t.replace(/\{\{([\w-]+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
  text = fill(text);
  text = text.replace(/\{\{> ([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*\}\}/g, (_, name, args) => {
    const own = Object.fromEntries([...args.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
    return render(read(`src/partials/${name}.html`).trimEnd(), { ...vars, ...own });
  });
  text = fill(text);
  return text.replace(/\{\{(\w+)(?::([^{}]*))?\}\}/g, (m, k, args) => {
    if (!MACROS[k]) throw new Error('Unknown: ' + m);
    if (args === undefined) return MACROS[k]();
    const sep = args.includes('|') ? '|' : k === 'icon' ? / (.*)/s : '|';
    return MACROS[k](...args.split(sep).filter((x, i) => k !== 'icon' || x || !i));
  });
}

for (const file of fs.readdirSync(path.join(root, 'src/pages'))) {
  for (const k in used) delete used[k];
  const src = read('src/pages/' + file);
  const m = src.match(/^<!--\n([\s\S]*?)\n-->\n/);
  const vars = Object.fromEntries(m[1].split('\n').map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
  vars.url = 'https://ecoonenergy.com/' + (file === 'index.html' ? '' : file.replace('.html', ''));
  vars.scripts = (vars.scripts || '').split(' ').filter(Boolean).map(s => `<script src="assets/js/${s}.js?v=${VERSION}" defer></script>`).join('\n');
  vars.extra = vars.extra || '';
  // The menu shows which page is open. On a service page, the Services tab takes that service's name.
  const page = file.replace('.html', ''), service = services.find(s => s.slug === page);
  for (const p of ['book', 'business', 'about']) vars['at-' + p] = p === page ? here : '';
  vars['services-tab'] = service ? `<span><span class="sr-only">Services: </span>${service.name}</span>` : 'Services';
  vars['services-on'] = service ? ' on' : '';
  vars['menu-list'] = menu(page);
  const body = src.slice(m[0].length);
  const out = `<!doctype html>\n<html lang="en">\n<!-- Built from src/pages/${file}. Edit that file, then run "npm run build". -->\n` + render(`{{> head}}\n${body}\n{{> foot}}\n`, vars);
  fs.writeFileSync(path.join(root, file), out);
}
console.log('Pages built');
