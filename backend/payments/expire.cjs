async function releaseExpired(session){
 if(session.livemode!==false||session.mode!=='payment'||session.status!=='expired'||session.payment_status!=='unpaid'||session.currency!=='ron'||!Number.isSafeInteger(session.amount_total)||session.amount_total<=0||!session.metadata?.order_id)throw new Error('Invalid expired session');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database unavailable');
 const url=new URL('/rest/v1/rpc/release_expired_test_checkout',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const res=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_order_id:session.metadata.order_id,p_checkout_id:session.id,p_amount_minor:session.amount_total}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok)throw new Error('Expiration reconciliation failed');
}
module.exports={releaseExpired};
