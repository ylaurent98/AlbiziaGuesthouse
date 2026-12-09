const {getBookings}=require('./read.cjs');
function prepareRequest(reservationId,amountMinor){
 if(!/^\d+$/.test(String(reservationId))||!Number.isSafeInteger(amountMinor)||amountMinor<=0)throw new Error('Invalid payment');
 return {actiune:'platit',id_rezervare:String(reservationId),suma:(amountMinor/100).toFixed(2),tip_plata:'card'};
}
async function dryRun(q){
 if(process.env.PAYMENT_MODE!=='test')throw new Error('Dry run disabled');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database unavailable');
 if(!/^\d+$/.test(String(q.reservationId)))throw new Error('Invalid reservation');
 async function read(table,params){
 const url=new URL('/rest/v1/'+table,SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const res=await fetch(url,{headers:{apikey:SUPABASE_SECRET_KEY},signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw new Error('Ledger unavailable');return res.json();
 }
 const allocations=await read('payment_allocations',{reservation_id:'eq.'+q.reservationId,environment:'eq.sandbox',state:'eq.confirmed',select:'order_id,amount_minor',limit:'2'});
 const candidates=q.orderId?allocations.filter(a=>a.order_id===q.orderId):allocations;
 if(candidates.length!==1)throw new Error('Select one confirmed allocation');
 const a=candidates[0];
 const rows=await read('booking_payments',{order_id:'eq.'+a.order_id,environment:'eq.sandbox',payment_state:'eq.confirmed',provider:'eq.stripe',payment_purpose:'eq.installment',select:'order_id,amount_minor,currency,provider_payment_id,pms_state'});
 if(rows.length!==1||rows[0].amount_minor!==a.amount_minor||rows[0].currency!=='RON'||!rows[0].provider_payment_id||rows[0].pms_state!=='pending')throw new Error('Payment requires review');
 const matches=(await getBookings(q)).filter(x=>x.reservationId===String(q.reservationId));
 if(matches.length!==1)throw new Error('Booking not uniquely found');
 const booking=matches[0];
 if(!booking.detailsMatch||booking.status!=='Rezervare confirmata'||a.amount_minor>booking.balanceMinor)throw new Error('Booking requires review');
 return {dryRun:true,environment:'sandbox',orderId:a.order_id,request:prepareRequest(booking.reservationId,a.amount_minor),beforePaidMinor:booking.paidMinor,expectedPaidMinor:booking.paidMinor+a.amount_minor,beforeBalanceMinor:booking.balanceMinor,expectedBalanceMinor:booking.balanceMinor-a.amount_minor,pmsWritePerformed:false};
}
module.exports={prepareRequest,dryRun};
