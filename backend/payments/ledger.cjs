async function request(method,query,body){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database not configured');
 const url=new URL('/rest/v1/booking_payments'+query,SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok)throw new Error('Ledger request failed');
 const rows=await res.json();
 if(!Array.isArray(rows)||rows.length!==1)throw new Error('Unexpected ledger response');
 return rows[0];
}
async function createTestOrder(orderId,amount,provider,total,percentage){
 return request('POST','',{order_id:orderId,amount_minor:amount,currency:'RON',environment:'sandbox',provider,booking_total_minor:total,deposit_percentage:percentage,payment_purpose:percentage===100?'full_payment':'deposit'});
}
async function createLiveOrder(orderId,reservationId,amount,total,percentage,lookup){
 return request('POST','',{order_id:orderId,reservation_id:reservationId,amount_minor:amount,currency:'RON',environment:'live',provider:'stripe',booking_total_minor:total,deposit_percentage:percentage,payment_purpose:percentage===100?'full_payment':'deposit',registration_lookup:lookup});
}
async function attachCheckout(orderId,checkoutId,environment='sandbox'){
 return request('PATCH','?order_id=eq.'+encodeURIComponent(orderId)+'&environment=eq.'+encodeURIComponent(environment)+'&provider_checkout_id=is.null',{provider_checkout_id:checkoutId});
}
module.exports={createTestOrder,createLiveOrder,attachCheckout};
