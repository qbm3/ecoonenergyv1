/* Eco One: what every page shares. Settings (WhatsApp number, bookings link, prices) are in config.js.
   The booking form is in booking.js; the quote and interest forms are in forms.js.
   Each part below checks that the page has what it needs, so this file is safe on any page. */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const naira = n => '\u20A6' + Math.round(n).toLocaleString('en-NG');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- WhatsApp and phone links ---------- */
function waLink(text) {
  const base = CONFIG.WHATSAPP_NUMBER ? `https://wa.me/${CONFIG.WHATSAPP_NUMBER}` : 'https://wa.me/';
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
function prettyNumber(n) {
  // 2348031234567 -> +234 803 123 4567
  const m = n.match(/^234(\d{3})(\d{3})(\d{4})$/);
  return m ? `+234 ${m[1]} ${m[2]} ${m[3]}` : '+' + n;
}
$$('[data-wa]').forEach(a => {
  a.href = waLink(a.dataset.waText || '');
  a.target = '_blank';
  a.rel = 'noopener';
});
if (CONFIG.WHATSAPP_NUMBER) {
  $$('[data-wa-label]').forEach(el => { el.textContent = prettyNumber(CONFIG.WHATSAPP_NUMBER); });
  $$('[data-tel]').forEach(a => { a.href = 'tel:+' + CONFIG.WHATSAPP_NUMBER; });
}

/* ---------- Menu (the Services tab on laptops, the grid button on phones) ---------- */
const menuBtns = $$('[data-menu-toggle]');
const menu = $('#site-menu');
function setMenu(open) {
  menu.classList.toggle('open', open);
  menuBtns.forEach(b => b.setAttribute('aria-expanded', String(open)));
  $('[data-menu-open]').classList.toggle('hidden', open);
  $('[data-menu-close]').classList.toggle('hidden', !open);
}
menuBtns.forEach(b => b.addEventListener('click', () => setMenu(!menu.classList.contains('open'))));
$$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !menu.classList.contains('open')) return;
  setMenu(false);
  const btn = menuBtns.find(b => b.offsetParent);
  if (btn) btn.focus();
});
document.addEventListener('click', e => {
  if (menu.classList.contains('open') && !menu.contains(e.target) && !menuBtns.some(b => b.contains(e.target))) setMenu(false);
});

/* ---------- The bookings sheet ---------- */
// Plain-text body avoids a CORS preflight, which Apps Script can't answer.
async function bookingsApi(params, body) {
  const url = CONFIG.BOOKINGS_URL + (params ? '?' + new URLSearchParams(params) : '');
  const res = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) } : {});
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// Prices come from the sheet, so the team can change them without touching the site.
// data-price="car|Basic|SUV" or "boat|Deep clean|21 to 30 ft"; data-from="car|Basic" is the lowest one.
const priceRow = (kind, item) => (kind === 'boat'
  ? CONFIG.BOAT_PRICES[item]
  : Object.fromEntries(Object.entries(CONFIG.PRICES).filter(p => p[1]).map(([type, p]) => [type, p[item]])));
function showPrices() {
  const offer = CONFIG.onOffer();
  $$('[data-price]').forEach(el => {
    const [kind, item, size] = el.dataset.price.split('|');
    if (CONFIG.SOON.includes(item)) { el.textContent = 'Coming soon'; return; }
    const n = priceRow(kind, item)[size];
    $('[data-now]', el).textContent = naira(CONFIG.price(n));
    $('[data-was]', el).textContent = naira(CONFIG.full(n));
    $('s', el).hidden = !offer;
  });
  $$('[data-from]').forEach(el => {
    const [kind, item] = el.dataset.from.split('|');
    el.textContent = CONFIG.SOON.includes(item) ? 'Coming soon' : 'From ' + naira(CONFIG.price(Math.min(...Object.values(priceRow(kind, item)))));
  });
  $$('[data-item]').forEach(el => { el.hidden = CONFIG.SOON.includes(el.dataset.item); }); // buttons that book it
  $$('[data-offer]').forEach(el => { el.hidden = !offer; }); // the launch offer lines go when the offer ends
}
showPrices();
if (CONFIG.BOOKINGS_URL) {
  bookingsApi({ action: 'prices' }).then(d => {
    if (d.priceTable) CONFIG.PRICES = d.priceTable; // older versions of the script don't send these
    if (d.boatTable) CONFIG.BOAT_PRICES = d.boatTable;
    if (typeof d.offer === 'boolean') CONFIG.OFFER = d.offer;
    if (d.blocked) CONFIG.BLOCKED = d.blocked;
    showPrices();
    document.dispatchEvent(new Event('eco:prices'));
  }).catch(() => {});
}

/* ---------- 5 or more: fleet dialog ---------- */
const fleet = $('[data-fleet]');
if (fleet) {
  $('[data-fleet-close]').addEventListener('click', () => fleet.close());
  fleet.addEventListener('click', e => { if (e.target === fleet) fleet.close(); });
}

/* ---------- Hero video ---------- */
// Muted, inline and looping, so phones allow it to autoplay. Phones get a lighter file.
// If a phone still blocks autoplay (Low Power Mode, data saver), it starts on the first tap or scroll.
const heroVideo = $('[data-hero-video]');
if (heroVideo) {
  heroVideo.muted = true;
  heroVideo.defaultMuted = true;
  heroVideo.setAttribute('muted', '');
  heroVideo.src = window.matchMedia('(max-width: 767px)').matches ? heroVideo.dataset.srcSm : heroVideo.dataset.srcLg;
  const tryPlay = () => heroVideo.play().catch(() => {});
  tryPlay();
  heroVideo.addEventListener('canplay', tryPlay, { once: true });
  const kick = () => { tryPlay(); ['touchstart', 'scroll', 'click'].forEach(e => window.removeEventListener(e, kick)); };
  ['touchstart', 'scroll', 'click'].forEach(e => window.addEventListener(e, kick, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tryPlay(); });
}

/* ---------- Tabs, and the service list with a photo ---------- */
const tabs = $$('[data-tab]');
const groups = $$('[data-group]');
let timer = null;

function openRow(group, index) {
  $$('.row-b', group).forEach((btn, i) => {
    const row = btn.closest('.row');
    const open = i === index;
    row.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    const bar = $('.bar', row);
    bar.classList.remove('run');
    if (open) { void bar.offsetWidth; bar.classList.add('run'); }
  });
  // Each service has a photo and a green price tag in the media box.
  $$('.media img', group).forEach((el, i) => el.classList.toggle('on', i === index));
  $$('.media .tag', group).forEach((el, i) => el.classList.toggle('on', i === index));
  group.dataset.open = index;
}
const activeGroup = () => groups.find(g => !g.hidden);
function stopAuto() { clearInterval(timer); timer = null; }
function startAuto() {
  stopAuto();
  if (reduceMotion.matches || !groups.length) return;
  timer = setInterval(() => {
    const g = activeGroup();
    openRow(g, (Number(g.dataset.open || 0) + 1) % $$('.row-b', g).length);
  }, 7000);
}

groups.forEach(group => {
  openRow(group, 0);
  $$('.row-b', group).forEach((btn, i) => btn.addEventListener('click', () => { openRow(group, i); startAuto(); }));
  // Pause the rotation while someone is reading or using the list.
  group.addEventListener('mouseenter', stopAuto);
  group.addEventListener('mouseleave', startAuto);
  group.addEventListener('focusin', stopAuto);
});

function selectTab(tab) {
  tabs.forEach(t => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
  if (groups.length) { openRow(activeGroup(), 0); startAuto(); }
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    next.focus(); selectTab(next);
  });
});
// A link such as book.html?for=boat or power.html?for=backup opens that tab.
const wanted = tabs.find(t => t.dataset.tab && t.dataset.tab === new URLSearchParams(location.search).get('for'));
if (wanted) selectTab(wanted);

// Only rotate while the section is on screen.
if (groups.length) {
  new IntersectionObserver(([entry]) => (entry.isIntersecting ? startAuto() : stopAuto()), { threshold: 0.25 }).observe(groups[0].closest('section'));
  reduceMotion.addEventListener('change', () => (reduceMotion.matches ? stopAuto() : startAuto()));
}

/* ---------- Before / after slider ---------- */
const compare = $('[data-compare]');
if (compare) {
  const range = $('[data-compare-range]');
  const before = $('[data-compare-before]');
  const sizeBefore = () => { before.style.width = compare.offsetWidth + 'px'; };
  sizeBefore();
  window.addEventListener('resize', sizeBefore);
  range.addEventListener('input', () => compare.style.setProperty('--pos', range.value + '%'));
}

/* ---------- Reviews: slide in one at a time ----------
   The next button fills with green over 6 s. When it is full, the next review slides in.
   Hovering or focusing the reviews pauses the fill; swiping left or right on touch screens changes review. */
const revWrap = $('[data-reviews]');
if (revWrap) {
  const REV_MS = 6000;
  const revs = $$('.rev', revWrap);
  const pips = $('[data-pips]', revWrap);
  const revNext = $('[data-rev-next]');
  const revPrev = $('[data-rev-prev]');
  let rev = 0;
  revs.forEach(() => { const p = document.createElement('span'); p.className = 'pip'; pips.appendChild(p); });
  revNext.classList.add('sq-prog');
  revNext.style.setProperty('--rev-ms', REV_MS + 'ms');

  const showRev = (i, dir = 1) => {
    rev = (i + revs.length) % revs.length;
    revs.forEach((r, j) => {
      r.classList.toggle('back', dir < 0);
      r.classList.toggle('on', j === rev);
    });
    $$('.pip', pips).forEach((p, j) => p.classList.toggle('on', j === rev));
  };
  const revStop = () => { revNext.classList.remove('run', 'paused'); };
  const revStart = () => {
    revStop();
    if (reduceMotion.matches) return;
    void revNext.offsetWidth; // restart the fill from empty
    revNext.classList.add('run');
  };
  const revPause = on => { if (revNext.classList.contains('run')) revNext.classList.toggle('paused', on); };
  revNext.addEventListener('animationend', e => {
    if (e.animationName !== 'revink') return;
    showRev(rev + 1, 1);
    revStart();
  });
  revPrev.addEventListener('click', () => { showRev(rev - 1, -1); revStart(); });
  revNext.addEventListener('click', () => { showRev(rev + 1, 1); revStart(); });

  const reviewsSection = revWrap.closest('section');
  reviewsSection.addEventListener('mouseenter', () => revPause(true));
  reviewsSection.addEventListener('mouseleave', () => revPause(false));
  reviewsSection.addEventListener('focusin', () => revPause(true));
  reviewsSection.addEventListener('focusout', e => { if (!reviewsSection.contains(e.relatedTarget)) revPause(false); });

  // Swipe on touch screens
  let touchX = null;
  revWrap.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
  revWrap.addEventListener('touchend', e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) < 40) return;
    showRev(rev + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    revStart();
  });

  // Only run while the section is on screen
  new IntersectionObserver(([entry]) => (entry.isIntersecting ? revStart() : revStop()), { threshold: 0.3 }).observe(reviewsSection);
  reduceMotion.addEventListener('change', () => (reduceMotion.matches ? revStop() : revStart()));
  showRev(0);
}

/* ---------- Groups that arrive as you scroll to them, once ---------- */
const revealIO = new IntersectionObserver(entries => entries.forEach(en => {
  if (!en.isIntersecting) return;
  en.target.classList.add('in');
  revealIO.unobserve(en.target);
}), { rootMargin: '0px 0px -10% 0px' });
$$('[data-reveal]').forEach(el => {
  if (el.getBoundingClientRect().top < window.innerHeight) return; // already on screen: leave it alone
  [...el.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 5)));
  el.classList.add('reveal');
  revealIO.observe(el);
});

/* ---------- Sticky mobile button: hide over forms and the footer ---------- */
const sticky = $('[data-sticky-cta]');
const covered = new Set();
const stickyIO = new IntersectionObserver(entries => {
  entries.forEach(en => (en.isIntersecting ? covered.add(en.target) : covered.delete(en.target)));
  sticky.style.transform = covered.size ? 'translateY(110%)' : '';
});
[...$$('form:not([data-quick-price])'), $('footer')].forEach(el => stickyIO.observe(el));
