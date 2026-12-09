const {status}=require('../../backend/pms/manage.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
 try{return res.status(200).json(await status(token));}catch(e){if(e instanceof require('../../backend/pms/access.cjs').InvalidAccess)return res.status(401).json({error:'Invalid or expired booking access'});return res.status(503).json({error:'Booking temporarily unavailable'});}
};
