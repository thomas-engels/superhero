// Checkout routing: decides where the Venmo button sends the customer.
// Kept free of DOM access so it can be unit-tested — see tests/checkout-routing.test.html.

const VENMO_RECIPIENT = 'superhero_first_aid_systems';

// Phones and tablets get the Venmo app deep link; everything else gets venmo.com.
function isMobileUA(userAgent) {
  return /Android|iPhone|iPad|iPod/i.test(userAgent);
}

function venmoCheckoutPlan(grandTotal, noteText, userAgent) {
  const query  = 'recipients=' + VENMO_RECIPIENT + '&amount=' + grandTotal + '&note=' + encodeURIComponent(noteText);
  const webUrl = 'https://account.venmo.com/pay?' + query;
  const plan   = { store: { venmoWebUrl: webUrl } };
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
};
