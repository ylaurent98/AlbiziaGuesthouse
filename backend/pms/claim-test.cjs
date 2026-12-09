const {dryRun}=require('./register.cjs');
async function claimTest(q){
 if(process.env.PAYMENT_MODE!=='test'||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(q.testRunId||''))throw new Error('Invalid test');
 const preview=await dryRun(q);
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 const url=new URL('/rest/v1/rpc/claim_test_pms_payment',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const res=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_order_id:preview.orderId,p_test_run_id:q.testRunId,p_before_paid_minor:preview.beforePaidMinor,p_lookup:{checkin:q.checkin,checkout:q.checkout,adults:q.adults,childAges:q.childAges||[]}}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw new Error('Claim unavailable');
 const claimed=await res.json();
 if(typeof claimed!=='boolean')throw new Error('Invalid claim response');
 return {environment:'sandbox',orderId:preview.orderId,testRunId:q.testRunId,claimed,result:claimed?'claimed':'already_claimed_or_ineligible',pmsWritePerformed:false};
}
module.exports={claimTest};
