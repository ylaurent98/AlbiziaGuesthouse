const {getBookings}=require('../pms/read.cjs');
async function recoverPaid(orderId){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_PAYMENT_FIRST!=='true')throw Error('Recovery disabled');
 if(typeof orderId!=='string'||! /^[0-9a-f-]{36}$/i.test(orderId))throw Error('Invalid order');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 async function db(path,method,params,body){
 const u=new URL('/rest/v1/'+path,SUPABASE_URL);if(u.protocol!=='https:'||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 const res=await fetch(u,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Database unavailable');return res.json();
 }
 const rows=await db('initial_booking_intents','GET',{order_id:'eq.'+orderId,environment:'eq.live',fulfillment_state:'eq.review',reservation_id:'is.null'});
 if(rows.length!==1)return {recovered:false};
 const i=rows[0],q=i.lookup;
 const matches=(await getBookings(q)).filter(x=>x.reference===orderId);
 if(matches.length!==1)return {recovered:false,reason:'reference_not_unique'};
 const x=matches[0];
 if(x.checkin!==q.checkin||x.checkout!==q.checkout||x.totalMinor!==i.total_minor||!x.detailsMatch||!['Rezervare noua','Rezervare confirmata'].includes(x.status)||!/^\d+$/.test(x.reservationId))return {recovered:false,reason:'booking_mismatch'};
 const recovered=await db('rpc/recover_paid_initial','POST',{}, {p_order_id:orderId,p_reservation_id:x.reservationId});
 return {recovered,reservationId:x.reservationId,pmsWritePerformed:false};
}
module.exports={recoverPaid};
