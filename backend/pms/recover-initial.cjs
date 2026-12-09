const {getBookings}=require('./read.cjs');
async function recoverInitial(orderId){
 if(typeof orderId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId))throw Error('Invalid order');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 const url=new URL('/rest/v1/initial_booking_intents',SUPABASE_URL);
 if(url.protocol!=='https:'||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 for(const [k,v] of Object.entries({order_id:'eq.'+orderId,environment:'eq.live',state:'eq.review'}))url.searchParams.set(k,v);
 async function db(method,body){
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Intent unavailable');return res.json();
 }
 const rows=await db('GET');
 if(rows.length!==1)throw Error('Intent not eligible');
 const intent=rows[0],q=intent.lookup;
 const matches=(await getBookings(q)).filter(x=>x.reference===orderId);
 if(matches.length!==1)return {orderId,recovered:false,reason:matches.length?'ambiguous_reference':'reference_not_found',pmsWritePerformed:false};
 const booking=matches[0];
 if(booking.checkin!==q.checkin||booking.checkout!==q.checkout||booking.totalMinor!==intent.total_minor||!booking.detailsMatch||!['Rezervare noua','Rezervare confirmata'].includes(booking.status)||!/^\d+$/.test(booking.reservationId)||intent.reservation_id!=null&&String(intent.reservation_id)!==booking.reservationId)return {orderId,recovered:false,reason:'booking_mismatch',pmsWritePerformed:false};
 url.searchParams.set('reservation_id',intent.reservation_id==null?'is.null':'eq.'+intent.reservation_id);
 const updated=await db('PATCH',{reservation_id:booking.reservationId});
 return {orderId,recovered:updated.length===1,reservationId:booking.reservationId,state:'review',pmsWritePerformed:false};
}
module.exports={recoverInitial};
