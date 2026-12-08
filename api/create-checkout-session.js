const Stripe = require('stripe');
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if(req.method !== 'POST') {res.setHeader('Allow','POST');return res.status(405).json({error:'POST required'});}
  // Preview only: no PMS reservation or fulfillment is performed.
  if(process.env.ENABLE_STRIPE_SAMPLE !== 'true' || process.env.PAYMENT_MODE !== 'test' || !/^sk_test_/.test(process.env.STRIPE_SECRET_KEY || '')) return res.status(503).json({error:'Test checkout disabled'});
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  try {
    const session = await stripe.checkout.sessions.create({
      ui_mode:'hosted_page',
      mode:'payment',
      billing_address_collection:'auto',
      phone_number_collection:{enabled:false},
      automatic_tax:{enabled:false},
      allow_promotion_codes:false,
      submit_type:'auto',
      integration_identifier:'hosted_web_0001',
      origin_context:'web',
      success_url:'https://example.com/success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url:'https://example.com/cancel',
      line_items:[{price:'price_...',quantity:1}]
    });
    return res.status(200).json({url:session.url});
  } catch {return res.status(502).json({error:'Checkout unavailable'});}
};
