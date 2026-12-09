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
 if(process.env.PAYMENT_MODE==='live'){
 // Rotate independent jobs by UTC minute to stay inside the serverless time budget.
 const slot=Math.floor((req.scheduledTime??Date.now())/60000)%5;
 if(slot===4){try{result.notifications=await require('../../backend/payments/notification-worker.cjs').notificationWorker();}catch{result.notificationError='Notification unavailable';failed=true;}return res.status(failed?503:200).json(result);}
 if(slot===3){try{result.initial=await require('../../backend/payments/initial-worker.cjs').initialWorker();}catch{result.initialError='Initial fulfillment unavailable';failed=true;}return res.status(failed?503:200).json(result);}
 if(slot===0){try{result.stripe=await reconcile(true);}catch{result.stripeError='Reconciliation unavailable';failed=true;}return res.status(failed?503:200).json(result);}
 if(slot===1){try{result.dispatch=await require('../../backend/payments/live-dispatch.cjs').dispatchLive();}catch{result.dispatchError='Dispatch unavailable';failed=true;}return res.status(failed?503:200).json(result);}
 }
 if(process.env.PAYMENT_MODE==='test'){result.pms={checked:0,matching:0,missing:0,other:0,errors:0};return res.status(failed?503:200).json(result);}
 try{result.pms=await reconcilePms();}catch{result.pmsError='Reconciliation unavailable';failed=true;}
 return res.status(failed?503:200).json(result);
};
