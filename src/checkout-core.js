// Order pricing and Stripe Checkout parameters. Pure functions (no network, no secrets) so
// they can be unit-tested in the browser — see tests/stripe-checkout.test.html.
//
// The server prices every order itself from these tables; it never trusts a total sent by
// the browser. Keep KITS, DISCOUNTS and SHIPPING in step with basePrices / the discount
// dropdown in index.html, which only drive what the cart displays.

export const KITS = {
  standard: { name: 'Superhero Kit',          price: 159 },
  pro:      { name: 'Superhero Professional', price: 199 },
};

// Keys are the dropdown option text before the " — " in index.html.
export const DISCOUNTS = {
  'Healthcare worker':        { rate: 0.20, label: 'healthcare worker' },
  'Educator':                 { rate: 0.20, label: 'educator' },
  'Police / Law enforcement': { rate: 0.20, label: 'police / law enforcement' },
  'Military / Veteran':       { rate: 0.20, label: 'military / veteran' },
  'Search & Rescue':          { rate: 0.20, label: 'SAR' },
  'Outdoor guide':            { rate: 0.20, label: 'outdoor guide' },
  'Other':                    { rate: 0.20, label: 'other' },
  'CPR certified':            { rate: 0.10, label: 'CPR certification' },
};

export const SHIPPING = 20;
export const MAX_QTY_PER_KIT = 10;

// body: { items: { standard: n, pro: n }, discount: <DISCOUNTS key> | null }
export function priceOrder(body) {
  const items = (body && body.items) || {};
  for (const tier of Object.keys(items)) {
    if (!KITS[tier]) throw new Error('Unknown kit: ' + tier);
  }
  let discount = null;
  if (body && body.discount) {
    const d = DISCOUNTS[body.discount];
    if (!d) throw new Error('Unknown discount');
    discount = { key: body.discount, rate: d.rate, label: d.label };
  }
  const lines = [];
  for (const tier of Object.keys(KITS)) {
    const qty = items[tier] === undefined ? 0 : items[tier];
    if (!Number.isInteger(qty) || qty < 0 || qty > MAX_QTY_PER_KIT) {
      throw new Error('Quantity must be a whole number from 0 to ' + MAX_QTY_PER_KIT);
    }
    if (qty === 0) continue;
    const base = KITS[tier].price;
    const unit = discount ? Math.round(base * (1 - discount.rate)) : base;
    lines.push({ tier, name: KITS[tier].name, qty, unit });
  }
  if (lines.length === 0) throw new Error('Your cart is empty');
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  return { lines, discount, subtotal, shipping: SHIPPING, total: subtotal + SHIPPING };
}

// Short, readable order reference, e.g. "SH-1214-K7Q2".
export function makeOrderId(date = new Date(), rand = Math.random) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I lookalikes
  let code = '';
  for (let i = 0; i < 4; i++) code += alphabet[Math.floor(rand() * alphabet.length)];
  const mmdd = String(date.getMonth() + 1).padStart(2, '0') + String(date.getDate()).padStart(2, '0');
  return 'SH-' + mmdd + '-' + code;
}

// Form fields for POST https://api.stripe.com/v1/checkout/sessions, as [key, value] pairs.
export function stripeSessionParams(order, { origin, orderId }) {
  const p = [];
  const add = (k, v) => p.push([k, String(v)]);
  const itemSummary = order.lines.map(l => l.qty + 'x ' + l.name).join(', ');
  const discountText = order.discount
    ? Math.round(order.discount.rate * 100) + '% ' + order.discount.label + ' discount'
    : 'None';

  add('mode', 'payment');
  order.lines.forEach((l, i) => {
    add(`line_items[${i}][quantity]`, l.qty);
    add(`line_items[${i}][price_data][currency]`, 'usd');
    add(`line_items[${i}][price_data][unit_amount]`, l.unit * 100);
    add(`line_items[${i}][price_data][product_data][name]`, l.name);
    if (order.discount) add(`line_items[${i}][price_data][product_data][description]`, 'Includes ' + discountText);
  });

  add('shipping_address_collection[allowed_countries][0]', 'US');
  add('shipping_options[0][shipping_rate_data][type]', 'fixed_amount');
  add('shipping_options[0][shipping_rate_data][fixed_amount][amount]', order.shipping * 100);
  add('shipping_options[0][shipping_rate_data][fixed_amount][currency]', 'usd');
  add('shipping_options[0][shipping_rate_data][display_name]', 'Flat-rate shipping');
  add('phone_number_collection[enabled]', 'true');

  // Professional kits need proof of training; ask for it on the checkout page.
  if (order.lines.some(l => l.tier === 'pro')) {
    add('custom_fields[0][key]', 'training');
    add('custom_fields[0][label][type]', 'custom');
    add('custom_fields[0][label][custom]', 'Your training (WFR, WAFA, EMT, etc.)');
    add('custom_fields[0][type]', 'text');
  }

  add('custom_text[shipping_address][message]', 'PO boxes welcome. Every kit is handbuilt to order.');
  add('custom_text[submit][message]', 'By paying, you confirm you agreed to the Superhero First Aid Systems disclaimer and terms of use.');

  add('client_reference_id', orderId);
  for (const prefix of ['metadata', 'payment_intent_data[metadata]']) {
    add(`${prefix}[order_id]`, orderId);
    add(`${prefix}[items]`, itemSummary);
    add(`${prefix}[discount]`, discountText);
    add(`${prefix}[terms_agreed]`, 'yes (checkbox on website)');
  }
  add('payment_intent_data[description]', orderId + ': ' + itemSummary);

  add('success_url', origin + '/thank-you?session_id={CHECKOUT_SESSION_ID}');
  add('cancel_url', origin + '/?checkout=cancelled#pricing-cards');
  return p;
}
