const {randomUUID}=require('node:crypto');
const {createTestOrder,attachCheckout}=require('../backend/payments/ledger.cjs');
const {getProvider}=require('../backend/payments/provider.cjs');
const {availability}=require('../backend/5stardesk.cjs');
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if(req.method !== 'POST') {res.setHeader('Allow','POST');return res.status(405).json({error:'POST required'});}
  // Preview only: no PMS reservation or fulfillment is performed.
  if(process.env.ENABLE_STRIPE_SAMPLE !== 'true' || process.env.PAYMENT_MODE !== 'test') return res.status(503).json({error:'Test checkout disabled'});
  let stage='parse_request';
  try {
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!body || typeof body.roomId!=='string' || typeof body.rateId!=='string') return res.status(400).json({error:'Room and rate required'});
    stage='availability';
    const quote=await availability(body);
    const room=quote.camere.find(r=>r.bookableForGuests && String(r.id_camera)===body.roomId && String(r.id_rateplan)===body.rateId);
    if(!room || !/^\d+(\.\d{1,2})?$/.test(String(room.pret_camera))) return res.status(409).json({error:'Room unavailable'});
    const amount=Math.round(Number(room.pret_camera)*100);
    if(!Number.isSafeInteger(amount)||amount<=0) return res.status(409).json({error:'Invalid price'});
    const provider=process.env.PAYMENT_PROVIDER||'stripe';
    stage='provider_selection';
    const adapter=getProvider();
    const orderId=randomUUID();
    stage='ledger_insert';
    await createTestOrder(orderId,amount,provider);
    stage='stripe_checkout';
    const session=await adapter.createCheckout({amount,description:String(room.nume_camera),orderId});
    stage='ledger_attach';
    await attachCheckout(orderId,session.checkoutId);
    return res.status(200).json({url:session.url,orderId,amount,currency:'ron'});
  } catch(e) {console.error('Checkout failed',{stage,status:Number.isInteger(e?.status)?e.status:undefined,providerStatus:Number.isInteger(e?.statusCode)?e.statusCode:undefined});return res.status(502).json({error:'Checkout unavailable',stage});}
};
