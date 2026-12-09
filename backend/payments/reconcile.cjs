const {stripeClient}=require('./stripe-client.cjs');
const {confirmPayment}=require('./confirm.cjs');
const {releaseExpired}=require('./expire.cjs');
const {attachCheckout}=require('./ledger.cjs');
const batchSize=2;
async function reconcile(live=false){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY,STRIPE_SECRET_KEY,PAYMENT_MODE}=process.env;
 if((live?(PAYMENT_MODE!=='live'||process.env.ENABLE_LIVE_PAYMENT_WEBHOOK!=='true'||!/^sk_live_/.test(STRIPE_SECRET_KEY||'')):(PAYMENT_MODE!=='test'||!/^sk_test_/.test(STRIPE_SECRET_KEY||'')))||!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Test reconciliation disabled');
 const stripe=stripeClient(STRIPE_SECRET_KEY);
 const url=new URL('/rest/v1/booking_payments',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 for(const [k,v] of Object.entries({select:'order_id,provider_checkout_id,amount_minor,created_at',environment:live?'eq.live':'eq.sandbox',provider:'eq.stripe',payment_state:'eq.pending',order:'stripe_checked_at.asc.nullsfirst,created_at.asc,order_id.asc',limit:String(batchSize)}))url.searchParams.set(k,v);
 const res=await fetch(url,{headers:{apikey:SUPABASE_SECRET_KEY},signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw new Error('Ledger unavailable');
 const rows=await res.json();
 const out={checked:0,confirmed:0,released:0,open:0,review:0,deferred:0};
 const deadline=Date.now()+(live?18000:35000);
 for(const row of rows){
 if(Date.now()>deadline){out.deferred=rows.length-out.checked;break;}
 out.checked++;
 try{
 const touch=new URL('/rest/v1/booking_payments',SUPABASE_URL);touch.searchParams.set('order_id','eq.'+row.order_id);touch.searchParams.set('environment',live?'eq.live':'eq.sandbox');touch.searchParams.set('payment_state','eq.pending');
 const marked=await fetch(touch,{method:'PATCH',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({stripe_checked_at:new Date().toISOString()}),signal:AbortSignal.timeout(5000),redirect:'error'});if(!marked.ok)throw Error('Queue update failed');
 let session;
 if(row.provider_checkout_id){session=await stripe.checkout.sessions.retrieve(row.provider_checkout_id);}
 else {
 // Search only a bounded creation window. Absence is never proof of failure.
 const start=Math.floor(Date.parse(row.created_at)/1000);
 const list=await stripe.checkout.sessions.list({created:{gte:start-60,lte:start+600},limit:20});
 const matches=list.data.filter(s=>s.metadata?.order_id===row.order_id);
 if(list.has_more||matches.length!==1){out.review++;continue;}
 session=matches[0];
 }
 if(session.livemode!==live||session.mode!=='payment'||session.metadata?.order_id!==row.order_id||session.amount_total!==row.amount_minor||session.currency!=='ron')throw new Error('Mismatch');
 if(!row.provider_checkout_id)await attachCheckout(row.order_id,session.id,live?'live':'sandbox');
 if(session.payment_status==='paid'){if(live)await require('./live-confirm.cjs').confirmLive(session);else await confirmPayment({orderId:row.order_id,checkoutId:session.id,paymentId:session.payment_intent,amount:session.amount_total,currency:session.currency});out.confirmed++;}
 else if(session.status==='expired'&&session.payment_status==='unpaid'){if(live)await require('./live-expire.cjs').expireLive(session);else await releaseExpired(session);out.released++;}
 else if(session.status==='open'){out.open++;}
 else {out.review++;}
 }catch{out.review++;}
 }
 const recovery=await fetch(new URL('/rest/v1/rpc/'+(live?'flag_stale_live_intents':'reconcile_initial_booking_intents'),SUPABASE_URL),{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!recovery.ok)throw new Error('Initial booking recovery unavailable');
 return {...out,batchLimitReached:rows.length===batchSize,initialIntentsRecovered:await recovery.json()};
}
module.exports={reconcile};
