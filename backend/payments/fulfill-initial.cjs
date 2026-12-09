const Stripe=require('stripe');
const {reservation,availability}=require('../5stardesk.cjs');
async function fulfillInitial(orderId){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_PAYMENT_FIRST!=='true'||process.env.ENABLE_LIVE_BOOKINGS!=='true')throw Error('Fulfillment disabled');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY,STRIPE_SECRET_KEY}=process.env;
 if(!/^sk_live_/.test(STRIPE_SECRET_KEY||'')||!SUPABASE_SECRET_KEY||! /^[0-9a-f-]{36}$/i.test(orderId))throw Error('Invalid configuration');
 async function db(path,method,params,body){
 const u=new URL('/rest/v1/'+path,SUPABASE_URL);if(u.protocol!=='https:')throw Error('HTTPS required');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 const res=await fetch(u,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Database unavailable');return res.json();
 }
 const filter={order_id:'eq.'+orderId,environment:'eq.live'};
 const rows=await db('booking_payments','GET',{...filter,payment_state:'eq.confirmed'});
 if(rows.length!==1)throw Error('Payment missing');
 const p=rows[0];if(p.reservation_id)return {reservationId:p.reservation_id};
 const stripe=new Stripe(STRIPE_SECRET_KEY,{timeout:5000,maxNetworkRetries:0});
 const pi=await stripe.paymentIntents.retrieve(p.provider_payment_id,{expand:['latest_charge']});
 if(!pi.livemode||pi.status!=='succeeded'||pi.amount_received!==p.amount_minor||pi.currency!=='ron'||!pi.latest_charge||pi.latest_charge.amount_refunded!==0||pi.latest_charge.disputed!==false)throw Error('Payment verification failed');
 const claims=await db('rpc/claim_paid_initial','POST',{}, {p_order_id:orderId});
 if(claims.length!==1)return {pendingReview:true};
 const i=claims[0],q={...i.lookup,...i.guest_details};
 async function mark(state){const rows=await db('initial_booking_intents','PATCH',{...filter,fulfillment_state:'eq.creating'},{fulfillment_state:state});if(rows.length!==1)throw Error('Fulfillment state conflict');}
 try{
 const quote=await availability(q);
 const room=quote.camere.find(x=>x.bookableForGuests&&String(x.id_camera)===q.roomId&&String(x.id_rateplan)===q.rateId&&Number(x.pret_camera)===Number(q.expectedPrice));
 if(!room){await mark('refund_required');return {refundRequired:true};}
 const booking=await reservation(q,orderId);
 const rid=Number(booking.reservationId);
 if(!Number.isSafeInteger(rid)||rid<=0)throw Error('Uncertain reservation');
 if(await db('rpc/bind_paid_initial','POST',{}, {p_order_id:orderId,p_reservation_id:rid})!==true)throw Error('Binding conflict');
 return {reservationId:rid};
 }catch(e){await mark('review');return {pendingReview:true};}
}
module.exports={fulfillInitial};
