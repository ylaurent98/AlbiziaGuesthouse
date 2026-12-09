const {timingSafeEqual}=require('node:crypto');
const {issueLinkToken}=require('../../backend/pms/manage.cjs');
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
 const token=issueLinkToken({reservationId:matches[0].reservationId,checkin:q.checkin,checkout:q.checkout,adults:q.adults,childAges:q.childAges,expiresAt:Date.now()+86400000});
 return res.status(200).json({token,expiresInSeconds:86400});
 }catch{return res.status(503).json({error:'Booking access unavailable'});}
};
