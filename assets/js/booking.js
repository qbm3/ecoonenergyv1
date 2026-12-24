/* Eco One: the price card on the home page and the car booking form.
   The browser only shows the price. The bookings sheet works it out again before charging.
   Needs main.js, and forms.js on the booking page. */

/* ---------- Shared: price of a car booking ---------- */
const COUNTS = ['1', '2', '3', '4', '5+'];
const MINUTES = { Refresh: 90, Standard: 150, Premium: 300 }; // how long one vehicle can take, as in Code.gs
const LONGEST_DAY = 600; // minutes; a longer job is scheduled by the team first, as in Code.gs

function countButtons(wrap) {
  COUNTS.forEach(label => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = wrap.dataset.seg;
    b.textContent = label;
    b.dataset.count = label;
    if (label === '5+') b.setAttribute('aria-label', '5 or more, ask for a fleet quote');
    wrap.appendChild(b);
  });
}
const press = (list, test) => list.forEach(b => b.setAttribute('aria-pressed', String(test(b))));

/* ---------- Home: price card ---------- */
const quick = $('[data-quick-price]');
if (quick) {
  const s = { kind: 'car', count: '1' };
  countButtons($('[data-counts]', quick));
  const type = $('[data-quick-type]', quick);
  const draw = () => {
    press($$('[data-kind]', quick), b => b.dataset.kind === s.kind);
    press($$('[data-count]', quick), b => b.dataset.count === s.count);
    $$('[data-show]', quick).forEach(el => { el.hidden = el.dataset.show !== s.kind; });
    $('[data-quick-go]', quick).textContent = s.kind === 'car' ? 'Get my price' : 'Get a boat quote';
  };
  quick.addEventListener('click', e => {
    const kind = e.target.closest('[data-kind]');
    const count = e.target.closest('[data-count]');
    if (kind) s.kind = kind.dataset.kind;
    if (count && count.dataset.count === '5+') { fleet.showModal(); return; }
    if (count) s.count = count.dataset.count;
    draw();
  });
  quick.addEventListener('submit', e => {
    e.preventDefault();
    location.href = 'book.html?' + new URLSearchParams(s.kind === 'car'
      ? { for: 'car', type: type.value, count: s.count }
      : { for: 'boat', length: $('[data-quick-length]', quick).value });
  });
  draw();
}

/* ---------- Booking page: cars ---------- */
const car = $('[data-car]');
if (car) {
  const q = new URLSearchParams(location.search);
  const out = name => $(`[data-out="${name}"]`, car);
  const payBtn = $('button[type="submit"]', car);
  const note = $('[data-pay-note]', car);
  let count = ['2', '3', '4'].includes(q.get('count')) ? Number(q.get('count')) : 1;
  let last = null; // reuse the same booking if the customer closes Paystack and tries again

  countButtons($('[data-counts]', car));
  watchForm(car);
  if (q.get('type') in CONFIG.PRICES) car.elements.vtype.value = q.get('type');
  const pack = $$('[name="pkg"]', car).find(r => r.value === q.get('package'));
  if (pack) pack.checked = true;

  const read = () => {
    const vtype = car.elements.vtype.value;
    const pkg = car.elements.pkg.value;
    const row = CONFIG.PRICES[vtype];
    const price = row ? row[pkg] * count : 0;
    const total = price - Math.round(price * CONFIG.DISCOUNT);
    const addons = $$('[name="addons"]:checked', car).map(a => a.value);
    // Buses, trucks and jobs longer than a working day are priced or scheduled by the team first.
    return { vtype, pkg, price, total, addons, quote: !row, long: !!row && MINUTES[pkg] * count > LONGEST_DAY };
  };

  function draw() {
    const b = read();
    press($$('[data-count]', car), x => x.dataset.count === String(count));
    out('unit').textContent = `${b.pkg} \u00B7 ${b.vtype} \u00D7 ${count}`;
    $('[data-route="pay"]', car).hidden = b.quote || b.long;
    $('[data-route="quote"]', car).hidden = !(b.quote || b.long);
    out('why').textContent = b.long
      ? 'This is more than one day\u2019s work, so we plan it with you first. We reply on WhatsApp with the dates and the price.'
      : 'We price this vehicle by size and condition. We reply on WhatsApp, and you pay only after you accept.';
    out('was').textContent = naira(b.price);
    out('save').textContent = '\u2212' + naira(b.price - b.total);
    $('[data-save-row]', car).hidden = b.price === b.total;
    out('save-label').textContent = `${Math.round(CONFIG.DISCOUNT * 100)}% launch discount`;
    out('total').textContent = naira(b.total);
    out('addons').hidden = !b.addons.length || b.quote || b.long;
    out('pay').textContent = b.quote || b.long ? 'Ask for a quote' : `Pay ${naira(b.total)} securely`;
  }
  car.addEventListener('change', draw);
  car.addEventListener('click', e => {
    const c = e.target.closest('[data-count]');
    if (!c) return;
    if (c.dataset.count === '5+') { fleet.showModal(); return; }
    count = Number(c.dataset.count);
    draw();
  });
  document.addEventListener('eco:prices', draw);

  const say = (text, bad) => { note.textContent = text; note.classList.toggle('pay-err', !!bad); };
  function busy(on, label) {
    payBtn.disabled = on;
    payBtn.setAttribute('aria-busy', String(on));
    if (on) out('pay').textContent = label; else draw();
  }
  const receiptUrl = (ref, key) => new URL('receipt.html' + (ref ? `?ref=${encodeURIComponent(ref)}&k=${encodeURIComponent(key)}` : ''), location.href).href;
  const loadPaystack = () => new Promise((resolve, reject) => {
    if (window.PaystackPop) { resolve(); return; }
    const s = document.createElement('script');
    s.src = 'https://js.paystack.co/v2/inline.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('The payment window could not load'));
    document.head.appendChild(s);
  });

  car.addEventListener('submit', async e => {
    e.preventDefault();
    if (payBtn.disabled) return;
    say('');
    if (!checkForm(car)) { say('Please check the fields marked in red.', true); return; }
    const b = read();
    const f = n => car.elements[n].value.trim();
    const who = { name: f('name'), whatsapp: f('whatsapp'), email: f('email'), area: f('area'), address: f('address'), datetime: f('datetime') };
    if ((CONFIG.BLOCKED || []).includes(who.datetime.slice(0, 10))) {
      say('We\u2019re fully booked that day. Please pick another date.', true);
      car.elements.datetime.focus();
      return;
    }

    if (b.quote || b.long) {
      busy(true, 'Sending\u2026');
      const details = [['Vehicle', `${b.vtype} \u00D7 ${count}`], ['Package', b.pkg]];
      if (b.addons.length) details.push(['Add-ons', b.addons.join(', ')]);
      if (f('coupon')) details.push(['Coupon', f('coupon')]);
      try {
        const d = CONFIG.TEST_MODE ? {} : await bookingsApi(null, { action: 'quote', request: { service: 'Car care', details, ...who } });
        showDone(car, {
          title: 'We have your request.', code: d.ref,
          text: 'We\u2019ll reply on WhatsApp with a price. You pay only after you accept it.',
          waText: 'Hi Eco One, I just asked for a car care quote.', waLabel: 'Send photos on WhatsApp',
        });
      } catch (err) { busy(false); say(`${err.message}. Please try again or chat with us on WhatsApp.`, true); }
      return;
    }

    if (CONFIG.TEST_MODE) { say(`Test mode: nothing was sent. On the live site, payment of ${naira(b.total)} opens here.`); return; }

    busy(true, 'Saving your booking\u2026');
    try {
      const payload = { kind: 'vehicle', pkg: b.pkg, vtype: b.vtype, count, addons: b.addons, coupon: f('coupon'), ...who };
      const id = JSON.stringify(payload);
      let d = last && last.id === id ? last.data : null;
      if (!d) {
        d = await bookingsApi(null, { action: 'book', booking: { ...payload, returnUrl: receiptUrl() } });
        last = { id, data: d };
      }
      // Show the price the sheet worked out (it includes any coupon).
      out('was').textContent = naira(d.price);
      out('save').textContent = '\u2212' + naira(d.discount);
      out('total').textContent = naira(d.amount);
      payBtn.disabled = true;
      out('pay').textContent = 'Opening secure checkout\u2026';
      await loadPaystack();
      new window.PaystackPop().resumeTransaction(d.access_code, {
        onSuccess: () => { location.href = receiptUrl(d.ref, d.key); },
        onCancel: () => { busy(false); say('Payment not completed. We hold your time for 30 minutes, so you can try again.'); },
        onError: () => { location.href = d.authorization_url; },
      });
      payBtn.disabled = false;
      payBtn.setAttribute('aria-busy', 'false');
    } catch (err) {
      busy(false);
      say(`${err.message || 'Something went wrong'}. Please try again or chat with us on WhatsApp.`, true);
    }
  });
  draw();
}

// Boat length carried over from the home page
const lengthPick = $$('[name="length"]').find(r => r.value === new URLSearchParams(location.search).get('length'));
if (lengthPick) lengthPick.checked = true;

// Going to the fleet quote form keeps what was typed here (in this browser tab only).
if (car && fleet) $('a[href^="business.html"]', fleet).addEventListener('click', () => {
  const typed = Object.fromEntries(['name', 'whatsapp', 'email', 'area', 'address', 'datetime'].map(n => [n, car.elements[n].value]));
  sessionStorage.setItem('eco-typed', JSON.stringify(typed));
});
