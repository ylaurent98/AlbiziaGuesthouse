async function confirmLive(session){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_LIVE_PAYMENT_WEBHOOK!=='true')throw Error('Live confirmation disabled');
 const orderId=session.metadata?.order_id, paymentId=session.payment_intent;
 if(session.livemode!==true||session.mode!=='payment'||session.payment_status!=='paid'||session.currency!=='ron'||!Number.isSafeInteger(session.amount_total)||session.amount_total<=0||typeof orderId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)||typeof paymentId!=='string'||!paymentId.startsWith('pi_')||typeof session.id!=='string'||!session.id.startsWith('cs_live_'))throw Error('Invalid live session');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 const url=new URL('/rest/v1/booking_payments',SUPABASE_URL);
 if(url.protocol!=='https:')throw Error('HTTPS required');
 for(const [k,v] of Object.entries({order_id:orderId,environment:'live',provider:'stripe',provider_checkout_id:session.id,amount_minor:session.amount_total,currency:'RON'}))url.searchParams.set(k,'eq.'+v);
 async function request(method,u,body){
 const res=await fetch(u,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Ledger unavailable');return res.json();
 }
 const rows=await request('GET',url);
 if(rows.length!==1||(!rows[0].reservation_id&&!['deposit','full_payment'].includes(rows[0].payment_purpose))||!rows[0].registration_lookup)throw Error('Missing trusted booking binding');
 const pending=new URL(url);pending.searchParams.set('payment_state','eq.pending');
 const updated=await request('PATCH',pending,{payment_state:'confirmed',provider_payment_id:paymentId,confirmed_at:new Date().toISOString()});
 const row=updated.length===1?updated[0]:(await request('GET',url))[0];
 if(!row||row.payment_state!=='confirmed'||row.provider_payment_id!==paymentId)throw Error('Confirmation conflict');
 return {orderId,pmsState:row.pms_state,lookup:row.registration_lookup,reservationId:row.reservation_id};
}
module.exports={confirmLive};
