const {timingSafeEqual}=require('node:crypto');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'GET required'});}
 const {CRON_SECRET,SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY}=process.env;
 const actual=Buffer.from(req.headers.authorization||'');
 const expected=Buffer.from('Bearer '+(CRON_SECRET||''));
 if(!CRON_SECRET||actual.length!==expected.length||!timingSafeEqual(actual,expected))return res.status(401).json({error:'Unauthorized'});
 if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY)return res.status(503).json({error:'Database not configured'});
 try{
  const url=new URL('/rest/v1/booking_payments?select=order_id&limit=1',SUPABASE_URL);
  if(url.protocol!=='https:')throw new Error('HTTPS required');
  const response=await fetch(url,{headers:{apikey:SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!response.ok)throw new Error('Database request failed');
  await response.json();
  return res.status(200).json({ok:true});
 }catch{return res.status(503).json({error:'Database health check failed'});}
};
