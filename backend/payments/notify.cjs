const {issue}=require('../pms/access.cjs');
async function notify(orderId){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_BOOKING_EMAILS!=='true')return {disabled:true};
 const {SUPABASE_URL,SUPABASE_SECRET_KEY,RESEND_API_KEY,BOOKING_EMAIL_FROM,PUBLIC_SITE_URL}=process.env;
 const site=new URL(PUBLIC_SITE_URL);if(site.protocol!=='https:'||!RESEND_API_KEY||!BOOKING_EMAIL_FROM||!SUPABASE_SECRET_KEY)throw Error('Email configuration missing');
 async function db(path,method,params,body){
 const u=new URL('/rest/v1/'+path,SUPABASE_URL);if(u.protocol!=='https:')throw Error('HTTPS required');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 const res=await fetch(u,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(body),signal:AbortSignal.timeout(5000),redirect:'error'});if(!res.ok)throw Error('Database unavailable');return res.json();
 }
 const rows=await db('rpc/claim_booking_confirmation','POST',{}, {p_order_id:orderId});if(rows.length!==1)return {claimed:false};
 const i=rows[0];let state='review',messageId;
 try{
 const access=await issue({reservationId:String(i.reservation_id),checkout:i.lookup.checkout},i.lookup);
 const link=new URL('/',site);link.hash='manage-booking='+access.token;
 const text=['Your Albizia booking is confirmed.','Reservation: '+i.reservation_id,'Check-in: '+i.lookup.checkin,'Check-out: '+i.lookup.checkout,'Deposit received: '+(i.deposit_minor/100).toFixed(2)+' RON','Remaining balance at confirmation: '+((i.total_minor-i.deposit_minor)/100).toFixed(2)+' RON','Manage your booking: '+link.href].join('\n');
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'booking-confirmation-'+orderId},body:JSON.stringify({from:BOOKING_EMAIL_FROM,to:[i.guest_details.email],subject:'Albizia booking confirmation',text}),signal:AbortSignal.timeout(5000),redirect:'error'});
 const data=await res.json();if(res.ok&&typeof data.id==='string'){state='sent';messageId=data.id;}
 }catch{}
 await db('initial_booking_intents','PATCH',{order_id:'eq.'+orderId,environment:'eq.live',confirmation_state:'eq.sending'},{confirmation_state:state,confirmation_message_id:messageId||null});
 return {sent:state==='sent'};
}
module.exports={notify};
