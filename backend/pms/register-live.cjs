const {stripeClient}=require('../payments/stripe-client.cjs');
const {getBookings}=require('./read.cjs');
const {prepareRequest}=require('./register.cjs');
async function registerLive(orderId,lookup){
 const {PAYMENT_MODE,ENABLE_PMS_PAYMENT_WRITES,STRIPE_SECRET_KEY,SUPABASE_URL,SUPABASE_SECRET_KEY,FIVESTARDESK_T:t,FIVESTARDESK_T1:t1}=process.env;
 if(PAYMENT_MODE!=='live'||ENABLE_PMS_PAYMENT_WRITES!=='true'||!/^sk_live_/.test(STRIPE_SECRET_KEY||''))throw new Error('Live PMS writes disabled');
 if(!t||!t1||!SUPABASE_URL||!SUPABASE_SECRET_KEY||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId))throw new Error('Invalid configuration or order');
 async function db(path,method,params,body){
 const url=new URL('/rest/v1/'+path,SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw new Error('Ledger unavailable');return res.json();
 }
 const rows=await db('booking_payments','GET',{order_id:'eq.'+orderId,environment:'eq.live',provider:'eq.stripe',payment_state:'eq.confirmed',pms_state:'eq.pending',select:'*'});
 if(rows.length!==1)throw new Error('Payment not eligible');
 const row=rows[0];
 if(!row.reservation_id||!row.provider_payment_id||!row.provider_checkout_id||row.currency!=='RON'||!Number.isSafeInteger(row.amount_minor)||row.amount_minor<=0)throw new Error('Invalid ledger');
 const stripe=stripeClient(STRIPE_SECRET_KEY);
 const session=await stripe.checkout.sessions.retrieve(row.provider_checkout_id,{expand:['payment_intent.latest_charge']});
 const pi=session.payment_intent,charge=pi?.latest_charge;
 if(session.livemode!==true||session.mode!=='payment'||session.payment_status!=='paid'||session.metadata?.order_id!==orderId||session.amount_total!==row.amount_minor||session.currency!=='ron'||pi?.id!==row.provider_payment_id||pi.livemode!==true||pi.status!=='succeeded'||pi.amount_received!==row.amount_minor||pi.currency!=='ron'||!charge||charge.refunded!==false||charge.amount_refunded!==0||charge.disputed!==false)throw new Error('Stripe verification failed');
 lookup=row.registration_lookup;
 if(!lookup)throw Error('Trusted booking lookup missing');
 const query={checkin:lookup.checkin,checkout:lookup.checkout,adults:lookup.adults,childAges:lookup.childAges||[]};
 const matches=(await getBookings(query)).filter(x=>x.reservationId===String(row.reservation_id));
 if(matches.length!==1)throw new Error('Reservation not unique');
 const booking=matches[0];
 if(!booking.detailsMatch||booking.paidMinor<0||booking.balanceMinor<row.amount_minor||!['Rezervare noua','Rezervare confirmata'].includes(booking.status))throw new Error('Reservation requires review');
 if(['deposit','full_payment'].includes(row.payment_purpose)&&
 (booking.checkin!==lookup.checkin||booking.checkout!==lookup.checkout||booking.totalMinor!==row.booking_total_minor))
 throw new Error('Initial reservation does not match the paid quote');
 const request=prepareRequest(booking.reservationId,row.amount_minor);
 const claimed=await db('rpc/claim_pms_payment','POST',{}, {p_order_id:orderId,p_before_paid_minor:booking.paidMinor,p_lookup:query,p_payment_id:row.provider_payment_id,p_amount_minor:row.amount_minor});
 if(claimed.length!==1)return {claimed:false,pmsWritePerformed:false};
 let state='review';
 try{
 const res=await fetch('https://www.5stardesk.com/apih.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...request,t,t1}),signal:AbortSignal.timeout(12000),redirect:'error'});
 const data=await res.json();
 if(res.ok&&data?.ok==='true'&&data?.mesaj==='Succes')state='recorded';
 }catch{}
 const updated=await db('booking_payments','PATCH',{order_id:'eq.'+orderId,environment:'eq.live',pms_state:'eq.sending',pms_attempted_at:'eq.'+claimed[0].pms_attempted_at},{pms_state:state});
 if(updated.length!==1)throw new Error('Registration outcome requires review');
 return {claimed:true,pmsState:state,pmsRequestAttempted:true};
}
module.exports={registerLive};
