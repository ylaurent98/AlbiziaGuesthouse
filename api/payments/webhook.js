const {Stripe,stripeClient}=require('../../backend/payments/stripe-client.cjs');
const {releaseExpired}=require('../../backend/payments/expire.cjs');
const {recoverCheckoutBinding}=require('../../backend/payments/ledger.cjs');
const {confirmPayment}=require('../../backend/payments/confirm.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const {STRIPE_SECRET_KEY,STRIPE_WEBHOOK_SECRET,PAYMENT_MODE}=process.env;
 const live=PAYMENT_MODE==='live'&&process.env.ENABLE_LIVE_PAYMENT_WEBHOOK==='true'&&/^sk_live_/.test(STRIPE_SECRET_KEY||'');
 const sandbox=PAYMENT_MODE==='test'&&/^sk_test_/.test(STRIPE_SECRET_KEY||'');
 if((!live&&!sandbox)||!STRIPE_WEBHOOK_SECRET)return res.status(503).json({error:'Webhook disabled'});
 const stripe=stripeClient(STRIPE_SECRET_KEY);
 let event;
 try{
  const chunks=[];let size=0;
  for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>1048576)return res.status(413).end();chunks.push(b);}
  event=await stripe.webhooks.constructEventAsync(Buffer.concat(chunks),req.headers['stripe-signature'],STRIPE_WEBHOOK_SECRET,undefined,Stripe.createSubtleCryptoProvider());
 }catch{return res.status(400).json({error:'Invalid webhook signature or body'});}
 if(event.livemode!==live)return res.status(400).json({error:'Wrong event environment'});
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired'].includes(event.type))return res.status(200).json({received:true});
 try{
  const session=await stripe.checkout.sessions.retrieve(event.data.object.id);
  if(session.livemode!==live||session.mode!=='payment')throw new Error('Invalid session');
  if(event.type==='checkout.session.expired'||session.payment_status==='paid')await recoverCheckoutBinding(session,live);
  if(event.type==='checkout.session.expired'){if(live)await require('../../backend/payments/live-expire.cjs').expireLive(session);else await releaseExpired(session);return res.status(200).json({received:true});}
  if(session.payment_status!=='paid')return res.status(200).json({received:true});
  if(live){const confirmed=await require('../../backend/payments/live-confirm.cjs').confirmLive(session);
   if(req.deferLiveFulfillment)return res.status(200).json({received:true,...(!confirmed.reservationId?{fulfillmentPending:true}:{})});
   if(!confirmed.reservationId){const fulfillment=await require('../../backend/payments/fulfill-initial.cjs').fulfillInitial(confirmed.orderId);if(fulfillment.refundRequired&&process.env.ENABLE_AUTOMATIC_REFUNDS==='true')await require('../../backend/payments/refund-initial.cjs').refundInitial(confirmed.orderId);
    if(!fulfillment.reservationId)return res.status(200).json({received:true,fulfillmentPending:true});}
   if(confirmed.pmsState==='pending'&&process.env.ENABLE_PMS_PAYMENT_WRITES==='true'&&process.env.ENABLE_AUTOMATIC_PMS_DISPATCH==='true'){
    const result=await require('../../backend/pms/register-live.cjs').registerLive(confirmed.orderId);
    if(!result.claimed)return res.status(503).json({error:'Payment registration pending'});
   }
   return res.status(200).json({received:true});}
  await confirmPayment({orderId:session.metadata?.order_id,checkoutId:session.id,paymentId:session.payment_intent,amount:session.amount_total,currency:session.currency});
  return res.status(200).json({received:true});
 }catch{return res.status(503).json({error:'Payment verification or reconciliation failed'});}
};
module.exports.config={api:{bodyParser:false}};
