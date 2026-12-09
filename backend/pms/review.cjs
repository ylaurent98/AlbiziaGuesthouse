const {getBookings}=require('./read.cjs');
const {classify}=require('./reconcile.cjs');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function db(path,method,params,body){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 const url=new URL('/rest/v1/'+path,SUPABASE_URL);
 if(url.protocol!=='https:')throw Error('HTTPS required');
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Review database unavailable');
 return res.json();
}
const filter={environment:'eq.live',payment_state:'eq.confirmed',pms_state:'in.(sending,review)'};
const fields='order_id,reservation_id,amount_minor,pms_state,pms_attempted_at,pms_checked_at,pms_evidence';
async function review(q){
 if(q.action==='payment_review_list')return {payments:await db('booking_payments','GET',{...filter,select:fields,order:'pms_attempted_at.asc.nullsfirst,order_id.asc',limit:'100'})};
 if(typeof q.orderId!=='string'||!uuid.test(q.orderId))throw Error('Invalid order');
 if(q.action==='payment_review_recorded'||q.action==='payment_review_retry'){
 const retry=q.action==='payment_review_retry';
 if(retry&&(q.verifiedAbsent!==true||q.reason?.trim().length<20))throw Error('Independent absence verification required');
 if(q.verified!==true||typeof q.reason!=='string'||q.reason.trim().length<10||q.reason.length>2000||typeof q.attemptedAt!=='string'||typeof q.checkedAt!=='string'||!Number.isFinite(Date.parse(q.attemptedAt))||!Number.isFinite(Date.parse(q.checkedAt)))throw Error('Manual verification required');
 const resolved=await db(retry?'rpc/authorize_pms_retry':'rpc/resolve_pms_recorded','POST',{}, {p_order_id:q.orderId,p_attempted_at:q.attemptedAt,p_checked_at:q.checkedAt,p_reason:q.reason.trim()});
 if(typeof resolved!=='boolean')throw Error('Invalid resolution response');
 return {resolved,pmsWritePerformed:false};
 }
 if(q.action!=='payment_review_refresh')throw Error('Invalid action');
 const rows=await db('booking_payments','GET',{...filter,order_id:'eq.'+q.orderId,select:fields+',pms_lookup,pms_before_paid_minor'});
 if(rows.length!==1)throw Error('Payment not eligible');
 const row=rows[0];
 if(!row.pms_lookup||!row.pms_attempted_at||Date.parse(row.pms_attempted_at)>Date.now()-300000)throw Error('Attempt not ready for review');
 const checkedAt=new Date().toISOString();
 const matches=(await getBookings(row.pms_lookup)).filter(x=>x.reservationId===String(row.reservation_id));
 if(matches.length!==1)throw Error('Reservation not unique');
 const booking=matches[0];
 const evidence={classification:classify(row.pms_before_paid_minor,row.amount_minor,booking),beforePaidMinor:row.pms_before_paid_minor,observedPaidMinor:booking.paidMinor,expectedPaymentMinor:row.amount_minor,detailsMatch:booking.detailsMatch,payments:booking.payments};
 const updated=await db('booking_payments','PATCH',{...filter,order_id:'eq.'+q.orderId,pms_attempted_at:'eq.'+row.pms_attempted_at,pms_checked_at:row.pms_checked_at?'eq.'+row.pms_checked_at:'is.null'},{pms_checked_at:checkedAt,pms_evidence:evidence});
 if(updated.length!==1)throw Error('Review changed; refresh again');
 return {orderId:q.orderId,attemptedAt:row.pms_attempted_at,checkedAt:updated[0].pms_checked_at,evidence,pmsWritePerformed:false};
}
module.exports={review};
