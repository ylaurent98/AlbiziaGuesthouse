const {timingSafeEqual}=require('node:crypto');
const {issue,revoke,InvalidAccess}=require('../../backend/pms/access.cjs');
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
 if(q?.action==='revoke')return res.status(200).json({revoked:await revoke(q.linkId)});
 if(q?.action!==undefined&&q.action!=='issue')return res.status(400).json({error:'Invalid action'});
 const rows=await getBookings(q);
 const matches=rows.filter(r=>r.reservationId===String(q.reservationId));
 if(matches.length!==1)return res.status(404).json({error:'Booking not uniquely found'});
 return res.status(200).json(await issue(matches[0],q));
 }catch(e){return res.status(e instanceof InvalidAccess?400:503).json({error:'Booking access unavailable'});}
};
