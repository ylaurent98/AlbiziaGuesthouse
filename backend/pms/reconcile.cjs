const {getBookings}=require('./read.cjs');
function classify(before,amount,booking){
 if(!booking.detailsMatch||!Number.isSafeInteger(before)||!Number.isSafeInteger(amount)||amount<=0)return 'insufficient_evidence';
 const delta=booking.paidMinor-before;
 return delta===amount?'matching_increase':delta===0?'no_increase':'different_increase';
}
async function reconcilePms(){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database unavailable');
 const base=new URL('/rest/v1/booking_payments',SUPABASE_URL);
 if(base.protocol!=='https:')throw new Error('HTTPS required');
 async function request(method,params,body){
 const url=new URL(base);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw new Error('Ledger unavailable');return res.json();
 }
 const rows=await request('GET',{select:'order_id,reservation_id,amount_minor,pms_state,pms_lookup,pms_before_paid_minor,pms_attempted_at',environment:'eq.live',payment_state:'eq.confirmed',pms_state:'in.(sending,review)',or:'(pms_attempted_at.is.null,pms_attempted_at.lt.'+new Date(Date.now()-300000).toISOString()+')',order:'pms_checked_at.asc.nullsfirst,order_id.asc',limit:'1'});
 const out={checked:0,matching:0,missing:0,other:0,errors:0};
 for(const row of rows){
 out.checked++;
 let evidence={classification:'insufficient_evidence'};
 try{
 if(row.pms_lookup&&row.reservation_id){
 const matches=(await getBookings(row.pms_lookup)).filter(x=>x.reservationId===String(row.reservation_id));
 if(matches.length===1){const booking=matches[0];evidence={classification:classify(row.pms_before_paid_minor,row.amount_minor,booking),beforePaidMinor:row.pms_before_paid_minor,observedPaidMinor:booking.paidMinor,expectedPaymentMinor:row.amount_minor,detailsMatch:booking.detailsMatch,payments:booking.payments};}
 }
 }catch{evidence={classification:'lookup_failed'};}
 const updated=await request('PATCH',{order_id:'eq.'+row.order_id,environment:'eq.live',payment_state:'eq.confirmed',pms_state:'eq.'+row.pms_state,pms_attempted_at:row.pms_attempted_at?'eq.'+row.pms_attempted_at:'is.null'},{pms_checked_at:new Date().toISOString(),pms_evidence:evidence});
 if(updated.length!==1){out.errors++;continue;}
 if(evidence.classification==='matching_increase')out.matching++;
 else if(evidence.classification==='no_increase')out.missing++;
 else if(evidence.classification==='lookup_failed')out.errors++;
 else out.other++;
 }
 return out;
}
module.exports={classify,reconcilePms};
