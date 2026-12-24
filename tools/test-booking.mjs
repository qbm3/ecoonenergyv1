/* Checks booking/Code.gs against a pretend sheet and a pretend Paystack. Nothing leaves this computer.
   Run: node tools/test-booking.mjs   (or: deno run -A tools/test-booking.mjs) */
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const config = new Function('location', read('assets/js/config.js') + ';return CONFIG;');
const CONFIG = config({ hostname: 'staging.example' });

/* ---------- Pretend Google services ---------- */
const D3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = n => String(n).padStart(2, '0');
function formatDate(d, _tz, f) {
  if (f === 'yyyy-MM-dd') return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
  return `${f.startsWith('EEE') ? D3[d.getDay()] + ' ' : ''}${d.getDate()} ${M3[d.getMonth()]} ${d.getFullYear()}, ${time}`;
}
const chain = extra => new Proxy(extra || {}, { get: (t, k) => (k in t ? t[k] : () => chain(t)) });

class Sheet {
  constructor(name) { this.name = name; this.rows = []; this.notes = {}; }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  getLastRow() { return this.rows.length; }
  appendRow(r) { this.rows.push(r.map(v => (typeof v !== 'string' ? v : v[0] === '=' ? (formulas.push(v), v) : v.replace(/^'/, '')))); }
  getRange(r, c, h = 1, w = 1) {
    const cell = (i, j) => (this.rows[r - 1 + i] || [])[c - 1 + j] ?? '';
    const range = {
      getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => cell(i, j))),
      setValues: v => { v.forEach((row, i) => { const t = (this.rows[r - 1 + i] ||= []); row.forEach((x, j) => { t[c - 1 + j] = x; }); }); return chain(range); },
      setValue: v => { this.rows[r - 1][c - 1] = v; return chain(range); },
      setNote: n => { this.notes[`${r},${c}`] = n; return chain(range); },
      createTextFinder: t => ({ matchEntireCell: () => ({ findNext: () => {
        for (let i = 0; i < h; i++) if (String(cell(i, 0)).toLowerCase() === t.toLowerCase()) return { getRow: () => r + i };
        return null;
      } }) }),
    };
    return chain(range);
  }
  setFrozenRows() {} setRowHeight() {} setColumnWidths() {} setColumnWidth() {} hideColumns() {} setConditionalFormatRules() {}
}

function world(edit = s => s, now = null) {
  const sheets = [new Sheet('Sheet1')];
  const paystack = { charges: {}, results: {} };
  const ss = {
    getSheets: () => sheets, getUrl: () => 'sheet',
    getSheetByName: n => sheets.find(s => s.name === n) || null,
    insertSheet: (n, at) => { const s = new Sheet(n); sheets.splice(at, 0, s); return s; },
  };
  // The script's own clock can be set, to test the day the offer ends.
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return new Date(now).getTime(); } }
  const env = {
    ...(now ? { Date: Clock } : {}),
    SpreadsheetApp: { getActive: () => ss, flush() {}, getUi() { throw new Error('no screen'); }, newDataValidation: () => chain(), newConditionalFormatRule: () => chain() },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => chain() },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getScriptTimeZone: () => 'Africa/Lagos' },
    Utilities: { formatDate },
    MailApp: { sendEmail() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'sk_test_pretend' }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
    UrlFetchApp: { fetch(url, o) {
      let out;
      if (url.endsWith('/initialize')) {
        const p = JSON.parse(o.payload);
        paystack.charges[p.reference] = p.amount;
        out = { status: true, data: { access_code: 'ac', authorization_url: 'https://pay' } };
      } else {
        const ref = decodeURIComponent(url.split('/verify/')[1]);
        out = { status: true, data: { currency: 'NGN', amount: paystack.charges[ref], status: 'abandoned', paid_at: new Date().toISOString(), ...paystack.results[ref] } };
      }
      return { getContentText: () => JSON.stringify(out) };
    } },
  };
  const api = new Function(...Object.keys(env), edit(read('booking/Code.gs')) + ';return { setup, doGet, doPost, C, checkPending };')(...Object.values(env));
  api.setup();
  const post = body => api.doPost({ postData: { contents: JSON.stringify(body) } });
  const tab = n => ss.getSheetByName(n);
  return {
    paystack, tab, post, C: api.C, get: p => api.doGet({ parameter: p }),
    book: b => post({ action: 'book', booking: { ...who, kind: 'vehicle', pkg: 'Basic', vtype: 'SUV', count: 1, ...b } }),
    quote: r => post({ action: 'quote', request: { ...who, service: 'Boat care', details: [], ...r } }),
    pay(d, result = { status: 'success' }) { paystack.results[`${d.ref}-${d.key}`] = result; return this.get({ action: 'verify', ref: d.ref, k: d.key }); },
    row(ref) { return tab('Bookings').rows.find(r => r[api.C['Booking code'] - 1] === ref); },
    cell(ref, col) { return this.row(ref)[api.C[col] - 1]; },
  };
}

/* ---------- Helpers ---------- */
const at = (days, h = 10, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); return `${formatDate(d, '', 'yyyy-MM-dd')}T${pad(h)}:${pad(m)}`; };
const who = { name: 'Test Person', whatsapp: '08030000499', email: 'test@example.com', area: 'Ikoyi', address: '1 Test Street', datetime: at(3) };
const other = { name: 'Second Tester', whatsapp: '08030000603', email: 'second@example.com' };
let bad = 0, good = 0;
const formulas = [];
const ok = (name, pass, got) => { if (pass) { good += 1; return; } bad += 1; console.log(`FAIL  ${name}${got === undefined ? '' : '\n      got ' + JSON.stringify(got)}`); };
const refused = (name, d, words) => ok(name, d.ok === false && d.error.includes(words), d);

/* ---------- Prices ---------- */
{
  const w = world(s => s.replace(/LAUNCH_DISCOUNT_ENDS = '[^']*'/, "LAUNCH_DISCOUNT_ENDS = '2999-01-01'"));
  const book = read('book.html'), care = read('care.html');
  let day = 3;
  for (const [vtype, row] of Object.entries(CONFIG.PRICES)) {
    ok(`${vtype} can be picked on the booking page`, book.includes(`<option>${vtype}</option>`));
    if (!row) { refused(`${vtype} is quote only`, w.book({ vtype, datetime: at(day += 1) }), 'quote'); continue; }
    for (const [pkg, price] of Object.entries(row)) {
      const d = w.book({ vtype, pkg, datetime: at(day += 1) });
      ok(`${vtype}, ${pkg}: full price is the page price`, d.ok && d.price === CONFIG.full(price) && d.discount / d.price >= 0.15, d);
      ok(`${vtype}, ${pkg}: the customer pays exactly the launch price`, d.amount === price && w.paystack.charges[`${d.ref}-${d.key}`] === price * 100, d);
      ok(`${vtype}, ${pkg}: both prices are on the Care page`, [price, CONFIG.full(price)].every(n => care.includes('₦' + n.toLocaleString('en-NG'))));
    }
  }
  ok('website reads the same price table', JSON.stringify(w.get({ action: 'prices' }).priceTable) === JSON.stringify(Object.fromEntries(Object.entries(CONFIG.PRICES).filter(p => p[1]))));
  const t = w.book({ datetime: at(40), price: 1, amount: 1, discount: 24999 });
  ok('a price sent by the browser is ignored', t.amount === 55000, t);
  const three = w.book({ datetime: at(41), count: 3 });
  ok('three vehicles cost three times one', three.price === 194400 && three.amount === 165000, three);
  refused('five vehicles are refused', w.book({ count: 5, datetime: at(42) }), 'fleet');
  ok('four Elite details can be booked online', w.book({ count: 4, pkg: 'Elite', datetime: at(42) }).amount === 840000);
  refused('unknown package', w.book({ pkg: 'constructor', datetime: at(42) }), 'Unknown package');
  refused('unknown vehicle', w.book({ vtype: 'constructor', datetime: at(42) }), 'quote');
}
{
  const w = world(s => s.replace(/LAUNCH_DISCOUNT_ENDS = '[^']*'/, "LAUNCH_DISCOUNT_ENDS = '2020-01-01'").replace("// 'WELCOME10': 10,", "'SAVE20': 20, 'SAVE5': 5,"));
  ok('no discount after the end date', w.book({}).amount === 64800);
  ok('a coupon works on its own', w.book({ coupon: 'save20', datetime: at(4) }).amount === 51840);
  const x = world(s => s.replace(/LAUNCH_DISCOUNT_ENDS = '[^']*'/, "LAUNCH_DISCOUNT_ENDS = '2999-01-01'").replace("// 'WELCOME10': 10,", "'SAVE20': 20, 'SAVE5': 5,"));
  ok('a bigger coupon replaces the launch discount', x.book({ coupon: 'SAVE20' }).amount === 51840);
  ok('a smaller coupon does not add to it', x.book({ coupon: 'SAVE5', datetime: at(4) }).amount === 55000);
}
{
  // The offer ends at midnight in Lagos (23:00 UTC) after 31 January 2027, on the page and in the sheet.
  const n = 45000, b = { vtype: 'Saloon, hatchback or coupe', datetime: '2027-02-20T10:00' };
  for (const [when, pays] of [['2027-01-31T22:59:59Z', 45000], ['2027-01-31T23:00:00Z', 53000]]) {
    const w = world(s => s, when);
    ok(`page price at ${when}`, CONFIG.price(n, new Date(when)) === pays);
    ok(`charged price at ${when}`, w.book(b).amount === pays, w.book(b));
    ok(`offer flag at ${when}`, w.get({ action: 'prices' }).offer === (pays === n));
  }
  const s = world(t => t.replace('const SOON = [];', "const SOON = ['Elite'];"));
  refused('a coming-soon package is refused', s.book({ pkg: 'Elite' }), 'coming soon');
}
{
  const w = world(), care = read('care.html'), book = read('book.html');
  ok('same boat prices on the page and in the sheet', JSON.stringify(w.get({ action: 'prices' }).boatTable) === JSON.stringify(CONFIG.BOAT_PRICES));
  for (const [service, row] of Object.entries(CONFIG.BOAT_PRICES)) {
    ok(`${service} can be picked`, book.includes(`<option>${service}</option>`));
    for (const [length, n] of Object.entries(row)) {
      w.quote({ details: [['Length', length], ['What does the boat need?', service]] });
      ok(`${service}, ${length}: guide price is saved and on the page`, w.tab('Quotes').rows.at(-1).some(c => String(c).includes('Guide price shown: ₦' + n.toLocaleString('en-US')))
        && care.includes('₦' + n.toLocaleString('en-US')) && care.includes('₦' + CONFIG.full(n).toLocaleString('en-US')));
    }
  }
  w.quote({ details: [['Length', 'Over 40 ft'], ['What does the boat need?', 'Deep clean']] });
  ok('no guide price over 40 ft', !w.tab('Quotes').rows.at(-1).some(c => String(c).includes('Guide price')));
}

/* ---------- Bookings, payment and receipt ---------- */
{
  const w = world();
  const d = w.book({ addons: ['Free money'] });
  ok('booking code', d.ref === 'TP-SUVIKY499', d);
  ok('van code', w.quote({ service: 'Car care', details: [['Vehicle', 'Pickup or van × 1']] }).ref === 'TP-VANIKY499');
  ok('an unknown add-on is dropped', w.cell(d.ref, 'Package') === 'Basic', w.cell(d.ref, 'Package'));
  ok('15 columns the team sees are unchanged', w.tab('Bookings').rows[0].slice(0, 15).join() === 'Full name,Automobile or marine,Vehicle type,Package,Quantity,Area,Address,Date & time,WhatsApp number,Email,Coupon,Booking code,Amount paid,Payment status,Fulfilment status');
  ok('a failed payment is not Paid', w.pay(d, { status: 'failed' }).ok === false && w.cell(d.ref, 'Payment status') === 'Failed');
  ok('too little money is not Paid', w.pay(d, { status: 'success', amount: 100 }).ok === false && w.cell(d.ref, 'Payment status') !== 'Paid');
  const r = w.pay(d);
  ok('a real payment is Paid', r.ok && r.paid && w.cell(d.ref, 'Payment status') === 'Paid', r);
  ok('receipt leaves the add-on out', r.service === 'Basic', r.service);
  ok('receipt has no phone or email', !JSON.stringify(r).includes(who.email) && !JSON.stringify(r).includes(who.whatsapp));
  ok('receipt needs its key', w.get({ action: 'receipt', ref: d.ref, k: 'nope' }).ok === false);
  for (const area of ['Ajah', 'Surulere', '']) refused(`area "${area}" refused`, w.book({ area, datetime: at(5) }), 'We only cover');
  refused('missing name', w.book({ name: '' }), 'Missing');
  refused('wrong email', w.book({ email: 'nope' }), 'email');
  refused('date in the past', w.book({ datetime: at(-2) }), 'future');
  w.book({ name: '=HYPERLINK("x")', datetime: at(8) });
  ok('an old landing page booking still works', w.book({ pkg: 'Deep Refresh', vtype: 'SUV', datetime: at(20) }).price === 80000);
  ok('the old landing page still gets its prices', w.get({ action: 'prices' }).prices['Executive Exterior'] === 30000);
}

/* ---------- Blocked days ---------- */
{
  const w = world();
  ok('two customers can book the same time', w.book({}).ok && w.book(other).ok);
  const block = at(6).slice(0, 10), [y, m, d] = block.split('-');
  w.tab('Blocked days').appendRow([new Date(+y, m - 1, +d), 'Service day']);
  refused('a blocked day is refused', w.book({ datetime: at(6) }), 'fully booked');
  refused('also for quotes', w.quote({ datetime: at(6) }), 'fully booked');
  ok('the website is told about it', w.get({ action: 'prices' }).blocked.join() === block);
}

/* ---------- Quotes and interest ---------- */
{
  const w = world();
  const col = n => w.tab('Quotes').rows[0].indexOf(n);
  const last = () => w.tab('Quotes').rows.at(-1);
  const services = ['care.html', 'book.html', 'power.html', 'business.html'].flatMap(f => [...read(f).matchAll(/data-form="quote" data-service="([^"]+)"/g)].map(m => m[1]));
  ok('four quote forms on the site', services.length === 4, services);
  const codes = { 'Boat care': 'TP-BOTIKY499', 'Event power': 'TP-PWRIKY499', 'Backup power': 'TP-PWRIKY499-2', Business: 'TP-FLTIKY499' };
  for (const service of services) {
    const d = w.quote({ service, details: [['Question', 'Answer']], equipment: [{ item: 'Floodlights', qty: 1, watts: 50 }], hours: '6' });
    ok(`${service} gets its code`, d.ref === codes[service], d);
    ok(`${service} row is complete`, last()[col('Service')] === service && last()[col('Status')] === 'New' && last()[col('Details')].includes('Question: Answer')
      && ['Name', 'WhatsApp', 'Email', 'Area', 'Address', 'Date', 'Received'].every(c => last()[col(c)]), last());
  }
  ok('a commercial truck quote', w.quote({ service: 'Car care', details: [['Vehicle', 'Commercial truck × 2']] }).ref === 'TP-TRCIKY499');
  const flag = (equipment, hours) => { w.quote({ service: 'Event power', equipment, hours }); return last()[col('Flag')]; };
  for (const [h, max] of [[6, 980], [8, 740], [10, 590], [12, 490]]) {
    ok(`${h} hours: ${max} W is fine`, flag([{ item: 'Floodlights', qty: 1, watts: max }], String(h)) === '');
    ok(`${h} hours: ${max + 1} W is flagged`, flag([{ item: 'Floodlights', qty: 1, watts: max + 1 }], String(h)).startsWith('Over the limit'));
  }
  ok('over 12 hours needs a recharge plan', flag([{ item: 'Floodlights', qty: 1, watts: 10 }], 'Over 12').includes('recharge plan'));
  ok('unknown watts are flagged', flag([{ item: 'Subwoofers', qty: 2 }], '6').includes('Ask for the watts of: Subwoofers'));
  ok('usual watts are used when empty', flag([{ item: 'Standing fans', qty: 10 }], '6').startsWith('Over the limit'));
  refused('power needs equipment', w.quote({ service: 'Event power', equipment: [], hours: '6' }), 'at least one item');
  refused('quote outside the area', w.quote({ area: 'Ajah' }), 'We only cover');
  refused('unknown service', w.quote({ service: 'toString' }), 'Unknown service');
  w.quote({ name: '=1+1', address: '=IMPORTXML("x")' });
  ok('a booking code never repeats a quote code', w.quote({ service: 'Car care', details: [['Vehicle', 'SUV × 1']] }).ref === 'TP-SUVIKY499' && w.book({}).ref === 'TP-SUVIKY499-2');

  const pages = ['sense', 'assist', 'supply', 'connect', 'membership'];
  for (const p of pages) {
    const service = read(p + '.html').match(/data-form="interest" data-service="([^"]+)"/)[1];
    const d = w.post({ action: 'interest', request: { ...who, area: 'Somewhere else in Lagos', service, details: [['Q', 'A']] } });
    const r = w.tab('Interest').rows.at(-1);
    ok(`${p} saves its own name`, d.ok && r[1] === service && service.toLowerCase() === p && r[6] === 'Q: A', r);
  }
}

/* ---------- The test sites can't reach the live sheet ---------- */
ok('staging never reaches the sheet', CONFIG.BY_WHATSAPP && CONFIG.BOOKINGS_URL === '');
ok('the live site uses the live sheet', config({ hostname: 'ecoonenergy.com' }).BOOKINGS_URL.endsWith('/exec'));

ok('nothing typed becomes a sheet formula', !formulas.length, formulas);
console.log(`${good} passed, ${bad} failed`);
if (bad) process.exit(1);
