const Stripe = require('stripe');

function stripeClient(key) {
 return new Stripe(key, {
  httpClient: Stripe.createFetchHttpClient(),
  timeout: 5000,
  maxNetworkRetries: 0,
 });
}

module.exports = {Stripe, stripeClient};
