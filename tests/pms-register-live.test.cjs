const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../backend/pms/register-live.cjs'),'utf8');
const id='9929d5cb-65a5-46ea-b3b1-928e4bd4ee79';
const lookup={checkin:'2026-12-09',checkout:'2026-12-11',adults:2,childAges:[]};
function fixture(options={}){
 let state='pending',writes=0,paid=12000,baseline=null;
 const row={registration_lookup:lookup,reservation_id:3135069,provider_payment_id:'pi_mock',provider_checkout_id:'cs_mock',currency:'RON',amount_minor:10000};
 const session={livemode:true,mode:'payment',payment_status:'paid',metadata:{order_id:id},amount_total:10000,currency:'ron',payment_intent:{id:'pi_mock',livemode:true,status:'succeeded',amount_received:10000,currency:'ron',latest_charge:{refunded:false,amount_refunded:0,disputed:false}}};
 options.changeSession?.(session);
 const booking=()=>({reservationId:'3135069',detailsMatch:true,paidMinor:paid,balanceMinor:options.balance??40000-paid,status:'Rezervare confirmata'});
 const response=(data,ok=true)=>({ok,json:async()=>data});
 const module={exports:{}};
 const context={module,URL,AbortSignal,process:{env:{PAYMENT_MODE:options.mode||'live',ENABLE_PMS_PAYMENT_WRITES:options.disabled?'false':'true',STRIPE_SECRET_KEY:'sk_live_mock_not_real',SUPABASE_URL:'https://mock.invalid',SUPABASE_SECRET_KEY:'mock',FIVESTARDESK_T:'mock',FIVESTARDESK_T1:'mock'}},require(name){
 if(name==='../payments/stripe-client.cjs')return {stripeClient:()=>({checkout:{sessions:{retrieve:async()=>session}}})};
 if(name==='./read.cjs')return {getBookings:async()=>[booking()]};
 if(name==='./register.cjs')return {prepareRequest:(reservationId,amountMinor)=>({actiune:'platit',id_rezervare:reservationId,suma:(amountMinor/100).toFixed(2),tip_plata:'card'})};
 throw Error('Unexpected dependency');
 },fetch:async(url,req)=>{
 const u=new URL(url),body=req.body?JSON.parse(req.body):null;
 if(u.origin==='https://mock.invalid'){
 if(req.method==='GET')return response(state==='pending'&&!options.sandbox?[row]:[]);
 if(u.pathname.endsWith('/rpc/claim_pms_payment')){
 if(state!=='pending'||options.otherReview)return response([]);
 assert.equal(body.p_order_id,id);assert.equal(body.p_amount_minor,10000);
 baseline=body.p_before_paid_minor;state='sending';
 return response([{pms_attempted_at:'2026-12-09T12:00:00Z'}]);
 }
 if(req.method==='PATCH'){
 if(options.dbFailure)return response({},false);
 assert.equal(state,'sending');state=body.pms_state;return response([{}]);
 }
 }
 if(u.href==='https://www.5stardesk.com/apih.php'){
 assert.equal(state,'sending');assert.equal(baseline,12000);assert.equal(body.actiune,'platit');assert.equal(body.suma,'100.00');assert.equal(body.id_rezervare,'3135069');writes++;
 if(options.reject)return response({ok:'false'});
 if(options.timeout&&!options.applied)throw Error('Timeout');
 paid+=10000;
 if(options.timeout)throw Error('Lost response');
 return response({ok:'true',mesaj:'Succes'});
 }
 throw Error('Unexpected URL');
 }};
 vm.runInNewContext(source,context);
 return {run:()=>module.exports.registerLive(id,lookup),inspect:()=>({state,writes,paid,baseline}),booking};
}
test('successful registration',async()=>{const f=fixture();assert.equal((await f.run()).pmsState,'recorded');assert.equal(f.inspect().writes,1);});
test('concurrent duplicate claims',async()=>{const f=fixture();const results=await Promise.all([f.run(),f.run()]);assert.equal(results.filter(x=>x.claimed).length,1);assert.equal(f.inspect().writes,1);});
test('timeout before application',async()=>{const f=fixture({timeout:true});assert.equal((await f.run()).pmsState,'review');assert.equal(f.inspect().paid,12000);await assert.rejects(f.run());assert.equal(f.inspect().writes,1);});
test('rejected PMS request',async()=>{const f=fixture({reject:true});assert.equal((await f.run()).pmsState,'review');});
test('lost response after application and reconciliation classification',async()=>{const f=fixture({timeout:true,applied:true});assert.equal((await f.run()).pmsState,'review');const {classify}=require('../backend/pms/reconcile.cjs');assert.equal(classify(f.inspect().baseline,10000,f.booking()),'matching_increase');await assert.rejects(f.run());assert.equal(f.inspect().writes,1);});
test('database failure after PMS success',async()=>{const f=fixture({dbFailure:true});await assert.rejects(f.run());assert.equal(f.inspect().state,'sending');assert.equal(f.inspect().paid,22000);await assert.rejects(f.run());assert.equal(f.inspect().writes,1);});
for(const [name,opts] of [['test mode',{mode:'test'}],['disabled writes',{disabled:true}],['sandbox ledger',{sandbox:true}],['amount mismatch',{changeSession:s=>s.amount_total=999}],['refund',{changeSession:s=>s.payment_intent.latest_charge.amount_refunded=100}],['dispute',{changeSession:s=>s.payment_intent.latest_charge.disputed=true}],['insufficient balance',{balance:5000}]]){
 test(name+' blocks writes',async()=>{const f=fixture(opts);await assert.rejects(f.run());assert.equal(f.inspect().writes,0);});
}
test('other unresolved payment blocks claim',async()=>{const f=fixture({otherReview:true});assert.equal((await f.run()).claimed,false);assert.equal(f.inspect().writes,0);});
