/**
 * Eco One bookings: Google Apps Script for the bookings sheet.
 *
 * FIRST TIME: with "setup" selected in the function box above, click Run.
 * It builds the Bookings, Quotes, Interest and Blocked days tabs. (After that, the sheet also gets an
 * "Eco One" menu with the same Set up option.)
 *
 * What it does
 *  - Saves every car booking from the website as a row in the Bookings tab.
 *  - Saves quote requests (boats, power, fleets, big vehicles) in the Quotes tab, and
 *    "tell me when it opens" requests in the Interest tab.
 *  - Refuses days listed in the Blocked days tab, and times that clash with another booking.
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

// Price per vehicle, in naira. Keep it the same as PRICES in assets/js/config.js.
// A vehicle that is not listed here (bus, commercial truck, other) can only ask for a quote.
const PRICES = {
  'Sedan, hatchback or coupe': { Refresh: 20000, Standard: 30000, Premium: 45000 },
  'Small SUV': { Refresh: 25000, Standard: 35000, Premium: 50000 },
  'Large SUV': { Refresh: 30000, Standard: 45000, Premium: 60000 },
  'Pickup or van': { Refresh: 35000, Standard: 50000, Premium: 70000 },
};
// The packages on the first landing page. They keep that page working while this script is
// already updated. Empty this list once the new website is live: const OLD_PRICES = {};
const OLD_PRICES = {
  'Executive Exterior': 30000,
  'Premium In & Out': 55000,
  'Deep Refresh': 80000,
  'Signature Reset': 110000,
};
const ADDONS = ['Wax or sealant', 'Stain treatment']; // priced by the team, never charged online
const LAUNCH_DISCOUNT = 15;            // percent off every booking...
const LAUNCH_DISCOUNT_ENDS = '2027-01-31'; // ...until the end of this day
const COUPONS = {            // CODE: percent off. The best single discount wins; they never stack.
  // 'WELCOME10': 10,
};
const TEAM_EMAIL = '';       // optional: an email address told about every paid booking and quote request

/* ------------------------------------------------------------------ */
/* Time                                                                */
/* ------------------------------------------------------------------ */

// Minutes one vehicle can take. Used to stop two bookings from overlapping (one crew).
const MINUTES = {
  Refresh: 90, Standard: 150, Premium: 300,
  'Executive Exterior': 90, 'Premium In & Out': 150, 'Deep Refresh': 300, 'Signature Reset': 300,
};
const LONGEST_DAY = 600;     // minutes. A longer job is planned by the team first, as a quote.
const HOLD_MINUTES = 30;     // how long an unpaid booking keeps its time
// Not decided yet. When it is, for example Monday to Saturday, 8 AM to 6 PM:
// const WORKING_HOURS = { days: [1, 2, 3, 4, 5, 6], from: 8, to: 18 };  (0 is Sunday)
const WORKING_HOURS = null;

/* ------------------------------------------------------------------ */
/* Power: when to flag a request for the team                          */
/* ------------------------------------------------------------------ */

// Average load, in watts, that one battery charge can carry for that many hours.
const POWER_LIMITS = { 6: 980, 8: 740, 10: 590, 12: 490 };
// Used when the customer leaves the watts empty: the top of each item's usual range.
const USUAL_WATTS = {
  'DJ and sound system': 1000, 'Floodlights': 150, 'Standing fans': 100, 'Industrial misting fans': 350,
  'Refrigerator or freezer': 250, 'Laptop or computer': 100, 'Phone charging station': 150,
  'Water pump': 750, 'Television': 150, 'Wi-Fi router': 25, 'POS terminal': 20,
};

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

const QUOTES = 'Quotes';
const QUOTE_COLS = ['Code', 'Service', 'Name', 'WhatsApp', 'Email', 'Area', 'Address', 'Date', 'Details',
  'Flag', 'Quoted price', 'Status', 'Received'];
const QUOTE_STATUS = ['New', 'Quoted', 'Accepted', 'Paid', 'Done', 'Declined'];
const QUOTE_SERVICES = { 'Car care': '', 'Boat care': 'BOT', 'Event power': 'PWR', 'Backup power': 'PWR', 'Business': 'FLT' };

const INTEREST = 'Interest';
const INTEREST_COLS = ['Date', 'Service', 'Name', 'WhatsApp', 'Email', 'Area', 'Answer'];
const INTEREST_SERVICES = ['Sense', 'Assist', 'Supply', 'Connect', 'Membership'];

const BLOCKED = 'Blocked days';
const BLOCKED_COLS = ['Date', 'Reason'];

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

  // The other three tabs. Rows already in them stay as they are.
  const quotes = tab_(QUOTES, QUOTE_COLS);
  quotes.setColumnWidth(QUOTE_COLS.indexOf('Details') + 1, 360);
  quotes.setColumnWidth(QUOTE_COLS.indexOf('Flag') + 1, 260);
  quotes.getRange(2, QUOTE_COLS.indexOf('Quoted price') + 1, rows, 1).setNumberFormat('"₦"#,##0');
  quotes.getRange(2, QUOTE_COLS.indexOf('Status') + 1, rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(QUOTE_STATUS, true).setAllowInvalid(false).build());
  tab_(INTEREST, INTEREST_COLS);
  tab_(BLOCKED, BLOCKED_COLS).getRange(2, 1, rows, 1).setNumberFormat('d mmm yyyy');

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
    if (body.action === 'quote') return json_(quote_(body.request || {}));
    if (body.action === 'interest') return json_(interest_(body.request || {}));
    return json_({ ok: false, error: 'Unknown request' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

/* ------------------------------------------------------------------ */
/* Booking                                                             */
/* ------------------------------------------------------------------ */

const clean = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim().slice(0, 300);
const safe = s => /^[=+\-@]/.test(s) ? "'" + s : s; // stop sheet formulas being injected

/** Stops with a message the customer can act on when a contact detail is missing or wrong. */
function checkContact_(d, needed) {
  const missing = needed.filter(k => !d[k]);
  if (missing.length) throw new Error('Missing: ' + missing.join(', '));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) throw new Error('Please check the email address');
}

/** "2026-12-24T10:00" -> a Date in the script's time zone (Africa/Lagos), on a day we are open. */
function futureTime_(text) {
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) throw new Error('Please pick a date and time');
  const when = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (when.getTime() < Date.now() - 36e5) throw new Error('Please pick a date and time in the future');
  if (blockedDays_().indexOf(m[0].slice(0, 10)) >= 0) throw new Error('We are fully booked that day. Please pick another date');
  return when;
}
const showTime_ = when => Utilities.formatDate(when, Session.getScriptTimeZone(), 'EEE d MMM yyyy, h:mm a');

function book_(b) {
  const kind = b.kind === 'marine' ? 'marine' : 'vehicle';
  const d = {
    name: clean(b.name), whatsapp: clean(b.whatsapp), email: clean(b.email).toLowerCase(),
    area: clean(b.area), datetime: clean(b.datetime), address: clean(b.address),
    coupon: clean(b.coupon).toUpperCase(), pkg: clean(b.pkg), vtype: clean(b.vtype),
    boat: clean(b.boat), count: Math.round(Number(b.count) || 1),
  };
  checkContact_(d, ['name', 'whatsapp', 'email', 'datetime', 'address']);
  if (AREAS.indexOf(d.area) < 0) throw new Error('We only cover ' + AREAS.join(', '));
  if (kind === 'vehicle' && (d.count < 1 || d.count > 4)) throw new Error('For 5 or more vehicles, please ask for a fleet quote');

  const addons = (Array.isArray(b.addons) ? b.addons : []).filter(a => ADDONS.indexOf(a) >= 0);
  let price = 0, discount = 0, amount = 0, minutes = 0;
  if (kind === 'vehicle') {
    const old = own_(OLD_PRICES, d.pkg);
    const row = own_(PRICES, d.vtype);
    const unit = old || (row && own_(row, d.pkg));
    if (!unit) throw new Error(old || row ? 'Unknown package: ' + d.pkg : 'Please ask for a quote for this vehicle');
    minutes = MINUTES[d.pkg] * d.count;
    if (!old && minutes > LONGEST_DAY) throw new Error('This is more than one day of work. Please ask for a quote');
    price = unit * d.count;
    discount = Math.round(price * bestDiscount_(d.coupon));
    amount = price - discount;
  } else {
    d.count = 1;
  }

  const when = futureTime_(d.datetime);
  if (kind === 'vehicle') checkHours_(when, minutes);
  d.datetime = showTime_(when); // "Thu 24 Dec 2026, 10:00 AM"

  const key = token_(6);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let ref;
  try {
    if (kind === 'vehicle' && clash_(when, minutes, { holds: true, whatsapp: d.whatsapp, email: d.email })) {
      throw new Error('That time is already taken. Please pick another time');
    }
    ref = uniqueCode_(bookingCode_(d, kind === 'marine' ? 'BOT' : ''));
    const row = new Array(COLS.length).fill('');
    const set = (col, val) => { row[C[col] - 1] = val; };
    set('Full name', safe(d.name));
    set('Automobile or marine', kind === 'vehicle' ? 'Automobile' : 'Marine');
    set('Vehicle type', safe(kind === 'vehicle' ? d.vtype : d.boat));
    set('Package', kind === 'vehicle' ? d.pkg + (addons.length ? ' + ' + addons.join(', ') + ' (to quote)' : '') : 'Boat care (quote)');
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

/** A row's own value only, so a name like "constructor" can never count as a package. */
function own_(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined; }

/* ------------------------------------------------------------------ */
/* Days and times                                                      */
/* ------------------------------------------------------------------ */

/** Dates in the Blocked days tab, as "2026-12-24". */
function blockedDays_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(BLOCKED);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => {
    if (r[0] instanceof Date) return Utilities.formatDate(r[0], Session.getScriptTimeZone(), 'yyyy-MM-dd');
    return String(r[0]).trim().slice(0, 10);
  }).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
}

function checkHours_(when, minutes) {
  if (!WORKING_HOURS) return;
  const start = when.getHours() * 60 + when.getMinutes();
  if (WORKING_HOURS.days.indexOf(when.getDay()) < 0) throw new Error('We do not work that day. Please pick another date');
  if (start < WORKING_HOURS.from * 60 || start + minutes > WORKING_HOURS.to * 60) {
    throw new Error('That does not fit our working hours. Please pick another time');
  }
}

/** Reads the Date & time cell, so a time the team changes in the sheet counts too. */
function readTime_(cell) {
  if (cell instanceof Date) return cell;
  const m = String(cell).match(/(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4}),? (\d{1,2}):(\d{2})\s*([AP]M)/i);
  if (!m) return null;
  const month = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3;
  return new Date(+m[3], month, +m[1], (+m[4] % 12) + (/pm/i.test(m[6]) ? 12 : 0), +m[5]);
}
const packageOf_ = cell => String(cell).split(' + ')[0];

/**
 * The code of another booking at the same time, or ''. Paid bookings always count.
 * With holds, unpaid ones count for HOLD_MINUTES too, except the same customer's own.
 */
function clash_(when, minutes, opts) {
  const sh = sheet_();
  if (sh.getLastRow() < 2) return '';
  const start = when.getTime(), end = start + minutes * 6e4;
  const digits = s => String(s).replace(/\D/g, '').slice(-10);
  const hit = sh.getRange(2, 1, sh.getLastRow() - 1, COLS.length).getValues().find(v => {
    const get = col => v[C[col] - 1];
    if (get('Booking code') === opts.except || ['Done', 'Cancelled'].indexOf(get('Fulfilment status')) >= 0) return false;
    const held = opts.holds && get('Payment status') === 'Awaiting payment'
      && Date.now() - new Date(get('Created')).getTime() < HOLD_MINUTES * 6e4
      && digits(get('WhatsApp number')) !== digits(opts.whatsapp) && get('Email') !== opts.email;
    if (get('Payment status') !== 'Paid' && !held) return false;
    const from = readTime_(get('Date & time'));
    const length = own_(MINUTES, packageOf_(get('Package')));
    if (!from || !length) return false;
    return from.getTime() < end && start < from.getTime() + length * (Number(get('Quantity')) || 1) * 6e4;
  });
  return hit ? hit[C['Booking code'] - 1] : '';
}

/* ------------------------------------------------------------------ */
/* Quotes and interest                                                 */
/* ------------------------------------------------------------------ */

/** The answers as "Label: answer" lines, one below the other. */
function lines_(details) {
  return (Array.isArray(details) ? details : []).slice(0, 40)
    .filter(p => Array.isArray(p)).map(p => clean(p[0]) + ': ' + clean(p[1]));
}

function quote_(q) {
  const d = {
    service: clean(q.service), name: clean(q.name), whatsapp: clean(q.whatsapp), email: clean(q.email).toLowerCase(),
    area: clean(q.area), address: clean(q.address), datetime: clean(q.datetime),
  };
  const what = own_(QUOTE_SERVICES, d.service);
  if (what === undefined) throw new Error('Unknown service');
  checkContact_(d, ['name', 'whatsapp', 'email', 'datetime', 'address']);
  if (AREAS.indexOf(d.area) < 0) throw new Error('We only cover ' + AREAS.join(', '));
  const when = showTime_(futureTime_(d.datetime));

  const details = lines_(q.details);
  let flag = '';
  if (what === 'PWR') {
    const load = powerLoad_(q.equipment, clean(q.hours));
    details.push.apply(details, load.lines);
    flag = load.flag;
  }
  // "Vehicle: Commercial truck × 2" gives the vehicle part of the code
  const vehicle = details.filter(l => l.indexOf('Vehicle: ') === 0).map(l => l.slice(9).split(' \u00D7')[0])[0];
  d.vtype = vehicle || 'Car';

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let ref;
  try {
    ref = uniqueCode_(bookingCode_(d, what));
    tab_(QUOTES, QUOTE_COLS).appendRow([ref, d.service, safe(d.name), "'" + d.whatsapp, safe(d.email), d.area,
      safe(d.address), when, safe(details.join('\n')), flag, '', 'New', new Date()]);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  if (TEAM_EMAIL) {
    try {
      MailApp.sendEmail({ to: TEAM_EMAIL, subject: 'Quote request ' + ref + ': ' + d.service,
        body: [d.name, 'WhatsApp: ' + d.whatsapp, when, d.address + ', ' + d.area, '', details.join('\n'), flag].join('\n') });
    } catch (e) { /* the request is already saved in the sheet */ }
  }
  return { ok: true, ref };
}

/** Lists the equipment and says what the team should check before quoting. */
function powerLoad_(equipment, hours) {
  const items = (Array.isArray(equipment) ? equipment : []).slice(0, 30).map(e => ({
    item: clean(e && e.item),
    qty: Math.min(Math.max(Math.round(Number(e && e.qty)) || 1, 1), 500),
    watts: Math.min(Math.max(Number(e && e.watts) || 0, 0), 50000),
  })).filter(e => e.item);
  if (!items.length) throw new Error('Please tick at least one item you want to power');

  let total = 0;
  const unknown = [];
  const lines = items.map(e => {
    const each = e.watts || own_(USUAL_WATTS, e.item) || 0;
    if (!each) unknown.push(e.item);
    total += each * e.qty;
    return e.item + ' \u00D7 ' + e.qty + (each ? ', ' + each + ' W each' + (e.watts ? '' : ' (our estimate)') : ', watts not given');
  });
  const kw = w => (w / 1000).toFixed(2) + ' kW';
  const limit = own_(POWER_LIMITS, hours);
  const flags = [];
  if (!limit) flags.push('Over 12 hours: needs a recharge plan. Load is about ' + kw(total) + '.');
  else if (total > limit) flags.push('Over the limit: about ' + kw(total) + ' for ' + hours + ' hours. One charge carries ' + kw(limit) + '.');
  if (unknown.length) flags.push('Ask for the watts of: ' + unknown.join(', ') + '.');
  return { lines: lines, flag: flags.join(' ') };
}

function interest_(q) {
  const d = { name: clean(q.name), whatsapp: clean(q.whatsapp), email: clean(q.email).toLowerCase(), area: clean(q.area) };
  const service = clean(q.service);
  if (INTEREST_SERVICES.indexOf(service) < 0) throw new Error('Unknown service');
  checkContact_(d, ['name', 'whatsapp', 'email', 'area']);
  tab_(INTEREST, INTEREST_COLS).appendRow([new Date(), service, safe(d.name), "'" + d.whatsapp, safe(d.email),
    safe(d.area), safe(lines_(q.details).join('\n'))]);
  return { ok: true };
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
  // A payment that lands after the hold ran out can clash with a booking made in between.
  const when = readTime_(v[C['Date & time'] - 1]);
  const minutes = (own_(MINUTES, packageOf_(v[C['Package'] - 1])) || 0) * (Number(v[C['Quantity'] - 1]) || 1);
  const other = when && minutes ? clash_(when, minutes, { except: ref }) : '';
  if (other) sh.getRange(r, C['Payment status']).setNote('Same time as ' + other + '. Please agree a new time with one of the customers.');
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
    service: packageOf_(get('Package')), // add-ons are priced later, so they are not on the receipt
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
  return {
    ok: true,
    prices: OLD_PRICES, // read by the first landing page
    priceTable: PRICES,
    discount: launchDiscount_(),
    blocked: blockedDays_(),
  };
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
 * Boats are BOT, power is PWR and fleets are FLT.
 * A repeat of the same code gets -2, -3 and so on.
 */
const VEHICLE_CODES = {
  'Sedan, hatchback or coupe': 'SED', 'Small SUV': 'SUV', 'Large SUV': 'SUV', 'Pickup or van': 'VAN',
  'Bus': 'BUS', 'Commercial truck': 'TRC', 'Other': 'OTH',
  'SUV': 'SUV', 'Sedan': 'SED', 'Truck': 'TRC', // the first landing page
};
const AREA_CODES = { 'Ikoyi': 'IKY', 'Victoria Island': 'VIS', 'Lekki Phase 1': 'LEK', 'Lekki Phase 2': 'LEK' };

function bookingCode_(d, fixed) {
  const words = d.name.toUpperCase().replace(/[^A-Z\s]/g, '').split(/\s+/).filter(Boolean);
  const initials = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || 'XX').slice(0, 2).padEnd(2, 'X');
  const what = fixed || (VEHICLE_CODES[d.vtype] || d.vtype.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, 'X'));
  const area = AREA_CODES[d.area] || 'XXX';
  const digits = d.whatsapp.replace(/\D/g, '').slice(-3).padStart(3, '0');
  return initials + '-' + what + area + digits;
}

function uniqueCode_(code) {
  let n = 1, out = code;
  while (findRow_(out) || findIn_(SpreadsheetApp.getActive().getSheetByName(QUOTES), 1, out)) { n += 1; out = code + '-' + n; }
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
  const r = findIn_(sh, C[colName], value);
  return r ? { sh, r, v: sh.getRange(r, 1, 1, COLS.length).getValues()[0] } : null;
}

/** The row number where a column holds exactly this value, or 0. */
function findIn_(sh, col, value) {
  if (!sh) return 0;
  const hit = sh.getRange(2, col, Math.max(sh.getLastRow() - 1, 1), 1)
    .createTextFinder(String(value)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

/** A tab by name, made with its heading row if it is not there yet. */
function tab_(name, cols) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name, ss.getSheets().length);
  sh.getRange(1, 1, 1, cols.length).setValues([cols])
    .setFontWeight('bold').setBackground('#020502').setFontColor('#37FC4D').setVerticalAlignment('middle');
  sh.setFrozenRows(1);
  sh.setColumnWidths(1, cols.length, 150);
  return sh;
}

function sheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(TAB);
  if (!sh) throw new Error('The Bookings tab is missing. Run setup first.');
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
