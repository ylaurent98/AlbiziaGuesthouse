const {timingSafeEqual}=require('node:crypto');
const {reconcile}=require('../../backend/payments/reconcile.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'GET required'});
 const secret=process.env.CRON_SECRET;
 const a=Buffer.from(String(req.headers.authorization||'')),b=Buffer.from('Bearer '+(secret||''));
 if(!secret||a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:'Unauthorized'});
 try{const result=await reconcile();return res.status(200).json(result);}catch{return res.status(503).json({error:'Reconciliation unavailable'});}
};
