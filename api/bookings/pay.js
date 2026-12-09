const {status,validateAmount}=require('../../backend/pms/manage.cjs');
const {getProvider}=require('../../backend/payments/provider.cjs');
const {attachCheckout}=require('../../backend/payments/ledger.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const live=process.env.PAYMENT_MODE==='live'&&process.env.ENABLE_LIVE_INSTALLMENTS==='true'&&process.env.ENABLE_LIVE_PAYMENT_WEBHOOK==='true'&&!!process.env.STRIPE_WEBHOOK_SECRET&&(process.env.PAYMENT_PROVIDER||'stripe')==='stripe'&&/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'');
 if(!live&&(process.env.PAYMENT_MODE!=='test'||process.env.ENABLE_TEST_INSTALLMENTS!=='true'||(process.env.PAYMENT_PROVIDER||'stripe')!=='stripe'||!/^sk_test_/.test(process.env.STRIPE_SECRET_KEY||'')))return res.status(503).json({error:'Installments disabled'});
 const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
 let orderId;
 try{
 const q=typeof req.body==='string'?JSON.parse(req.body):req.body;
 const lookup=live?await require('../../backend/pms/access.cjs').resolve(token):null;
 const observedAt=new Date().toISOString();
 const booking=await status(token);
 if(!booking.detailsMatch||booking.status!=='Rezervare confirmata')return res.status(409).json({error:'Booking requires review'});
 try{validateAmount(q.amountMinor,booking.balanceMinor);}catch{return res.status(400).json({error:'Invalid amount'});}
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database unavailable');
 const url=new URL('/rest/v1/rpc/'+(live?'allocate_live_checkout':'allocate_test_checkout'),SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const response=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_reservation_id:booking.reservationId,p_amount_minor:q.amountMinor,p_balance_minor:booking.balanceMinor,...(live?{p_observed_at:observedAt,p_lookup:lookup}:{})}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!response.ok){const e=await response.json();if(e.message==='Insufficient available balance')return res.status(409).json({error:'Insufficient available balance'});throw new Error('Allocation failed');}
 orderId=await response.json();
 const checkout=await getProvider().createCheckout({amount:q.amountMinor,description:(live?'':'TEST - ')+'Booking installment',orderId,live,installment:true});
 await attachCheckout(orderId,checkout.checkoutId,live?'live':'sandbox');
 return res.status(200).json({url:checkout.url,orderId,amountMinor:q.amountMinor,currency:'RON',environment:live?'live':'sandbox'});
 }catch(e){if(e instanceof require('../../backend/pms/access.cjs').InvalidAccess)return res.status(401).json({error:'Invalid booking access'});return res.status(503).json({error:'Checkout unavailable; allocation may be held for review',...(orderId?{orderId}:{})});}
};
