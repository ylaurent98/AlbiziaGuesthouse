const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../backend/payments/live-expire.cjs'),'utf8');
const session={livemode:true,mode:'payment',status:'expired',payment_status:'unpaid',currency:'ron',amount_total:10000,id:'cs_live_example',metadata:{order_id:'12345678-1234-1234-1234-123456789abc'}};
function setup(env={},ok=true){
 const calls=[];const module={exports:{}};
 vm.runInNewContext(source,{module,URL,AbortSignal,process:{env:{PAYMENT_MODE:'live',ENABLE_LIVE_PAYMENT_WEBHOOK:'true',SUPABASE_URL:'https://example.invalid',SUPABASE_SECRET_KEY:'dummy',...env}},fetch:async(url,options)=>{calls.push({url:String(url),body:JSON.parse(options.body)});return {ok};}});
 return {...module.exports,calls};
}
test('live expiration binds exact order, checkout and amount',async()=>{const x=setup();await x.expireLive(session);assert.equal(x.calls.length,1);assert.deepEqual(x.calls[0].body,{p_order_id:session.metadata.order_id,p_checkout_id:session.id,p_amount_minor:10000});});
for(const [name,patch] of Object.entries({sandbox:{livemode:false},paid:{payment_status:'paid'},open:{status:'open'},currency:{currency:'eur'},amount:{amount_total:0},checkout:{id:'cs_test_example'}}))test('reject '+name,async()=>{const x=setup();await assert.rejects(x.expireLive({...session,...patch}));assert.equal(x.calls.length,0);});
test('disabled mode never calls database',async()=>{const x=setup({PAYMENT_MODE:'test'});await assert.rejects(x.expireLive(session));assert.equal(x.calls.length,0);});
test('database failure is propagated',async()=>{const x=setup({},false);await assert.rejects(x.expireLive(session));});
