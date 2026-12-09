const {status,validateAmount}=require('../../backend/pms/manage.cjs');
const {getProvider}=require('../../backend/payments/provider.cjs');
const {attachCheckout}=require('../../backend/payments/ledger.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 if(process.env.PAYMENT_MODE!=='test'||process.env.ENABLE_TEST_INSTALLMENTS!=='true'||(process.env.PAYMENT_PROVIDER||'stripe')!=='stripe'||!/^sk_test_/.test(process.env.STRIPE_SECRET_KEY||''))return res.status(503).json({error:'Test installments disabled'});
 const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
 let orderId;
 try{
 const q=typeof req.body==='string'?JSON.parse(req.body):req.body;
 const booking=await status(token);
 if(!booking.detailsMatch||booking.status!=='Rezervare confirmata')return res.status(409).json({error:'Booking requires review'});
 try{validateAmount(q.amountMinor,booking.balanceMinor);}catch{return res.status(400).json({error:'Invalid amount'});}
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database unavailable');
 const url=new URL('/rest/v1/rpc/allocate_test_checkout',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const response=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_reservation_id:booking.reservationId,p_amount_minor:q.amountMinor,p_balance_minor:booking.balanceMinor}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!response.ok){const e=await response.json();if(e.message==='Insufficient available balance')return res.status(409).json({error:'Insufficient available balance'});throw new Error('Allocation failed');}
 orderId=await response.json();
 const checkout=await getProvider().createCheckout({amount:q.amountMinor,description:'TEST - Booking installment',orderId});
 await attachCheckout(orderId,checkout.checkoutId);
 return res.status(200).json({url:checkout.url,orderId,amountMinor:q.amountMinor,currency:'RON',environment:'sandbox'});
 }catch(e){if(e instanceof require('../../backend/pms/access.cjs').InvalidAccess)return res.status(401).json({error:'Invalid booking access'});return res.status(503).json({error:'Checkout unavailable; allocation may be held for review',...(orderId?{orderId}:{})});}
};
