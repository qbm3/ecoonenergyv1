/**
 * Eco One bookings: Google Apps Script for the bookings sheet.
 *
 * FIRST TIME: with "setup" selected in the function box above, click Run.
 * It builds the Bookings tab with its 15 columns. (After that, the sheet also gets an
 * "Eco One" menu with the same Set up option.)
 *
 * What it does
 *  - Saves every booking from the website as a row in the Bookings tab.
 *  - Works out the price itself (PRICES below), so nobody can change it in their browser.
 *  - Starts the Paystack payment, then checks with Paystack that the money really
 *    arrived before marking the booking Paid.
 *  - Gives the website the details it needs to show a receipt.
 *
 * The Paystack SECRET key lives in Project Settings > Script properties as
 * PAYSTACK_SECRET_KEY. It is never written in this file or on the website.
 */

/* ------------------------------------------------------------------ */
/* Prices and discounts: edit these, then Deploy > Manage deployments  */
/* > edit > New version so the website picks them up.                  */
/* ------------------------------------------------------------------ */

const PRICES = {             // price per vehicle, in naira
  'Executive Exterior': 30000,
  'Premium In & Out': 55000,
  'Deep Refresh': 80000,
  'Signature Reset': 110000,
};
const LAUNCH_DISCOUNT = 15;            // percent off every booking...
const LAUNCH_DISCOUNT_ENDS = '2027-01-31'; // ...until the end of this day
const COUPONS = {            // CODE: percent off. The best single discount wins; they never stack.
  // 'WELCOME10': 10,
};
const TEAM_EMAIL = '';       // optional: an email address told about every paid booking

/* ------------------------------------------------------------------ */
/* Sheet layout                                                        */
/* ------------------------------------------------------------------ */

const TAB = 'Bookings';

// The 15 columns the team works with, in this order.
const COLS = [
  'Full name', 'Automobile or marine', 'Vehicle type', 'Package', 'Quantity', 'Area', 'Address',
  'Date & time', 'WhatsApp number', 'Email', 'Coupon', 'Booking code', 'Amount paid',
  'Payment status', 'Fulfilment status',
  // Hidden helper columns the script needs (kept to the right, out of the way).
  'Created', 'Price', 'Discount', 'Amount to pay', 'Paystack reference', 'Paid at', 'Receipt key',
];
const VISIBLE = 15;
const C = Object.fromEntries(COLS.map((name, i) => [name, i + 1])); // column numbers

const PAYMENT = ['Awaiting payment', 'Paid', 'Failed', 'Quote requested', 'Refunded'];
const FULFILMENT = ['Pending', 'Scheduled', 'In progress', 'Done', 'Cancelled'];
const AREAS = ['Ikoyi', 'Victoria Island', 'Lekki Phase 1', 'Lekki Phase 2'];

/* ------------------------------------------------------------------ */
/* One-time setup                                                      */
/* ------------------------------------------------------------------ */

function setup() {
  const ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Open this script from the sheet (Extensions > Apps Script), not from script.google.com.');

  let sh = ss.getSheetByName(TAB);
  if (!sh) {
    const first = ss.getSheets()[0];
    sh = first && first.getLastRow() === 0 ? first.setName(TAB) : ss.insertSheet(TAB, 0);
  }
  sh.getRange(1, 1, 1, COLS.length).setValues([COLS])
    .setFontWeight('bold').setBackground('#020502').setFontColor('#37FC4D').setVerticalAlignment('middle');
  sh.setFrozenRows(1);
  sh.setRowHeight(1, 36);
  sh.setColumnWidths(1, VISIBLE, 140);
  sh.setColumnWidth(C['Full name'], 170);
  sh.setColumnWidth(C['Address'], 240);
  sh.setColumnWidth(C['Email'], 200);
  sh.setColumnWidth(C['Date & time'], 190);
  sh.hideColumns(VISIBLE + 1, COLS.length - VISIBLE);

  const rows = 2000;
  sh.getRange(2, C['Amount paid'], rows, 1).setNumberFormat('"₦"#,##0');
  sh.getRange(2, C['Payment status'], rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(PAYMENT, true).setAllowInvalid(false).build());
  sh.getRange(2, C['Fulfilment status'], rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(FULFILMENT, true).setAllowInvalid(false).build());

  // Colour the two status cells.
  const pay = sh.getRange(2, C['Payment status'], rows, 1);
  const ful = sh.getRange(2, C['Fulfilment status'], rows, 1);
  const rule = (range, text, bg) => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(bg).setRanges([range]).build();
  sh.setConditionalFormatRules([
    rule(pay, 'Paid', '#C8F7CE'), rule(pay, 'Awaiting payment', '#FFF4CC'), rule(pay, 'Failed', '#F6D5D5'),
    rule(pay, 'Quote requested', '#E3F2FD'), rule(pay, 'Refunded', '#EEEEEE'),
    rule(ful, 'Pending', '#FFF4CC'), rule(ful, 'Scheduled', '#E3F2FD'), rule(ful, 'In progress', '#FCE7B2'),
    rule(ful, 'Done', '#C8F7CE'), rule(ful, 'Cancelled', '#EEEEEE'),
  ]);

  // Re-check unpaid bookings every 15 minutes (in case a customer closes the page too early).
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'checkPending').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkPending').timeBased().everyMinutes(15).create();

  SpreadsheetApp.flush();
  try { SpreadsheetApp.getUi().alert('Eco One bookings sheet is ready.'); } catch (e) { /* run from the editor: no pop-up */ }
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Eco One').addItem('Set up the bookings sheet', 'setup').addToUi();
}

/* ------------------------------------------------------------------ */
/* Web app entry points                                                */
/* ------------------------------------------------------------------ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'prices') return json_(publicPrices_());
    if (p.action === 'verify') return json_(keyOk_(p.ref, p.k) ? verify_(p.ref) : notFound_());
    if (p.action === 'receipt') return json_(keyOk_(p.ref, p.k) ? receipt_(p.ref) : notFound_());
    return json_({ ok: true, service: 'Eco One bookings' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    // Paystack sends payment notifications (webhooks) here too. We never trust them as-is:
    // we look the booking up and ask Paystack directly.
    if (body.event && body.data && body.data.reference) {
      if (body.event === 'charge.success') {
        const f = findBy_('Paystack reference', body.data.reference);
        if (f) verify_(f.v[C['Booking code'] - 1]);
      }
      return json_({ ok: true });
    }
    if (body.action === 'book') return json_(book_(body.booking || {}));
    return json_({ ok: false, error: 'Unknown request' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

/* ------------------------------------------------------------------ */
/* Booking                                                             */
/* ------------------------------------------------------------------ */

function book_(b) {
  const clean = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim().slice(0, 300);
  const safe = s => /^[=+\-@]/.test(s) ? "'" + s : s; // stop sheet formulas being injected
  const kind = b.kind === 'marine' ? 'marine' : 'vehicle';
  const d = {
    name: clean(b.name), whatsapp: clean(b.whatsapp), email: clean(b.email).toLowerCase(),
    area: clean(b.area), datetime: clean(b.datetime), address: clean(b.address),
    coupon: clean(b.coupon).toUpperCase(), pkg: clean(b.pkg), vtype: clean(b.vtype),
    boat: clean(b.boat), count: Math.round(Number(b.count) || 1),
  };
  const missing = ['name', 'whatsapp', 'email', 'datetime', 'address'].filter(k => !d[k]);
  if (missing.length) throw new Error('Missing: ' + missing.join(', '));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) throw new Error('Please check the email address');
  if (AREAS.indexOf(d.area) < 0) throw new Error('We only cover ' + AREAS.join(', '));
  if (kind === 'vehicle' && (d.count < 1 || d.count > 4)) throw new Error('For 5 or more vehicles, please ask for a fleet quote');

  let price = 0, discount = 0, amount = 0;
  if (kind === 'vehicle') {
    const unit = PRICES[d.pkg];
    if (!unit) throw new Error('Unknown package: ' + d.pkg);
    price = unit * d.count;
    discount = Math.round(price * bestDiscount_(d.coupon));
    amount = price - discount;
  } else {
    d.count = 1;
  }

  // "2026-12-24T10:00" -> "Thu 24 Dec 2026, 10:00 AM" (in the script's time zone, Africa/Lagos)
  const m = d.datetime.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) throw new Error('Please pick a date and time');
  const when = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (when.getTime() < Date.now() - 36e5) throw new Error('Please pick a date and time in the future');
  d.datetime = Utilities.formatDate(when, Session.getScriptTimeZone(), 'EEE d MMM yyyy, h:mm a');

  const key = token_(6);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let ref;
  try {
    ref = uniqueCode_(bookingCode_(d, kind));
    const row = new Array(COLS.length).fill('');
    const set = (col, val) => { row[C[col] - 1] = val; };
    set('Full name', safe(d.name));
    set('Automobile or marine', kind === 'vehicle' ? 'Automobile' : 'Marine');
    set('Vehicle type', safe(kind === 'vehicle' ? d.vtype : d.boat));
    set('Package', kind === 'vehicle' ? d.pkg : 'Boat care (quote)');
    set('Quantity', d.count);
    set('Area', d.area);
    set('Address', safe(d.address));
    set('Date & time', d.datetime);
    set('WhatsApp number', "'" + d.whatsapp);
    set('Email', safe(d.email));
    set('Coupon', safe(d.coupon));
    set('Booking code', ref);
    set('Payment status', kind === 'vehicle' ? 'Awaiting payment' : 'Quote requested');
    set('Fulfilment status', 'Pending');
    set('Created', new Date());
    set('Price', price || '');
    set('Discount', discount || '');
    set('Amount to pay', amount || '');
    set('Paystack reference', kind === 'vehicle' ? ref + '-' + key : '');
    set('Receipt key', key);
    sheet_().appendRow(row);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }

  const out = { ok: true, ref, key, price, discount, amount };
  if (kind === 'vehicle') {
    // Start the payment on Paystack with the price worked out here.
    const back = String(b.returnUrl || '');
    const res = paystack_('post', '/transaction/initialize', {
      email: d.email,
      amount: amount * 100, // kobo
      currency: 'NGN',
      reference: ref + '-' + key,
      callback_url: /^https?:\/\//.test(back)
        ? back.split('#')[0] + (back.indexOf('?') < 0 ? '?' : '&') + 'ref=' + encodeURIComponent(ref) + '&k=' + key : undefined,
      metadata: {
        booking_code: ref,
        custom_fields: [
          { display_name: 'Booking code', variable_name: 'booking_code', value: ref },
          { display_name: 'Service', variable_name: 'service', value: d.pkg + ', ' + d.vtype + ' x ' + d.count },
          { display_name: 'When', variable_name: 'when', value: d.datetime },
        ],
      },
    });
    if (!res.status) throw new Error('Paystack: ' + (res.message || 'could not start payment'));
    out.access_code = res.data.access_code;
    out.authorization_url = res.data.authorization_url;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Payment check                                                       */
/* ------------------------------------------------------------------ */

function verify_(ref) {
  const found = findRow_(String(ref || '').trim().toUpperCase());
  if (!found) return notFound_();
  const { sh, r, v } = found;
  const status = v[C['Payment status'] - 1];
  if (status !== 'Awaiting payment' && status !== 'Failed') return receipt_(ref);

  const res = paystack_('get', '/transaction/verify/' + encodeURIComponent(v[C['Paystack reference'] - 1]));
  const t = res && res.data;
  if (!res.status || !t) return { ok: false, error: 'Could not reach Paystack' };
  if (t.status !== 'success') {
    if (t.status === 'failed') sh.getRange(r, C['Payment status']).setValue('Failed');
    return { ok: false, status: t.status, error: 'Payment not completed' };
  }
  const expected = Number(v[C['Amount to pay'] - 1]) * 100;
  if (Number(t.amount) < expected || t.currency !== 'NGN') {
    sh.getRange(r, C['Payment status']).setNote('Check payment: Paystack shows ' + t.currency + ' ' + t.amount / 100);
    return { ok: false, error: 'Amount does not match. Our team will contact you.' };
  }
  sh.getRange(r, C['Payment status']).setValue('Paid');
  sh.getRange(r, C['Amount paid']).setValue(t.amount / 100);
  sh.getRange(r, C['Paid at']).setValue(t.paid_at ? new Date(t.paid_at) : new Date());
  SpreadsheetApp.flush();
  notifyTeam_(ref);
  return receipt_(ref);
}

/** Safety net: every 15 minutes, re-check bookings still awaiting payment (last 2 days). */
function checkPending() {
  const sh = sheet_();
  const last = sh.getLastRow();
  if (last < 2) return;
  const rows = sh.getRange(2, 1, last - 1, COLS.length).getValues();
  const cutoff = Date.now() - 2 * 864e5;
  rows.forEach(v => {
    if (v[C['Payment status'] - 1] === 'Awaiting payment' && new Date(v[C['Created'] - 1]).getTime() > cutoff) {
      try { verify_(v[C['Booking code'] - 1]); } catch (e) { /* try again next time */ }
    }
  });
}

/* ------------------------------------------------------------------ */
/* Receipt (what the receipt shows; never phone, email or card)       */
/* ------------------------------------------------------------------ */

function receipt_(ref) {
  const found = findRow_(String(ref || '').trim().toUpperCase());
  if (!found) return notFound_();
  const v = found.v;
  const get = col => String(v[C[col] - 1] == null ? '' : v[C[col] - 1]).replace(/^'/, '');
  const paidAt = v[C['Paid at'] - 1];
  const toPay = Number(v[C['Amount to pay'] - 1]) || 0;
  const discount = Number(v[C['Discount'] - 1]) || 0;
  return {
    ok: true,
    paid: get('Payment status') === 'Paid',
    ref: get('Booking code'),
    status: get('Payment status'),
    name: get('Full name'),
    service: get('Package'),
    item: get('Vehicle type'),
    count: v[C['Quantity'] - 1],
    area: get('Area'),
    address: get('Address'),
    when: get('Date & time'),
    price: Number(v[C['Price'] - 1]) || toPay + discount,
    discount,
    amount: Number(v[C['Amount paid'] - 1]) || toPay,
    coupon: get('Coupon'),
    paidAt: paidAt ? Utilities.formatDate(new Date(paidAt), Session.getScriptTimeZone(), 'd MMM yyyy, h:mm a') : '',
  };
}

/* ------------------------------------------------------------------ */
/* Prices and discounts                                                */
/* ------------------------------------------------------------------ */

function publicPrices_() {
  return { ok: true, prices: PRICES, discount: launchDiscount_() };
}

function launchDiscount_() {
  if (LAUNCH_DISCOUNT_ENDS && new Date() > endOfDay_(LAUNCH_DISCOUNT_ENDS)) return 0;
  return (Number(LAUNCH_DISCOUNT) || 0) / 100;
}

/** Best single discount wins: launch discount or coupon, never both. */
function bestDiscount_(code) {
  const coupon = code && COUPONS[code] ? Number(COUPONS[code]) / 100 : 0;
  return Math.min(Math.max(launchDiscount_(), coupon), 0.9);
}

function endOfDay_(d) {
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59) : new Date(d);
}

/* ------------------------------------------------------------------ */
/* Team email (optional)                                               */
/* ------------------------------------------------------------------ */

function notifyTeam_(ref) {
  if (!TEAM_EMAIL) return;
  const r = receipt_(ref);
  const f = findRow_(ref).v;
  MailApp.sendEmail({
    to: TEAM_EMAIL,
    subject: 'Paid booking ' + ref + ': ' + r.service + ', ' + r.when,
    body: [
      'New paid booking on the website.', '',
      'Code: ' + ref,
      'Name: ' + r.name,
      'WhatsApp: ' + String(f[C['WhatsApp number'] - 1]).replace(/^'/, ''),
      'Service: ' + r.service + ', ' + r.item + ' x ' + r.count,
      'When: ' + r.when,
      'Address: ' + r.address + ', ' + r.area,
      'Paid: NGN ' + r.amount.toLocaleString(),
      '', 'Open the sheet: ' + SpreadsheetApp.getActive().getUrl(),
    ].join('\n'),
  });
}

/* ------------------------------------------------------------------ */
/* Booking code                                                        */
/* ------------------------------------------------------------------ */

/**
 * Initials, vehicle, area, last 3 digits of WhatsApp.
 * Emmanuel Chukwuka, SUV, Ikoyi, 09028193499  ->  EC-SUVIKY499
 * Ijeoma Fanta, Truck, Lekki, 08021193603     ->  IF-TRCLEK603
 * A repeat of the same code gets -2, -3 and so on.
 */
const VEHICLE_CODES = { SUV: 'SUV', Sedan: 'SED', Bus: 'BUS', Truck: 'TRC' };
const AREA_CODES = { 'Ikoyi': 'IKY', 'Victoria Island': 'VIS', 'Lekki Phase 1': 'LEK', 'Lekki Phase 2': 'LEK' };

function bookingCode_(d, kind) {
  const words = d.name.toUpperCase().replace(/[^A-Z\s]/g, '').split(/\s+/).filter(Boolean);
  const initials = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || 'XX').slice(0, 2).padEnd(2, 'X');
  const what = kind === 'marine' ? 'BOT' : (VEHICLE_CODES[d.vtype] || d.vtype.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, 'X'));
  const area = AREA_CODES[d.area] || 'XXX';
  const digits = d.whatsapp.replace(/\D/g, '').slice(-3).padStart(3, '0');
  return initials + '-' + what + area + digits;
}

function uniqueCode_(code) {
  let n = 1, out = code;
  while (findRow_(out)) { n += 1; out = code + '-' + n; }
  return out;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function paystack_(method, path, payload) {
  const key = PropertiesService.getScriptProperties().getProperty('PAYSTACK_SECRET_KEY');
  if (!key) throw new Error('Paystack secret key is not set in Script properties');
  const opts = { method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + key } };
  if (payload) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(payload); }
  const res = UrlFetchApp.fetch('https://api.paystack.co' + path, opts);
  try { return JSON.parse(res.getContentText()); } catch (e) { return { status: false, message: 'Bad reply from Paystack' }; }
}

function token_(len) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

/** The website must show both the booking code and its receipt key to see a booking. */
function keyOk_(ref, k) {
  const f = findRow_(String(ref || '').trim().toUpperCase());
  return !!(f && k && String(f.v[C['Receipt key'] - 1]) === String(k));
}

function notFound_() { return { ok: false, error: 'Booking not found' }; }

function findRow_(ref) {
  if (!/^[A-Z]{2}-[A-Z]{6}\d{3}(-\d+)?$/.test(ref)) return null;
  return findBy_('Booking code', ref);
}

function findBy_(colName, value) {
  if (!value) return null;
  const sh = sheet_();
  const hit = sh.getRange(2, C[colName], Math.max(sh.getLastRow() - 1, 1), 1)
    .createTextFinder(String(value)).matchEntireCell(true).findNext();
  if (!hit) return null;
  const r = hit.getRow();
  return { sh, r, v: sh.getRange(r, 1, 1, COLS.length).getValues()[0] };
}

function sheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(TAB);
  if (!sh) throw new Error('The Bookings tab is missing. Run setup first.');
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
