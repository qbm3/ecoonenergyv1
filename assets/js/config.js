/* Eco One settings, shared by every page (the page builder reads the prices from here too).
   ---------------------------------------------------------------
   WHATSAPP_NUMBER: international format, digits only, e.g. "2348031234567".
   LIVE_URL: the web app link of the live bookings sheet (see booking/SETUP.md). It is used
     only on ecoonenergy.com, so nothing sent from staging or a computer reaches the real sheet.
   TEST_URL: the web app link of a separate test sheet with a Paystack test key.
   BY_WHATSAPP: true where there is no sheet to save to (every address except ecoonenergy.com, while
     TEST_URL is empty). Forms then open WhatsApp with the answers filled in, for the customer to send.
     Nothing is saved or charged, and the page says so.
   PRICES and BOAT_PRICES: what a customer pays during the launch offer, in naira. null means
     "ask for a quote". Keep them the same as in booking/Code.gs, which does the charging.
   SOON: packages or boat services that are not ready yet, for example ['Elite', 'Anti-fouling'].
     They show "Coming soon" and can't be booked. Keep the same list in booking/Code.gs.
   The launch offer: the full price is the launch price divided by 0.85, rounded up to the next
     ₦100, so the launch price is a true 15% off. From the day after OFFER_ENDS (Lagos time) the
     page shows and the sheet charges the full price. */
const CONFIG = (() => {
  const LIVE_URL = 'https://script.google.com/macros/s/AKfycbzln4iXx1y8GhObZgmv2qm99XXj3FbUtuR7TD-yA9IzBvmOre4YYKy9skjIdDlBu6O4ew/exec';
  const TEST_URL = '';
  const live = ['ecoonenergy.com', 'www.ecoonenergy.com'].includes(location.hostname);
  return {
    WHATSAPP_NUMBER: '2348165309432',
    BOOKINGS_URL: live ? LIVE_URL : TEST_URL,
    BY_WHATSAPP: !live && !TEST_URL,
    OFFER: true,
    OFFER_ENDS: '2027-01-31',
    full: n => Math.ceil(n / 85) * 100,
    onOffer(now = new Date()) { return this.OFFER && now <= new Date(this.OFFER_ENDS + 'T23:59:59.999+01:00'); },
    price(n, now) { return this.onOffer(now) ? n : this.full(n); },
    SOON: [],
    PACKAGES: ['Basic', 'Advanced', 'Pro', 'Elite'],
    LENGTHS: ['Up to 20 ft', '21 to 30 ft', '31 to 40 ft'],
    PRICES: {
      'Saloon, hatchback or coupe': { Basic: 45000, Advanced: 73000, Pro: 98000, Elite: 165000 },
      'SUV': { Basic: 55000, Advanced: 79000, Pro: 109000, Elite: 210000 },
      'Pickup or van': null,
      'Bus': null,
      'Commercial truck': null,
      'Other': null,
    },
    BOAT_PRICES: {
      'Routine care': { 'Up to 20 ft': 100000, '21 to 30 ft': 150000, '31 to 40 ft': 210000 },
      'Deep clean': { 'Up to 20 ft': 220000, '21 to 30 ft': 320000, '31 to 40 ft': 450000 },
      'Interior detailing': { 'Up to 20 ft': 85000, '21 to 30 ft': 125000, '31 to 40 ft': 180000 },
      'Hull cleaning and barnacle removal': { 'Up to 20 ft': 150000, '21 to 30 ft': 230000, '31 to 40 ft': 330000 },
      'Anti-fouling': { 'Up to 20 ft': 750000, '21 to 30 ft': 1100000, '31 to 40 ft': 1600000 },
      'Interior vacuuming': { 'Up to 20 ft': 35000, '21 to 30 ft': 50000, '31 to 40 ft': 70000 },
    },
    // Car rates the team applies by hand in a quote. They are shown on the site, never charged at checkout.
    FLEET_OFF: { '10 to 30 vehicles': 5000, '31 to 50 vehicles': 7000, 'More than 50 vehicles': 10000 }, // naira off each vehicle
    REPEAT_OFF: { 'Monthly': 5, '3 months': 7.5, '6 months': 10, '12 months': 12.5 }, // percent off
  };
})();
