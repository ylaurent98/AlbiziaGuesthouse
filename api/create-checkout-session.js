const Stripe = require('stripe');
const {availability}=require('../backend/5stardesk.cjs');
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if(req.method !== 'POST') {res.setHeader('Allow','POST');return res.status(405).json({error:'POST required'});}
  // Preview only: no PMS reservation or fulfillment is performed.
  if(process.env.ENABLE_STRIPE_SAMPLE !== 'true' || process.env.PAYMENT_MODE !== 'test' || !/^sk_test_/.test(process.env.STRIPE_SECRET_KEY || '')) return res.status(503).json({error:'Test checkout disabled'});
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  try {
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!body || typeof body.roomId!=='string' || typeof body.rateId!=='string') return res.status(400).json({error:'Room and rate required'});
    const quote=await availability(body);
    const room=quote.camere.find(r=>r.bookableForGuests && String(r.id_camera)===body.roomId && String(r.id_rateplan)===body.rateId);
    if(!room || !/^\d+(\.\d{1,2})?$/.test(String(room.pret_camera))) return res.status(409).json({error:'Room unavailable'});
    const amount=Math.round(Number(room.pret_camera)*100);
    if(!Number.isSafeInteger(amount)||amount<=0) return res.status(409).json({error:'Invalid price'});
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
      success_url:'https://albizia-stay.vercel.app/?session_id={CHECKOUT_SESSION_ID}',
      cancel_url:'https://albizia-stay.vercel.app/',
      line_items:[{price_data:{currency:'ron',unit_amount:amount,product_data:{name:String(room.nume_camera)}},quantity:1}]
    });
    return res.status(200).json({url:session.url,amount,currency:'ron'});
  } catch {return res.status(502).json({error:'Checkout unavailable'});}
};
