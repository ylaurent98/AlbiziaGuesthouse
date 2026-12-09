const {registerLive}=require('../pms/register-live.cjs');
async function dispatchLive(){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_PMS_PAYMENT_WRITES!=='true'||process.env.ENABLE_AUTOMATIC_PMS_DISPATCH!=='true')return {enabled:false};
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 const url=new URL('/rest/v1/booking_payments',SUPABASE_URL);
 if(url.protocol!=='https:'||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 for(const [k,v] of Object.entries({environment:'eq.live',provider:'eq.stripe',payment_state:'eq.confirmed',pms_state:'eq.pending',select:'order_id',order:'confirmed_at.asc,order_id.asc',limit:'1'}))url.searchParams.set(k,v);
 const res=await fetch(url,{headers:{apikey:SUPABASE_SECRET_KEY},signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Dispatch unavailable');
 const rows=await res.json();
 if(!rows.length)return {enabled:true,checked:0};
 try{const result=await registerLive(rows[0].order_id);return {enabled:true,checked:1,...result};}
 catch{return {enabled:true,checked:1,requiresReview:true};}
}
module.exports={dispatchLive};
