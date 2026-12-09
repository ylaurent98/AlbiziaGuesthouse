const {createHash}=require('node:crypto');
const {availability,dates,occupancy,reservation}=require('../5stardesk.cjs');
const {calculateDeposit,getDepositPercentage}=require('./deposit.cjs');
const {createTestOrder,attachCheckout}=require('./ledger.cjs');
const {getProvider}=require('./provider.cjs');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validate(q){
 if(!q||typeof q.orderId!=='string'||!uuid.test(q.orderId))throw Error('Valid order ID required');
 dates(q);occupancy(q);
 for(const k of ['name','email','phone','roomId','rateId','expectedPrice'])if(typeof q[k]!=='string'||!q[k].trim()||q[k].length>200)throw Error('Invalid booking details');
 if(!/^\S+@\S+\.\S+$/.test(q.email)||!/^\d+(\.\d{1,2})?$/.test(q.expectedPrice)||q.payInFull!==undefined&&typeof q.payInFull!=='boolean')throw Error('Invalid booking details');
}
async function initial(q,live=false){
 if(live)throw Error('Live initial checkout paused pending payment-first fulfillment');
 if(live){if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_LIVE_INITIAL_CHECKOUT!=='true'||process.env.ENABLE_LIVE_BOOKINGS!=='true'||process.env.ENABLE_LIVE_PAYMENT_WEBHOOK!=='true'||!process.env.STRIPE_WEBHOOK_SECRET||!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'')||(process.env.PAYMENT_PROVIDER||'stripe')!=='stripe')throw Error('Live booking disabled');}
 else 
 if(process.env.PAYMENT_MODE!=='test'||process.env.ENABLE_STRIPE_SAMPLE!=='true'||(process.env.PAYMENT_PROVIDER||'stripe')!=='stripe'||!/^sk_test_/.test(process.env.STRIPE_SECRET_KEY||''))throw Error('Initial sandbox checkout disabled');
 validate(q);
 if(live&&(Date.parse(q.checkout)-Date.parse(q.checkin))/86400000>31)throw Error('Live booking maximum stay is 31 nights');
 const environment=live?'live':'sandbox';
 const lookup={checkin:q.checkin,checkout:q.checkout,adults:q.adults,childAges:q.childAges||[],roomId:q.roomId,rateId:q.rateId};
 const hash=createHash('sha256').update(JSON.stringify({...lookup,expectedPrice:q.expectedPrice,payInFull:q.payInFull??false,name:q.name,email:q.email,phone:q.phone})).digest('hex');
 const quote=await availability(q);
 const room=quote.camere.find(r=>r.bookableForGuests&&String(r.id_camera)===q.roomId&&String(r.id_rateplan)===q.rateId&&/^\d+(\.\d{1,2})?$/.test(String(r.pret_camera))&&Number(r.pret_camera)===Number(q.expectedPrice));
 if(!room)throw Error('Room or price changed');
 const total=Math.round(Number(room.pret_camera)*100);
 const nights=(Date.parse(q.checkout)-Date.parse(q.checkin))/86400000;
 const deposit=calculateDeposit(total,q.checkin,q.checkout,await getDepositPercentage(nights),q.payInFull??false);
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 const base=new URL('/rest/v1/initial_booking_intents',SUPABASE_URL);
 if(base.protocol!=='https:')throw Error('HTTPS required');
 async function db(method,params,body){
 const url=new URL(base);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Booking intent unavailable or already exists');const rows=await res.json();if(rows.length!==1)throw Error('Booking intent conflict');return rows[0];
 }
 await db('POST',{}, {order_id:q.orderId,environment,request_hash:hash,lookup,total_minor:total,deposit_minor:deposit.amount,deposit_percentage:deposit.percentage,state:live?'creating':'reserved'});
 let reservationId=null;
 if(live){
  const booking=await reservation(q,q.orderId);
  reservationId=Number(booking.reservationId);
  if(!Number.isSafeInteger(reservationId)||reservationId<=0)throw Error('Reservation requires review');
  await db('PATCH',{order_id:'eq.'+q.orderId,environment:'eq.live',state:'eq.creating'},{state:'reserved',reservation_id:reservationId});
  await require('./ledger.cjs').createLiveOrder(q.orderId,reservationId,deposit.amount,total,deposit.percentage,lookup);
 }else await createTestOrder(q.orderId,deposit.amount,'stripe',total,deposit.percentage);
 const session=await getProvider().createCheckout({amount:deposit.amount,description:(live?'':'TEST - ')+String(room.nume_camera)+' booking',orderId:q.orderId,live});
 await attachCheckout(q.orderId,session.checkoutId,environment);
 // A webhook may already have moved the intent to a terminal state.
 try{await db('PATCH',{order_id:'eq.'+q.orderId,environment:'eq.'+environment,state:'eq.reserved'},{state:'checkout_ready'});}catch(e){const current=await db('GET',{order_id:'eq.'+q.orderId,environment:'eq.'+environment});if(!['checkout_ready','paid','expired'].includes(current.state))throw e;}
 return {orderId:q.orderId,url:session.url,total,amount:deposit.amount,balance:deposit.balance,depositPercentage:deposit.percentage,currency:'RON',environment,reservationId,reservationSimulated:!live,pmsWritePerformed:live};
}
module.exports={initial,validate};
