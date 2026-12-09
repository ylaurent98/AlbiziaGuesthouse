async function expireLive(session){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_LIVE_PAYMENT_WEBHOOK!=='true')throw Error('Live expiration disabled');
 const id=session.metadata?.order_id;
 if(session.livemode!==true||session.mode!=='payment'||session.status!=='expired'||session.payment_status!=='unpaid'||session.currency!=='ron'||!Number.isSafeInteger(session.amount_total)||session.amount_total<=0||typeof id!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||!session.id?.startsWith('cs_live_'))throw Error('Invalid expiration');
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 const url=new URL('/rest/v1/rpc/expire_live_checkout',SUPABASE_URL);
 if(url.protocol!=='https:'||!SUPABASE_SECRET_KEY)throw Error('Database unavailable');
 const res=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_order_id:id,p_checkout_id:session.id,p_amount_minor:session.amount_total}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!res.ok)throw Error('Expiration reconciliation failed');
}
module.exports={expireLive};
