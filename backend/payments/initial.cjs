const {createHash}=require('node:crypto');
const {availability,dates,occupancy}=require('../5stardesk.cjs');
const {calculateDeposit,getDepositPercentage}=require('./deposit.cjs');
const {attachCheckout}=require('./ledger.cjs');
const {getProvider}=require('./provider.cjs');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validate(q){
 if(!q||typeof q.orderId!=='string'||!uuid.test(q.orderId))throw Error('Valid order ID required');
 dates(q);occupancy(q);
 for(const k of ['name','email','phone','roomId','rateId','expectedPrice'])if(typeof q[k]!=='string'||!q[k].trim()||q[k].length>200)throw Error('Invalid booking details');
 if(!/^\S+@\S+\.\S+$/.test(q.email)||!/^\d+(\.\d{1,2})?$/.test(q.expectedPrice)||q.payInFull!==undefined&&typeof q.payInFull!=='boolean')throw Error('Invalid booking details');
}
async function initial(q,live=false,onStage=()=>{}){
 onStage('sandbox_configuration');
 if(live&&process.env.ENABLE_PAYMENT_FIRST!=='true')throw Error('Payment-first checkout disabled');
 if(live){if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_LIVE_INITIAL_CHECKOUT!=='true'||process.env.ENABLE_LIVE_BOOKINGS!=='true'||process.env.ENABLE_LIVE_PAYMENT_WEBHOOK!=='true'||!process.env.STRIPE_WEBHOOK_SECRET||!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'')||(process.env.PAYMENT_PROVIDER||'stripe')!=='stripe')throw Error('Live booking disabled');}
 else 
 if(process.env.PAYMENT_MODE!=='test'||process.env.ENABLE_STRIPE_SAMPLE!=='true'||(process.env.PAYMENT_PROVIDER||'stripe')!=='stripe'||!/^sk_test_/.test(process.env.STRIPE_SECRET_KEY||''))throw Error('Initial sandbox checkout disabled');
 onStage('booking_details');
 validate(q);
 if(live&&(Date.parse(q.checkout)-Date.parse(q.checkin))/86400000>31)throw Error('Live booking maximum stay is 31 nights');
 const environment=live?'live':'sandbox';
 const lookup={checkin:q.checkin,checkout:q.checkout,adults:q.adults,childAges:q.childAges||[],roomId:q.roomId,rateId:q.rateId};
 const hash=createHash('sha256').update(JSON.stringify({...lookup,expectedPrice:q.expectedPrice,payInFull:q.payInFull??false,name:q.name,email:q.email,phone:q.phone})).digest('hex');
 onStage('availability');
 const quote=await availability(q);
 const room=quote.camere.find(r=>r.bookableForGuests&&String(r.id_camera)===q.roomId&&String(r.id_rateplan)===q.rateId&&/^\d+(\.\d{1,2})?$/.test(String(r.pret_camera))&&Number(r.pret_camera)===Number(q.expectedPrice));
 if(!room)throw Error('Room or price changed');
 const total=Math.round(Number(room.pret_camera)*100);
 const nights=(Date.parse(q.checkout)-Date.parse(q.checkin))/86400000;
 onStage('deposit_policy');
 const deposit=calculateDeposit(total,q.checkin,q.checkout,await getDepositPercentage(nights,onStage),q.payInFull??false);
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 const base=new URL('/rest/v1/initial_booking_intents',SUPABASE_URL);
 if(base.protocol!=='https:')throw Error('HTTPS required');
 async function db(method,params,body){
 const url=new URL(base);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Booking intent unavailable or already exists');const rows=await res.json();if(rows.length!==1)throw Error('Booking intent conflict');return rows[0];
 }
 onStage('create_order');
 const begin=await fetch(new URL('/rest/v1/rpc/create_initial_checkout_order',SUPABASE_URL),{
 method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},
 body:JSON.stringify({p_order_id:q.orderId,p_environment:environment,p_request_hash:hash,p_lookup:lookup,
 p_total_minor:total,p_deposit_minor:deposit.amount,p_deposit_percentage:deposit.percentage,
 p_guest_details:live?{name:q.name,email:q.email,phone:q.phone,expectedPrice:q.expectedPrice}:null}),
 signal:AbortSignal.timeout(5000),redirect:'error'});
 if(begin.status===404)onStage('checkout_migration');
 if(!begin.ok||await begin.json()!==true)throw Error('Booking intent unavailable or already exists');
 onStage('stripe_checkout');
 const session=await getProvider().createCheckout({amount:deposit.amount,description:(live?'':'TEST - ')+String(room.nume_camera)+' booking',orderId:q.orderId,live});
 onStage('attach_checkout');
 await attachCheckout(q.orderId,session.checkoutId,environment);
 // A webhook may already have moved the intent to a terminal state.
 try{await db('PATCH',{order_id:'eq.'+q.orderId,environment:'eq.'+environment,state:live?'eq.creating':'eq.reserved'},{state:live?'creating':'checkout_ready'});}catch(e){const current=await db('GET',{order_id:'eq.'+q.orderId,environment:'eq.'+environment});if(!['checkout_ready','paid','expired'].includes(current.state))throw e;}
 return {orderId:q.orderId,url:session.url,total,amount:deposit.amount,balance:deposit.balance,depositPercentage:deposit.percentage,currency:'RON',environment,reservationId:null,reservationSimulated:!live,pmsWritePerformed:false};
}
module.exports={initial,validate};
