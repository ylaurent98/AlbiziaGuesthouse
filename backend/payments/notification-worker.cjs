async function notificationWorker(){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_BOOKING_EMAILS!=='true')return {disabled:true};
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 const u=new URL('/rest/v1/initial_booking_intents',SUPABASE_URL);
 if(u.protocol!=='https:'||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 const headers={apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'};
 const stale=new URL(u);stale.searchParams.set('environment','eq.live');stale.searchParams.set('confirmation_state','eq.sending');stale.searchParams.set('confirmation_attempted_at','lt.'+new Date(Date.now()-300000).toISOString());
 const marked=await fetch(stale,{method:'PATCH',headers,body:JSON.stringify({confirmation_state:'review'}),signal:AbortSignal.timeout(5000),redirect:'error'});if(!marked.ok)throw Error('Notification recovery unavailable');
 const p=new URL('/rest/v1/booking_payments',SUPABASE_URL);for(const [k,v] of Object.entries({environment:'eq.live',payment_state:'eq.confirmed',pms_state:'eq.recorded',payment_purpose:'in.(deposit,full_payment)',select:'order_id',order:'confirmed_at.desc',limit:'100'}))p.searchParams.set(k,v);
 const paid=await fetch(p,{headers,signal:AbortSignal.timeout(5000),redirect:'error'});if(!paid.ok)throw Error('Payment queue unavailable');
 const ids=(await paid.json()).map(x=>x.order_id);if(!ids.length)return {checked:0};
 for(const [k,v] of Object.entries({environment:'eq.live',fulfillment_state:'eq.reserved',confirmation_state:'eq.pending',order_id:'in.('+ids.join(',')+')',select:'order_id',order:'created_at.asc',limit:'1'}))u.searchParams.set(k,v);
 const res=await fetch(u,{headers,signal:AbortSignal.timeout(5000),redirect:'error'});if(!res.ok)throw Error('Notification queue unavailable');
 const rows=await res.json();if(!rows.length)return {checked:0};
 return {checked:1,...await require('./notify.cjs').notify(rows[0].order_id)};
}
module.exports={notificationWorker};
