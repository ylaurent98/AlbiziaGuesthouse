const {verify,status}=require('../../backend/pms/manage.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
 try{verify(token);}catch{return res.status(401).json({error:'Invalid or expired booking access'});}
 try{return res.status(200).json(await status(token));}catch{return res.status(503).json({error:'Booking temporarily unavailable'});}
};
