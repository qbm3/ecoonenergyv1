/* Eco One settings, shared by every page (the page builder reads the prices from here too).
   ---------------------------------------------------------------
   WHATSAPP_NUMBER: international format, digits only, e.g. "2348031234567".
   LIVE_URL: the web app link of the live bookings sheet (see booking/SETUP.md). It is used
     only on ecoonenergy.com, so nothing sent from staging or a computer reaches the real sheet.
   TEST_URL: the web app link of a separate test sheet with a Paystack test key. While it is
     empty, forms everywhere except ecoonenergy.com run in test mode: they check the answers and
     show the last screen, but send nothing.
   PRICES: per vehicle, in naira. null means "ask for a quote". Keep them the same as PRICES in
     booking/Code.gs, which is what customers are actually charged. */
const CONFIG = (() => {
  const LIVE_URL = 'https://script.google.com/macros/s/AKfycbzln4iXx1y8GhObZgmv2qm99XXj3FbUtuR7TD-yA9IzBvmOre4YYKy9skjIdDlBu6O4ew/exec';
  const TEST_URL = '';
  const live = ['ecoonenergy.com', 'www.ecoonenergy.com'].includes(location.hostname);
  return {
    WHATSAPP_NUMBER: '2348165309432',
    BOOKINGS_URL: live ? LIVE_URL : TEST_URL,
    TEST_MODE: !live && !TEST_URL,
    DISCOUNT: 0.15,
    DISCOUNT_ENDS: '2027-01-31',
    PACKAGES: ['Refresh', 'Standard', 'Premium'],
    PRICES: {
      'Sedan, hatchback or coupe': { Refresh: 20000, Standard: 30000, Premium: 45000 },
      'Small SUV': { Refresh: 25000, Standard: 35000, Premium: 50000 },
      'Large SUV': { Refresh: 30000, Standard: 45000, Premium: 60000 },
      'Pickup or van': { Refresh: 35000, Standard: 50000, Premium: 70000 },
      'Bus': null,
      'Commercial truck': null,
      'Other': null,
    },
  };
})();
