// Cart checkout: asks our server (/api/checkout, see src/worker.js) to start a Stripe
// Checkout Session, then sends the customer to Stripe's hosted payment page.
// The server prices the order itself; we only send what's in the cart.
// Kept free of DOM access so it can be unit-tested — see tests/stripe-checkout.test.html.

async function startStripeCheckout(cart, discountKey, env) {
  const items = {};
  for (const tier in cart) if (cart[tier] > 0) items[tier] = cart[tier];
  let res, data;
  try {
    res  = await env.fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, discount: discountKey || null }),
    });
    data = await res.json();
  } catch (e) {
    return { ok: false, error: 'Could not reach checkout. Check your connection and try again.' };
  }
  if (!res.ok || !data || !data.url) {
    return { ok: false, error: (data && data.error) || 'Could not start checkout. Please try again.' };
  }
  env.store('orderId', data.orderId);
  env.navigate(data.url);
  return { ok: true };
}

const browserCheckoutEnv = {
  fetch:    (url, opts) => fetch(url, opts),
  store:    (key, value) => sessionStorage.setItem(key, value),
  navigate: url => { window.location.href = url; },
};
