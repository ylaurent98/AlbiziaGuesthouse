const Stripe=require('stripe');
async function refundInitial(orderId){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_PAYMENT_FIRST!=='true'||process.env.ENABLE_AUTOMATIC_REFUNDS!=='true')throw Error('Refund disabled');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY,STRIPE_SECRET_KEY}=process.env;
 if(!/^sk_live_/.test(STRIPE_SECRET_KEY||'')||!SUPABASE_SECRET_KEY||! /^[0-9a-f-]{36}$/i.test(orderId))throw Error('Invalid configuration');
 async function db(path,method,params,body){
 const u=new URL('/rest/v1/'+path,SUPABASE_URL);if(u.protocol!=='https:')throw Error('HTTPS required');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 const res=await fetch(u,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Database unavailable');return res.json();
 }
 const filter={order_id:'eq.'+orderId,environment:'eq.live',reservation_id:'is.null'};
 const intents=await db('initial_booking_intents','GET',{...filter,fulfillment_state:'eq.refund_required'});
 const payments=await db('booking_payments','GET',{...filter,payment_state:'eq.confirmed'});
 if(intents.length!==1||payments.length!==1||intents[0].deposit_minor!==payments[0].amount_minor)throw Error('Refund not eligible');
 const p=payments[0],i=intents[0],stripe=new Stripe(STRIPE_SECRET_KEY,{timeout:5000,maxNetworkRetries:0});
 const pi=await stripe.paymentIntents.retrieve(p.provider_payment_id,{expand:['latest_charge']});
 if(!pi.livemode||pi.status!=='succeeded'||pi.amount_received!==p.amount_minor||pi.currency!=='ron'||!pi.latest_charge||pi.latest_charge.disputed!==false)throw Error('Refund verification failed');
 let refund;
 if(i.refund_id)refund=await stripe.refunds.retrieve(i.refund_id);
 else{
 const existing=await stripe.refunds.list({payment_intent:pi.id,limit:100});
 if(existing.has_more)throw Error('Refund requires review');
 const matches=existing.data.filter(x=>x.metadata?.order_id===orderId);
 if(matches.length>1)throw Error('Refund requires review');
 if(matches.length===1)refund=matches[0];
 else{if(pi.latest_charge.amount_refunded!==0||existing.data.some(x=>!['failed','canceled'].includes(x.status)))throw Error('Existing refund requires review');
 refund=await stripe.refunds.create({payment_intent:pi.id,amount:p.amount_minor,metadata:{order_id:orderId}},{idempotencyKey:'initial-refund-'+orderId});}
 }
 if(refund.payment_intent!==pi.id||refund.amount!==p.amount_minor||refund.currency!=='ron'||refund.metadata?.order_id!==orderId)throw Error('Refund mismatch');
 const updated=await db('initial_booking_intents','PATCH',{...filter,fulfillment_state:'eq.refund_required'},{refund_id:refund.id,...(refund.status==='succeeded'?{fulfillment_state:'refunded'}:{})});
 return {refunded:refund.status==='succeeded',status:refund.status,updated:updated.length===1};
}
module.exports={refundInitial};
