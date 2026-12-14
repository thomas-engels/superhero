// Checkout routing: decides where the Venmo button sends the customer.
// Kept free of DOM access so it can be unit-tested — see tests/checkout-routing.test.html.

const VENMO_RECIPIENT = 'superhero_first_aid_systems';

// Every order is emailed here before the customer is sent to Venmo, so the order details
// reach us even if the Venmo note gets lost. Paste the Formspree form endpoint, e.g.
// 'https://formspree.io/f/abcdwxyz'. While it is empty, no email is sent.
const ORDER_NOTIFY_URL = 'https://formspree.io/f/myejepyq';

// Short, readable order reference shown in both the email and the Venmo note, e.g. "SH-1211-K7Q2".
function makeOrderId(date = new Date(), rand = Math.random) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I lookalikes
  let code = '';
  for (let i = 0; i < 4; i++) code += alphabet[Math.floor(rand() * alphabet.length)];
  const mmdd = String(date.getMonth() + 1).padStart(2, '0') + String(date.getDate()).padStart(2, '0');
  return 'SH-' + mmdd + '-' + code;
}

// Phones and tablets get the Venmo app deep link; everything else gets venmo.com.
function isMobileUA(userAgent) {
  return /Android|iPhone|iPad|iPod/i.test(userAgent);
}

// notify (optional): { url, fields } — the order email to send before leaving for Venmo.
function venmoCheckoutPlan(grandTotal, noteText, userAgent, notify) {
  const query  = 'recipients=' + VENMO_RECIPIENT + '&amount=' + grandTotal + '&note=' + encodeURIComponent(noteText);
  const webUrl = 'https://account.venmo.com/pay?' + query;
  const plan   = { store: { venmoWebUrl: webUrl } };
  if (notify && notify.url) plan.post = { url: notify.url, fields: notify.fields };
  if (isMobileUA(userAgent)) {
    // Open the Venmo app, then move this tab to the thank-you page.
    plan.navigate     = 'venmo://paycharge?txn=pay&' + query;
    plan.thenNavigate = 'thank-you.html';
    plan.delayMs      = 500;
  } else {
    plan.openTab  = webUrl;
    plan.navigate = 'thank-you.html';
  }
  return plan;
}

function runCheckoutPlan(plan, env) {
  // Send the order email first, synchronously within the click, so it is on its way before we navigate.
  if (plan.post) env.post(plan.post.url, plan.post.fields);
  if (plan.store) for (const key in plan.store) env.store(key, plan.store[key]);
  if (plan.openTab) env.openTab(plan.openTab);
  if (plan.navigate) env.navigate(plan.navigate);
  if (plan.thenNavigate) env.later(() => env.navigate(plan.thenNavigate), plan.delayMs);
}

const browserCheckoutEnv = {
  store:    (key, value) => sessionStorage.setItem(key, value),
  openTab:  url => window.open(url, '_blank'),
  navigate: url => { window.location.href = url; },
  later:    (fn, ms) => setTimeout(fn, ms),
  // Form-encoded (no CORS preflight) with keepalive, so the request finishes even after the page navigates away.
  post:     (url, fields) => {
    const body = new FormData();
    for (const key in fields) body.append(key, fields[key]);
    try {
      fetch(url, { method: 'POST', body, headers: { Accept: 'application/json' }, keepalive: true }).catch(() => {});
    } catch (e) { /* never block checkout on the email */ }
  },
};
