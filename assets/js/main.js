/* Eco One landing page. Settings (WhatsApp number, bookings link, prices) are in config.js. */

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

/* ---------- Mobile menu ---------- */
const menuBtn = $('[data-menu-toggle]');
const menu = $('#mobile-menu');
function setMenu(open) {
  menu.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  $('[data-menu-open]', menuBtn).classList.toggle('hidden', open);
  $('[data-menu-close]', menuBtn).classList.toggle('hidden', !open);
}
menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
$$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
document.addEventListener('click', e => {
  if (menu.classList.contains('open') && !menu.contains(e.target) && !menuBtn.contains(e.target)) setMenu(false);
});

/* ---------- Shared booking state (quick price card + booking form) ---------- */
const state = { kind: 'vehicle', vtype: 'SUV', boat: '', count: 1, pkg: 'Premium In & Out' };
const fleet = $('[data-fleet]');
const forms = [$('[data-quick-price]'), $('[data-booking]')];

function buildCounts(form) {
  const wrap = $('[data-counts]', form);
  ['1', '2', '3', '4', '5+'].forEach(label => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = wrap.dataset.seg || 'seg';
    b.textContent = label;
    b.dataset.count = label;
    b.setAttribute('aria-pressed', 'false');
    if (label === '5+') b.setAttribute('aria-label', '5 or more (fleet)');
    wrap.appendChild(b);
  });
}

function render() {
  forms.forEach(form => {
    $$('[data-kind]', form).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === state.kind)));
    $$('[data-show]', form).forEach(el => { el.hidden = el.dataset.show !== state.kind; });
    $$('[data-count]', form).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.count === String(state.count))));
    const vt = $('[data-field="vtype"]', form); if (vt) vt.value = state.vtype;
    const pk = $('[data-field="pkg"]', form); if (pk) pk.value = state.pkg;
  });

  const booking = forms[1];
  const isV = state.kind === 'vehicle';
  const base = isV ? (CONFIG.PRICES[state.pkg] || 0) * state.count : 0;
  const total = Math.round(base * (1 - CONFIG.DISCOUNT));
  $('[data-out="unit"]', booking).textContent = isV ? `${state.pkg} \u00B7 ${state.vtype} \u00D7 ${state.count}` : 'Boat care';
  $('[data-out="was"]', booking).textContent = naira(base);
  $('[data-out="save"]', booking).textContent = '\u2212' + naira(base - total);
  $('[data-out="total"]', booking).textContent = naira(total);
  $('[data-out="pay"]', booking).textContent = isV ? `Pay ${naira(total)} securely` : 'Request my boat quote';
  state.total = total;
}

forms.forEach(form => {
  buildCounts(form);
  form.addEventListener('click', e => {
    const kind = e.target.closest('[data-kind]');
    const count = e.target.closest('[data-count]');
    if (kind) { state.kind = kind.dataset.kind; render(); }
    if (count) {
      if (count.dataset.count === '5+') { fleet.showModal(); return; }
      state.count = Number(count.dataset.count); render();
    }
  });
  form.addEventListener('change', e => {
    const f = e.target.dataset.field;
    if (f) { state[f] = e.target.value; render(); }
  });
});

// Quick price card: carries choices down to the booking form.
forms[0].addEventListener('submit', e => {
  e.preventDefault();
  $('#book').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  setTimeout(() => $('#f-name').focus({ preventScroll: true }), reduceMotion.matches ? 0 : 700);
});

// "Book this service" buttons preselect the package or marine.
$$('[data-package]').forEach(a => a.addEventListener('click', () => { state.kind = 'vehicle'; state.pkg = a.dataset.package; render(); }));
$$('[data-kind-link]').forEach(a => a.addEventListener('click', () => { state.kind = a.dataset.kindLink; render(); }));

// Fleet dialog
$('[data-fleet-close]').addEventListener('click', () => fleet.close());
fleet.addEventListener('click', e => { if (e.target === fleet) fleet.close(); });

/* ---------- Booking submit ---------- */
const booking = forms[1];
const required = ['name', 'datetime', 'address', 'whatsapp', 'email'];

function validate() {
  let first = null;
  required.forEach(name => {
    const input = booking.elements[name];
    const ok = input.checkValidity() && input.value.trim() !== '';
    input.setAttribute('aria-invalid', String(!ok));
    if (!ok && !first) first = input;
  });
  if (first) first.focus();
  return !first;
}
required.forEach(name => booking.elements[name].addEventListener('input', e => {
  if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity() && e.target.value.trim()) e.target.setAttribute('aria-invalid', 'false');
}));

function bookingSummary(paidRef) {
  const f = booking.elements;
  const when = f.datetime.value ? new Date(f.datetime.value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const lines = [
    paidRef ? 'New paid booking' : 'New booking request',
    `Name: ${f.name.value.trim()}`,
    state.kind === 'vehicle'
      ? `Service: ${state.pkg}, ${state.vtype} \u00D7 ${state.count}`
      : `Service: Boat care, ${f.boat.value}`,
    `Area: ${f.area.value}`,
    `When: ${when}`,
    `Address: ${f.address.value.trim()}`,
    `WhatsApp: ${f.whatsapp.value.trim()}`,
    `Email: ${f.email.value.trim()}`,
  ];
  if (f.coupon.value.trim()) lines.push(`Coupon: ${f.coupon.value.trim()}`);
  if (state.kind === 'vehicle') lines.push(`Total: ${naira(state.total)}`);
  if (paidRef) lines.push(`Paystack ref: ${paidRef}`);
  return lines.join('\n');
}

function loadPaystack() {
  return new Promise((resolve, reject) => {
    if (window.PaystackPop) return resolve();
    const s = document.createElement('script');
    s.src = 'https://js.paystack.co/v2/inline.js';
    s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

// Talks to the bookings sheet script. Plain-text body avoids a CORS preflight, which Apps Script can't answer.
async function bookingsApi(params, body) {
  const url = CONFIG.BOOKINGS_URL + (params ? '?' + new URLSearchParams(params) : '');
  const res = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) } : {});
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// Prices and the launch discount come from the sheet, so the team can change them without touching code.
if (CONFIG.BOOKINGS_URL) {
  bookingsApi({ action: 'prices' }).then(d => {
    if (d.prices && Object.keys(d.prices).length) CONFIG.PRICES = d.prices;
    if (typeof d.discount === 'number') CONFIG.DISCOUNT = d.discount;
    const save = $('[data-out="save"]', booking);
    if (save && save.previousElementSibling) save.previousElementSibling.textContent = CONFIG.DISCOUNT ? `${Math.round(CONFIG.DISCOUNT * 100)}% launch discount` : 'Discount';
    render();
  }).catch(() => {});
}

const payBtn = $('button[type="submit"]', booking);
const payNote = $('[data-pay-note]', booking);
let lastBooking = null; // reuse the same booking if the customer closes Paystack and tries again

function setBusy(on, label) {
  payBtn.disabled = on;
  payBtn.setAttribute('aria-busy', String(on));
  if (label) $('[data-out="pay"]', booking).textContent = label;
  if (!on) render();
}
function showNote(text, isError) {
  if (!payNote) return;
  payNote.textContent = text;
  payNote.classList.toggle('pay-err', !!isError);
}

function bookingPayload() {
  const f = booking.elements;
  return {
    kind: state.kind, pkg: state.pkg, vtype: state.vtype, count: state.count, boat: f.boat.value,
    name: f.name.value.trim(), whatsapp: f.whatsapp.value.trim(), email: f.email.value.trim(),
    area: f.area.value, datetime: f.datetime.value, address: f.address.value.trim(), coupon: f.coupon.value.trim(),
  };
}

function receiptUrl(ref, key) {
  return new URL('receipt.html' + (ref ? `?ref=${encodeURIComponent(ref)}&k=${encodeURIComponent(key)}` : ''), location.href).href;
}

booking.addEventListener('submit', async e => {
  e.preventDefault();
  if (payBtn.disabled || !validate()) return;
  showNote('');

  // No sheet connected yet: send the request on WhatsApp, as before.
  if (!CONFIG.BOOKINGS_URL) {
    window.open(waLink(bookingSummary()), '_blank', 'noopener');
    return;
  }

  // Boats: save the request, then continue on WhatsApp for the quote.
  if (state.kind === 'marine') {
    const win = window.open('', '_blank'); // opened now, so the browser doesn't block it after the wait
    setBusy(true, 'Saving your request\u2026');
    try {
      const d = await bookingsApi(null, { action: 'book', booking: bookingPayload() });
      const link = waLink(bookingSummary() + `\nBooking code: ${d.ref}`);
      if (win) win.location.href = link; else location.href = link;
      showNote(`Request saved. Your booking code is ${d.ref}.`);
    } catch (err) {
      if (win) win.close();
      showNote(err.message + '. Please try again or chat with us on WhatsApp.', true);
    }
    setBusy(false);
    return;
  }

  setBusy(true, 'Saving your booking\u2026');
  try {
    const payload = bookingPayload();
    const key = JSON.stringify(payload);
    let d = lastBooking && lastBooking.key === key ? lastBooking.data : null;
    if (!d) {
      d = await bookingsApi(null, { action: 'book', booking: { ...payload, returnUrl: receiptUrl() } });
      lastBooking = { key, data: d };
    }
    // Show the price the sheet worked out (it includes any coupon).
    $('[data-out="was"]', booking).textContent = naira(d.price);
    $('[data-out="save"]', booking).textContent = '\u2212' + naira(d.discount);
    $('[data-out="total"]', booking).textContent = naira(d.amount);

    setBusy(true, 'Opening secure checkout\u2026');
    await loadPaystack();
    new window.PaystackPop().resumeTransaction(d.access_code, {
      onSuccess: () => { location.href = receiptUrl(d.ref, d.key); },
      onCancel: () => { setBusy(false); showNote('Payment not completed. Your details are saved, so you can try again.'); },
      onError: () => { location.href = d.authorization_url; },
    });
    payBtn.disabled = false; payBtn.setAttribute('aria-busy', 'false');
  } catch (err) {
    setBusy(false);
    showNote((err && err.message ? err.message : 'Something went wrong') + '. Please try again or chat with us on WhatsApp.', true);
  }
});

render();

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

/* ---------- Service tabs and accordion ---------- */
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
function activeGroup() { return groups.find(g => !g.hidden); }
function startAuto() {
  stopAuto();
  if (reduceMotion.matches) return;
  timer = setInterval(() => {
    const g = activeGroup();
    openRow(g, (Number(g.dataset.open || 0) + 1) % 3);
  }, 7000);
}
function stopAuto() { clearInterval(timer); timer = null; }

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
  openRow(activeGroup(), 0);
  startAuto();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    next.focus(); selectTab(next);
  });
});

// Only rotate while the section is on screen.
const offer = $('#offer');
new IntersectionObserver(([entry]) => (entry.isIntersecting ? startAuto() : stopAuto()), { threshold: 0.25 }).observe(offer);
reduceMotion.addEventListener('change', () => (reduceMotion.matches ? stopAuto() : startAuto()));

/* ---------- Before / after slider ---------- */
const compare = $('[data-compare]');
const range = $('[data-compare-range]');
const before = $('[data-compare-before]');
const sizeBefore = () => { before.style.width = compare.offsetWidth + 'px'; };
sizeBefore();
window.addEventListener('resize', sizeBefore);
range.addEventListener('input', () => compare.style.setProperty('--pos', range.value + '%'));

/* ---------- Reviews: slide in one at a time ----------
   The next button fills with green over 6 s. When it is full, the next review slides in.
   Hovering or focusing the reviews pauses the fill; swiping left or right on touch screens changes review. */
const REV_MS = 6000;
const revWrap = $('[data-reviews]');
const revs = $$('.rev', revWrap);
const pips = $('[data-pips]', revWrap);
const revNext = $('[data-rev-next]');
const revPrev = $('[data-rev-prev]');
let rev = 0;
revs.forEach(() => { const p = document.createElement('span'); p.className = 'pip'; pips.appendChild(p); });
revNext.classList.add('sq-prog');
revNext.style.setProperty('--rev-ms', REV_MS + 'ms');

function showRev(i, dir = 1) {
  rev = (i + revs.length) % revs.length;
  revs.forEach((r, j) => {
    r.classList.toggle('back', dir < 0);
    r.classList.toggle('on', j === rev);
  });
  $$('.pip', pips).forEach((p, j) => p.classList.toggle('on', j === rev));
}
function revStop() { revNext.classList.toggle('run', false); revNext.classList.toggle('paused', false); }
function revStart() {
  revStop();
  if (reduceMotion.matches) return;
  void revNext.offsetWidth; // restart the fill from empty
  revNext.classList.add('run');
}
function revPause(on) { if (revNext.classList.contains('run')) revNext.classList.toggle('paused', on); }
revNext.addEventListener('animationend', e => {
  if (e.animationName !== 'revink') return;
  showRev(rev + 1, 1);
  revStart();
});
revPrev.addEventListener('click', () => { showRev(rev - 1, -1); revStart(); });
revNext.addEventListener('click', () => { showRev(rev + 1, 1); revStart(); });

const reviewsSection = $('#reviews');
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

/* ---------- Sticky mobile CTA: hide over the booking form and footer ---------- */
const sticky = $('[data-sticky-cta]');
const hideOver = [$('#book'), $('footer')];
const visible = new Set();
const stickyIO = new IntersectionObserver(entries => {
  entries.forEach(en => (en.isIntersecting ? visible.add(en.target) : visible.delete(en.target)));
  sticky.style.transform = visible.size ? 'translateY(110%)' : '';
});
hideOver.forEach(el => stickyIO.observe(el));
