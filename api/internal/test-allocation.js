const {timingSafeEqual}=require('node:crypto');
const {status,validateAmount}=require('../../backend/pms/manage.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const secret=process.env.PMS_INTERNAL_SECRET;
 if(process.env.PAYMENT_MODE!=='test'||!secret||secret.length<32)return res.status(503).json({error:'Test disabled'});
 const a=Buffer.from(String(req.headers.authorization||'')),b=Buffer.from('Bearer '+secret);
 if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:'Unauthorized'});
 try{
 const q=typeof req.body==='string'?JSON.parse(req.body):req.body;
 const booking=await status(q.token);
 if(!booking.detailsMatch||booking.status!=='Rezervare confirmata')return res.status(409).json({error:'Booking requires review'});
 try{validateAmount(q.amountMinor,booking.balanceMinor);}catch{return res.status(400).json({error:'Invalid amount'});}
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database unavailable');
 const url=new URL('/rest/v1/rpc/allocate_test_payment',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const response=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_reservation_id:booking.reservationId,p_amount_minor:q.amountMinor,p_balance_minor:booking.balanceMinor}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!response.ok){const e=await response.json();if(e.message==='Insufficient available balance')return res.status(409).json({error:'Insufficient available balance'});throw new Error('Allocation failed');}
 return res.status(200).json({orderId:await response.json(),amountMinor:q.amountMinor,state:'held',environment:'sandbox'});
 }catch{return res.status(503).json({error:'Allocation unavailable'});}
};
