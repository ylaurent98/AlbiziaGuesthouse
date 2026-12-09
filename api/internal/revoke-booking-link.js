const {timingSafeEqual}=require('node:crypto');
const {revoke,InvalidAccess}=require('../../backend/pms/access.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const secret=process.env.PMS_INTERNAL_SECRET;
 if(!secret||secret.length<32)return res.status(503).json({error:'Disabled'});
 const a=Buffer.from(String(req.headers.authorization||'')),b=Buffer.from('Bearer '+secret);
 if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:'Unauthorized'});
 try{const q=typeof req.body==='string'?JSON.parse(req.body):req.body;return res.status(200).json({revoked:await revoke(q?.linkId)});}
 catch(e){return res.status(e instanceof InvalidAccess?400:503).json({error:'Unable to revoke link'});}
};
