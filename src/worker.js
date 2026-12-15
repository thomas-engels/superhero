// Cloudflare Worker: serves the static site, plus POST /api/checkout, which prices the
// cart on the server and creates a Stripe Checkout Session. Needs the STRIPE_SECRET_KEY
// secret (set in the Cloudflare dashboard, never in this repo).
import { priceOrder, makeOrderId, stripeSessionParams } from './checkout-core.js';
import { canonicalRedirect } from './redirects.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const redirectTo = canonicalRedirect(url, request.method);
    if (redirectTo) return Response.redirect(redirectTo, 301);
    if (url.pathname === '/api/checkout') return handleCheckout(request, env, url);
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
    return env.ASSETS.fetch(request);
  },
};

async function handleCheckout(request, env, url) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ error: 'Forbidden' }, 403);
  if (!env.STRIPE_SECRET_KEY) {
    console.error('STRIPE_SECRET_KEY is not set');
    return json({ error: 'Checkout is not available right now. Please contact us to order.' }, 500);
  }

  let order;
  try {
    order = priceOrder(await request.json());
  } catch (e) {
    return json({ error: e instanceof SyntaxError ? 'Invalid request' : e.message }, 400);
  }

  const orderId = makeOrderId();
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(stripeSessionParams(order, { origin: url.origin, orderId })),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) {
    console.error('Stripe error', res.status, data.error && data.error.message);
    return json({ error: 'Could not start checkout. Please try again, or contact us to order.' }, 502);
  }
  return json({ url: data.url, orderId });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
