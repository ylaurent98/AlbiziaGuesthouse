const {timingSafeEqual}=require('node:crypto');
const {saveSnapshots}=require('../../backend/pms/snapshot.cjs');
const {getBookings}=require('../../backend/pms/read.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const secret=process.env.PMS_INTERNAL_SECRET;
 if(!secret||secret.length<32)return res.status(503).json({error:'Internal endpoint disabled'});
 const actual=Buffer.from(String(req.headers.authorization||''));
 const expected=Buffer.from('Bearer '+secret);
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return res.status(401).json({error:'Unauthorized'});
 try{
 const b=typeof req.body==='string'?JSON.parse(req.body):req.body;
 if(b?.action==='initial_booking_recover')return res.status(200).json(await require('../../backend/pms/recover-initial.cjs').recoverInitial(b.orderId));
 if(b?.action==='payment_dry_run')return res.status(200).json(await require('../../backend/pms/register.cjs').dryRun(b));
 if(b?.action==='payment_claim_test')return res.status(200).json(await require('../../backend/pms/claim-test.cjs').claimTest(b));
 if(['payment_review_list','payment_review_refresh','payment_review_recorded','payment_review_retry'].includes(b?.action))return res.status(200).json(await require('../../backend/pms/review.cjs').review(b));
 if(b?.action==='payment_register_live'){
 if(process.env.PAYMENT_MODE!=='live'||process.env.ENABLE_PMS_PAYMENT_WRITES!=='true')return res.status(503).json({error:'Live registration disabled'});
 return res.status(200).json(await require('../../backend/pms/register-live.cjs').registerLive(b.orderId));
 }
 if(b?.action!==undefined)return res.status(400).json({error:'Invalid action'});
 const fetchedAt=new Date().toISOString();
 const bookings=await getBookings(b);
 if(b.persist===true){const saved=await saveSnapshots(bookings,fetchedAt);return res.status(200).json({bookings,saved,fetchedAt});}
 return res.status(200).json({bookings});
 }catch{return res.status(502).json({error:'PMS read failed; verify query and response format'});}
};
