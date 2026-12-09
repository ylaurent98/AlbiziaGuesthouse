function calculateBalance(balanceMinor,pendingMinor,onlineConfirmedMinor){
 if(![balanceMinor,pendingMinor,onlineConfirmedMinor].every(Number.isSafeInteger)||pendingMinor<0||onlineConfirmedMinor<0)throw new Error('Invalid balance');
 const remaining=balanceMinor-pendingMinor-onlineConfirmedMinor;
 if(!Number.isSafeInteger(remaining))throw new Error('Invalid balance');
 return {pendingMinor,onlineConfirmedMinor,availableMinor:Math.max(0,remaining),overallocatedMinor:Math.max(0,-remaining)};
}
async function getTestBalance(reservationId,balanceMinor){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database unavailable');
 const url=new URL('/rest/v1/rpc/test_allocation_totals',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const res=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_reservation_id:reservationId}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok)throw new Error('Balance unavailable');
 const rows=await res.json();
 if(!Array.isArray(rows)||rows.length!==1||rows[0].pending_minor==null||rows[0].confirmed_minor==null)throw new Error('Invalid allocation totals');
 return calculateBalance(balanceMinor,Number(rows[0].pending_minor),Number(rows[0].confirmed_minor));
}
function testEnabled(){return process.env.PAYMENT_MODE==='test'&&process.env.ENABLE_TEST_INSTALLMENTS==='true'&&(process.env.PAYMENT_PROVIDER||'stripe')==='stripe'&&/^sk_test_/.test(process.env.STRIPE_SECRET_KEY||'');}
module.exports={calculateBalance,getTestBalance,testEnabled};
