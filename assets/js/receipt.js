/* Eco One receipt page
   receipt.html?ref=EO-XXXXXXXX
   1. Asks the bookings sheet script to confirm the payment with Paystack.
   2. Draws the receipt as an image (1080 x 1350), so it downloads and shares as one clean picture.
   3. Download, share (phone share sheet, or links on desktop) and send to Eco One on WhatsApp. */

(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const naira = n => '\u20A6' + Math.round(n).toLocaleString('en-NG');
  const q = new URLSearchParams(location.search);
  const ref = (q.get('ref') || '').trim().toUpperCase();
  const key = (q.get('k') || '').trim();
  const pageUrl = location.origin + location.pathname + `?ref=${encodeURIComponent(ref)}&k=${encodeURIComponent(key)}`;
  const wa = text => `https://wa.me/${CONFIG.WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

  let data = null;
  let blob = null;

  function show(state) {
    $$('[data-rc-state]').forEach(el => { el.hidden = el.dataset.rcState !== state; });
  }
  $$('[data-rc-help]').forEach(a => { a.href = wa(`Hi Eco One, I need help with my booking${ref ? ' ' + ref : ''}.`); });
  $$('[data-rc="ref"]').forEach(el => { el.textContent = ref || '\u2014'; });

  async function api(params) {
    const res = await fetch(CONFIG.BOOKINGS_URL + '?' + new URLSearchParams(params));
    return res.json();
  }

  /* ---------- Confirm payment ---------- */
  let tries = 0;
  async function check() {
    if (!ref || !key || !CONFIG.BOOKINGS_URL) { show('error'); return; }
    show('loading');
    let d;
    try { d = await api({ action: 'verify', ref, k: key }); } catch { d = { ok: false, network: true }; }
    if (d.ok && d.paid) return paid(d);
    if (d.ok === false && d.error === 'Booking not found') {
      $('[data-rc="error"]').textContent = 'Please check the link, or message us with your booking code and we\u2019ll help.';
      return show('error');
    }
    tries += 1;
    if (tries < 6) { setTimeout(check, 2500); return; } // keep the loading state for about 15 s
    show('pending');
    setTimeout(() => { tries = 4; check(); }, 20000); // then keep checking quietly
  }
  $('[data-rc-retry]').addEventListener('click', () => { tries = 4; check(); });

  async function paid(d) {
    data = d;
    $('[data-rc="first"]').textContent = String(d.name).split(' ')[0] || 'there';
    $('[data-rc-text]').textContent = `Receipt for booking ${d.ref}: ${d.service}, ${d.item} \u00D7 ${d.count}, ${d.when}, ${d.address}, ${d.area}. Paid ${naira(d.amount)}${d.paidAt ? ' on ' + d.paidAt : ''}.`;
    show('paid');
    await draw(d);
  }

  /* ---------- Draw the receipt ---------- */
  const W = 1080, H = 1350;
  const GREEN = '#37FC4D', INK = '#000', D2 = '#171717', D3 = '#262626', SILVER = '#BDBDBD', GREY = '#8E8E8E';
  const HEAD = '"Roda Sans Web", "Roda Sans", Archivo, system-ui, sans-serif'; // Roda Sans Light once its web font is in assets/fonts
  const BODY = '"Google Sans", system-ui, sans-serif';

  function loadImg(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function fit(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    while (text.length > 1 && ctx.measureText(text + '\u2026').width > max) text = text.slice(0, -1);
    return text + '\u2026';
  }
  function dots(ctx, x, y, w, h, gap, r, color) {
    ctx.fillStyle = color;
    for (let yy = y; yy <= y + h; yy += gap) for (let xx = x; xx <= x + w; xx += gap) { ctx.beginPath(); ctx.arc(xx, yy, r, 0, 7); ctx.fill(); }
  }

  async function draw(d) {
    await Promise.all([
      document.fonts.load(`300 80px ${HEAD}`), document.fonts.load(`400 30px ${HEAD}`),
      document.fonts.load(`400 28px ${BODY}`), document.fonts.load(`500 28px ${BODY}`),
    ]).catch(() => {});
    const logo = await loadImg('assets/img/logo/eco-one-black.svg').catch(() => null);

    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    // Base and dot field
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
    dots(ctx, 640, 40, 400, 260, 22, 2.2, 'rgba(255,255,255,.10)');

    // Logo pill and label
    rr(ctx, 64, 64, 230, 76, 12); ctx.fillStyle = GREEN; ctx.fill();
    if (logo) { const h = 34, w = logo.width * h / logo.height; ctx.drawImage(logo, 64 + (230 - w) / 2, 64 + (76 - h) / 2, w, h); }
    ctx.textBaseline = 'alphabetic';

    // PAID badge: Eco One green at 28% behind full green text
    ctx.font = `500 26px ${BODY}`;
    const bw = ctx.measureText('PAID').width + 56;
    rr(ctx, W - 64 - bw, 70, bw, 64, 12); ctx.fillStyle = 'rgba(55,252,77,.28)'; ctx.fill();
    ctx.fillStyle = GREEN; ctx.textAlign = 'center'; ctx.fillText('PAID', W - 64 - bw / 2, 112); ctx.textAlign = 'left';

    // Amount, then the date and time of payment
    ctx.font = `300 164px ${HEAD}`; ctx.fillStyle = '#fff';
    ctx.fillText(fit(ctx, naira(d.amount), W - 128), 56, 340);
    ctx.font = `400 30px ${BODY}`; ctx.fillStyle = GREY;
    ctx.fillText(d.paidAt || '', 64, 400);

    // Details panel
    const px = 64, py = 460, pw = W - 128, ph = 736;
    rr(ctx, px, py, pw, ph, 22); ctx.fillStyle = D2; ctx.fill();
    const rows = [
      ['Booking code', d.ref],
      ['Name', d.name],
      ['Service', d.service],
      ['Vehicle', `${d.item} \u00D7 ${d.count}`],
      ['Date and time', d.when],
      ['Address', d.address],
      ['Area', d.area],
    ];
    let y = py + 74;
    rows.forEach(([k, v], i) => {
      ctx.font = `400 26px ${BODY}`; ctx.fillStyle = GREY; ctx.fillText(k, px + 36, y);
      ctx.font = `${i === 0 ? 500 : 400} 28px ${BODY}`; ctx.fillStyle = i === 0 ? GREEN : '#fff'; ctx.textAlign = 'right';
      ctx.fillText(fit(ctx, String(v || '\u2014'), pw - 330), px + pw - 36, y); ctx.textAlign = 'left';
      y += 60;
    });
    // perforation
    y -= 14;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(px, y, 16, 0, 7); ctx.arc(px + pw, y, 16, 0, 7); ctx.fill();
    for (let x = px + 34; x < px + pw - 30; x += 18) { ctx.fillStyle = D3; ctx.fillRect(x, y - 1, 8, 2); }
    y += 58;
    const money = [['Price', naira(d.price)]];
    if (d.discount) money.push([d.coupon ? `Discount (${d.coupon})` : 'Launch discount', '\u2212' + naira(d.discount)]);
    money.forEach(([k, v]) => {
      ctx.font = `400 26px ${BODY}`; ctx.fillStyle = GREY; ctx.fillText(k, px + 36, y);
      ctx.textAlign = 'right'; ctx.fillStyle = SILVER; ctx.fillText(v, px + pw - 36, y); ctx.textAlign = 'left';
      y += 50;
    });
    y += 14;
    ctx.font = `500 30px ${BODY}`; ctx.fillStyle = '#fff'; ctx.fillText('Total paid', px + 36, y + 8);
    ctx.textAlign = 'right'; ctx.fillStyle = GREEN; ctx.fillText(naira(d.amount), px + pw - 36, y + 8); ctx.textAlign = 'left';

    // Footer
    ctx.font = `400 24px ${BODY}`; ctx.fillStyle = GREY;
    ctx.fillText('Secured by Paystack. Show your booking code to your detailer on the day.', 64, 1236);
    ctx.fillStyle = D3; ctx.fillRect(64, 1262, W - 128, 1);
    ctx.font = `400 24px ${BODY}`; ctx.fillStyle = SILVER;
    ctx.fillText(`WhatsApp +234 816 530 9432 \u00B7 support@ecoonenergy.com`, 64, 1306);
    ctx.textAlign = 'right'; ctx.fillStyle = GREY; ctx.fillText('@ecoonenergy', W - 64, 1306); ctx.textAlign = 'left';

    blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const img = $('[data-rc-img]');
    img.src = URL.createObjectURL(blob);
    img.alt = `Eco One receipt for booking ${d.ref}`;
    img.hidden = false;
    $('[data-rc-skel]').hidden = true;
  }

  /* ---------- Actions ---------- */
  const fileName = () => `eco-one-receipt-${(data && data.ref) || ref}.png`;
  const shareText = () => data
    ? `My Eco One booking ${data.ref}: ${data.service}, ${data.when}. Receipt: ${pageUrl}`
    : `My Eco One receipt: ${pageUrl}`;

  $('[data-rc-download]').addEventListener('click', () => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  $('[data-rc-wa]').addEventListener('click', () => {
    if (!data) return;
    const text = [
      `Hi Eco One, here is my receipt.`,
      `Booking code: ${data.ref}`,
      `Name: ${data.name}`,
      `Service: ${data.service}, ${data.item} \u00D7 ${data.count}`,
      `When: ${data.when}`,
      `Address: ${data.address}, ${data.area}`,
      `Paid: ${naira(data.amount)}`,
      `Receipt: ${pageUrl}`,
    ].join('\n');
    window.open(wa(text), '_blank', 'noopener');
  });

  // Phones: the system share sheet with the receipt image attached. Desktop: share links.
  const bar = $('[data-rc-sharebar]');
  $('[data-rc-share]').addEventListener('click', async () => {
    if (blob && navigator.canShare) {
      const file = new File([blob], fileName(), { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Eco One receipt', text: shareText() }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; }
      }
    }
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'Eco One receipt', text: shareText(), url: pageUrl }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    bar.hidden = !bar.hidden;
  });
  const enc = encodeURIComponent;
  $$('[data-share]', bar).forEach(el => {
    const t = () => shareText();
    switch (el.dataset.share) {
      case 'whatsapp': el.href = `https://wa.me/?text=${enc(t())}`; break;
      case 'x': el.href = `https://twitter.com/intent/tweet?text=${enc('Booked my detail with @ecoonenergy')}&url=${enc(pageUrl)}`; break;
      case 'facebook': el.href = `https://www.facebook.com/sharer/sharer.php?u=${enc(pageUrl)}`; break;
      case 'email': el.href = `mailto:?subject=${enc('My Eco One receipt')}&body=${enc(t())}`; break;
      case 'copy': el.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(pageUrl); el.textContent = 'Copied'; setTimeout(() => { el.textContent = 'Copy link'; }, 1800); } catch {}
      }); break;
    }
  });
  // Refresh links once the booking details have loaded.
  new MutationObserver(() => {
    if (!data) return;
    $$('[data-share]', bar).forEach(el => {
      if (el.dataset.share === 'whatsapp') el.href = `https://wa.me/?text=${enc(shareText())}`;
      if (el.dataset.share === 'email') el.href = `mailto:?subject=${enc('My Eco One receipt')}&body=${enc(shareText())}`;
    });
  }).observe(bar, { attributes: true, attributeFilter: ['hidden'] });

  check();
})();
