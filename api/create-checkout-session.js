const {calculateDeposit,getDepositPercentage}=require('../backend/payments/deposit.cjs');
const {randomUUID}=require('node:crypto');
const {createTestOrder,attachCheckout}=require('../backend/payments/ledger.cjs');
const {getProvider}=require('../backend/payments/provider.cjs');
const {availability}=require('../backend/5stardesk.cjs');
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if(req.method !== 'POST') {res.setHeader('Allow','POST');return res.status(405).json({error:'POST required'});}
  const live=process.env.PAYMENT_MODE==='live';
  if(live?process.env.ENABLE_LIVE_INITIAL_CHECKOUT!=='true':(process.env.ENABLE_STRIPE_SAMPLE!=='true'||process.env.PAYMENT_MODE!=='test'))return res.status(503).json({error:'Checkout disabled'});
  let stage='parse_request';
  try {
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(body?.action==='sandbox_initial_booking'){
      if(live)return res.status(403).json({error:'Sandbox checkout only'});
      stage='initial_booking';
      const booking={...body,name:'Albizia Sandbox',email:'sandbox@example.com',phone:'0700000000'};
      return res.status(200).json(await require('../backend/payments/initial.cjs').initial(booking,false,value=>{stage=value;}));
    }
    if(body?.action==='initial_booking'){stage='initial_booking';return res.status(200).json(await require('../backend/payments/initial.cjs').initial(body,live));}
    if(live)return res.status(400).json({error:'Initial booking action required'});
    if(!body || typeof body.roomId!=='string' || typeof body.rateId!=='string') return res.status(400).json({error:'Room and rate required'});
    stage='availability';
    const quote=await availability(body);
    const room=quote.camere.find(r=>r.bookableForGuests && String(r.id_camera)===body.roomId && String(r.id_rateplan)===body.rateId);
    if(!room || !/^\d+(\.\d{1,2})?$/.test(String(room.pret_camera))) return res.status(409).json({error:'Room unavailable'});
    const total=Math.round(Number(room.pret_camera)*100);
    if(!Number.isSafeInteger(total)||total<=0) return res.status(409).json({error:'Invalid price'});
    if(body.payInFull!==undefined&&typeof body.payInFull!=='boolean')return res.status(400).json({error:'Invalid payment choice'});
    stage='deposit_policy';
    const nights=(Date.parse(body.checkout)-Date.parse(body.checkin))/86400000;
    const deposit=calculateDeposit(total,body.checkin,body.checkout,await getDepositPercentage(nights),body.payInFull??false);
    const amount=deposit.amount;
    const provider=process.env.PAYMENT_PROVIDER||'stripe';
    stage='provider_selection';
    const adapter=getProvider();
    const orderId=randomUUID();
    stage='ledger_insert';
    await createTestOrder(orderId,amount,provider,total,deposit.percentage);
    stage='stripe_checkout';
    const session=await adapter.createCheckout({amount,description:String(room.nume_camera)+(deposit.percentage<100?' - '+deposit.percentage+'% deposit':' - full payment'),orderId});
    stage='ledger_attach';
    await attachCheckout(orderId,session.checkoutId);
    return res.status(200).json({url:session.url,orderId,amount,total,balance:deposit.balance,depositPercentage:deposit.percentage,currency:'ron'});
  } catch(e) {console.error('Checkout failed',{stage,status:Number.isInteger(e?.status)?e.status:undefined,providerStatus:Number.isInteger(e?.statusCode)?e.statusCode:undefined});return res.status(502).json({error:'Checkout unavailable',stage});}
};
