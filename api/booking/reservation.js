const {handler,reservation}=require('../../backend/5stardesk.cjs');
const legacy=handler(reservation);
module.exports=(req,res)=>{if(process.env.PAYMENT_MODE==='live'){res.setHeader('Cache-Control','no-store');return res.status(403).json({error:'Use booking checkout'});}return legacy(req,res);};
