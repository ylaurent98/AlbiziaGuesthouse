async function confirmPayment({orderId,checkoutId,paymentId,amount,currency}){
 if(!/^[0-9a-f-]{36}$/i.test(orderId)||!checkoutId||!paymentId||!Number.isSafeInteger(amount)||amount<=0||currency!=='ron')throw new Error('Invalid payment');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database not configured');
 const url=new URL('/rest/v1/booking_payments',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 for(const [k,v] of Object.entries({order_id:orderId,provider:'stripe',environment:'sandbox',provider_checkout_id:checkoutId,amount_minor:amount,currency:'RON'}))url.searchParams.set(k,'eq.'+v);
 const headers={apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'};
 const call=async(method,u,body)=>{const r=await fetch(u,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'});if(!r.ok)throw new Error('Ledger failure');return r.json();};
 const pending=new URL(url);pending.searchParams.set('payment_state','eq.pending');
 const updated=await call('PATCH',pending,{payment_state:'confirmed',provider_payment_id:paymentId,confirmed_at:new Date().toISOString()});
 if(updated.length===1)return;
 const existing=await call('GET',url);
 if(existing.length===1&&existing[0].payment_state==='confirmed'&&existing[0].provider_payment_id===paymentId)return;
 throw new Error('Payment reconciliation required');
}
module.exports={confirmPayment};
