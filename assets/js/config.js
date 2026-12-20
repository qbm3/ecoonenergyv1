/* Eco One settings, shared by the landing page and the receipt page.
   ---------------------------------------------------------------
   Settings: fill these in before launch.
   WHATSAPP_NUMBER: international format, digits only, e.g. "2348031234567".
   BOOKINGS_URL: the web app link from the bookings sheet script (see booking/SETUP.md).
   It saves each booking to the sheet and starts the Paystack payment.
   While it is empty, "Pay" sends the booking to WhatsApp instead. */
const CONFIG = {
  WHATSAPP_NUMBER: '2348165309432',
  BOOKINGS_URL: 'https://script.google.com/macros/s/AKfycbzln4iXx1y8GhObZgmv2qm99XXj3FbUtuR7TD-yA9IzBvmOre4YYKy9skjIdDlBu6O4ew/exec',
  DISCOUNT: 0.15,
  PRICES: {
    'Executive Exterior': 30000,
    'Premium In & Out': 55000,
    'Deep Refresh': 80000,
    'Signature Reset': 110000,
  },
};

