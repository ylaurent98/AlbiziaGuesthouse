const {timingSafeEqual}=require('node:crypto');
const {issue}=require('../../backend/pms/access.cjs');
const {getBookings}=require('../../backend/pms/read.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const secret=process.env.PMS_INTERNAL_SECRET;
 if(!secret||secret.length<32)return res.status(503).json({error:'Disabled'});
 const a=Buffer.from(String(req.headers.authorization||'')),b=Buffer.from('Bearer '+secret);
 if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:'Unauthorized'});
 try{
 const q=typeof req.body==='string'?JSON.parse(req.body):req.body;
 const rows=await getBookings(q);
 const matches=rows.filter(r=>r.reservationId===String(q.reservationId));
 if(matches.length!==1)return res.status(404).json({error:'Booking not uniquely found'});
 return res.status(200).json(await issue(matches[0],q));
 }catch{return res.status(503).json({error:'Booking access unavailable'});}
};
