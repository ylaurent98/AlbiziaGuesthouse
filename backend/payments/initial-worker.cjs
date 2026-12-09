async function initialWorker(){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_PAYMENT_FIRST!=='true')return {disabled:true};
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 const u=new URL('/rest/v1/initial_booking_intents',SUPABASE_URL);
 if(u.protocol!=='https:'||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 u.searchParams.set('environment','eq.live');u.searchParams.set('state','eq.paid');u.searchParams.set('fulfillment_state','in.(awaiting_payment,review,refund_required)');u.searchParams.set('select','order_id,fulfillment_state');u.searchParams.set('order','fulfillment_checked_at.asc.nullsfirst,created_at.asc');u.searchParams.set('limit','1');
 const headers={apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'};
 const res=await fetch(u,{headers,signal:AbortSignal.timeout(5000),redirect:'error'});if(!res.ok)throw Error('Queue unavailable');
 const rows=await res.json();if(!rows.length)return {checked:0};
 const row=rows[0],id=row.order_id;
 const touch=new URL('/rest/v1/initial_booking_intents',SUPABASE_URL);touch.searchParams.set('order_id','eq.'+id);touch.searchParams.set('environment','eq.live');touch.searchParams.set('fulfillment_state','eq.'+row.fulfillment_state);
 const marked=await fetch(touch,{method:'PATCH',headers,body:JSON.stringify({fulfillment_checked_at:new Date().toISOString()}),signal:AbortSignal.timeout(5000),redirect:'error'});if(!marked.ok)throw Error('Queue update failed');
 let result;
 if(row.fulfillment_state==='awaiting_payment')result=await require('./fulfill-initial.cjs').fulfillInitial(id);
 else if(row.fulfillment_state==='review')result=await require('./recover-paid.cjs').recoverPaid(id);
 else if(process.env.ENABLE_AUTOMATIC_REFUNDS==='true')result=await require('./refund-initial.cjs').refundInitial(id);
 else result={refundPending:true};
 return {checked:1,...result};
}
module.exports={initialWorker};
