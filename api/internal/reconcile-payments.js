const {timingSafeEqual}=require('node:crypto');
const {reconcile}=require('../../backend/payments/reconcile.cjs');
const {reconcilePms}=require('../../backend/pms/reconcile.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'GET required'});
 const secret=process.env.CRON_SECRET;
 const a=Buffer.from(String(req.headers.authorization||'')),b=Buffer.from('Bearer '+(secret||''));
 if(!secret||a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:'Unauthorized'});
 const result={};let failed=false;
 if(process.env.PAYMENT_MODE==='test'){try{Object.assign(result,await reconcile());}catch{result.stripeError='Reconciliation unavailable';failed=true;}}
 if(process.env.PAYMENT_MODE==='live'){try{result.dispatch=await require('../../backend/payments/live-dispatch.cjs').dispatchLive();}catch{result.dispatchError='Dispatch unavailable';failed=true;}if(result.dispatch?.checked)return res.status(failed?503:200).json(result);}
 try{result.pms=await reconcilePms();}catch{result.pmsError='Reconciliation unavailable';failed=true;}
 return res.status(failed?503:200).json(result);
};
