async function request(method,query,body,allowEmpty=false){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database not configured');
 const url=new URL('/rest/v1/booking_payments'+query,SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok)throw new Error('Ledger request failed');
 const rows=await res.json();
 if(allowEmpty&&Array.isArray(rows)&&rows.length===0)return null;
 if(!Array.isArray(rows)||rows.length!==1)throw new Error('Unexpected ledger response');
 return rows[0];
}
async function createTestOrder(orderId,amount,provider,total,percentage){
 return request('POST','',{order_id:orderId,amount_minor:amount,currency:'RON',environment:'sandbox',provider,booking_total_minor:total,deposit_percentage:percentage,payment_purpose:percentage===100?'full_payment':'deposit'});
}
function orderFilter(orderId,environment){
 return '?order_id=eq.'+encodeURIComponent(orderId)+'&environment=eq.'+encodeURIComponent(environment)+'&provider=eq.stripe';
}
async function attachCheckout(orderId,checkoutId,environment='sandbox'){
 const filter=orderFilter(orderId,environment);
 return await request('PATCH',filter+'&provider_checkout_id=is.null&payment_state=eq.pending',{provider_checkout_id:checkoutId},true)
  || await request('GET',filter+'&provider_checkout_id=eq.'+encodeURIComponent(checkoutId));
}
async function recoverCheckoutBinding(session,live){
 const orderId=session.metadata?.order_id;
 const prefix=live?'cs_live_':'cs_test_';
 if(typeof orderId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
 ||typeof session.id!=='string'||!session.id.startsWith(prefix)||session.livemode!==live||session.mode!=='payment'
 ||session.currency!=='ron'||!Number.isSafeInteger(session.amount_total)||session.amount_total<=0)throw Error('Invalid checkout binding');
 return request('PATCH',orderFilter(orderId,live?'live':'sandbox')+'&provider_checkout_id=is.null&payment_state=eq.pending&currency=eq.RON&amount_minor=eq.'+session.amount_total,
 {provider_checkout_id:session.id},true);
}
module.exports={createTestOrder,attachCheckout,recoverCheckoutBinding};
