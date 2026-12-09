const {createHmac,timingSafeEqual}=require('node:crypto');
const {getBookings,isoDate}=require('./read.cjs');
const {getTestBalance,getLiveBalance,testEnabled}=require('../payments/balance.cjs');
function key(){const k=process.env.BOOKING_LINK_SECRET;if(!k||k.length<32)throw new Error('Booking access disabled');return k;}
function sign(s){return createHmac('sha256',key()).update(s).digest('base64url');}
function issueLinkToken({reservationId,checkin,checkout,adults,childAges=[],expiresAt}){
 const payload=Buffer.from(JSON.stringify({reservationId:String(reservationId),checkin,checkout,adults,childAges,exp:expiresAt})).toString('base64url');
 return payload+'.'+sign(payload);
}
function verify(token){
 if(typeof token!=='string'||token.length>2048)throw new Error('Invalid access');
 const parts=token.split('.');if(parts.length!==2)throw new Error('Invalid access');
 const [p,s]=parts,a=Buffer.from(s),b=Buffer.from(sign(p));
 if(a.length!==b.length||!timingSafeEqual(a,b))throw new Error('Invalid access');
 const x=JSON.parse(Buffer.from(p,'base64url').toString());
 if(!Number.isSafeInteger(x.exp)||x.exp<=Date.now()||!/^\d+$/.test(x.reservationId))throw new Error('Expired or invalid access');
 return x;
}
async function status(token){
 const x=await require('./access.cjs').resolve(token);
 const rows=await getBookings(x);
 const matches=rows.filter(r=>r.reservationId===String(x.reservationId));
 if(matches.length!==1)throw new Error('Booking requires review');
 const r=matches[0];
 const sandbox=process.env.PAYMENT_MODE==='test';
 const live=process.env.PAYMENT_MODE==='live'&&process.env.ENABLE_LIVE_PAYMENT_WEBHOOK==='true';
 const amounts=live?await getLiveBalance(r.reservationId,r.balanceMinor):sandbox?await getTestBalance(r.reservationId,r.balanceMinor):{pendingMinor:null,onlineConfirmedMinor:null,availableMinor:0,overallocatedMinor:null};
 return {...amounts,paymentEnvironment:sandbox?'sandbox':live?'live':'disabled',reservationId:r.reservationId,checkin:r.checkin,checkout:r.checkout,status:r.status,totalMinor:r.totalMinor,paidMinor:r.paidMinor,balanceMinor:r.balanceMinor,payments:r.payments,currency:'RON',paymentEnabled:(testEnabled()||(live&&process.env.ENABLE_LIVE_INSTALLMENTS==='true'&&!!process.env.STRIPE_WEBHOOK_SECRET&&/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'')&&(process.env.PAYMENT_PROVIDER||'stripe')==='stripe'))&&r.detailsMatch&&r.status==='Rezervare confirmata'&&amounts.availableMinor>0,detailsMatch:r.detailsMatch};
}
function validateAmount(amountMinor,balanceMinor){
 if(!Number.isSafeInteger(amountMinor)||!Number.isSafeInteger(balanceMinor)||amountMinor<=0||amountMinor>balanceMinor)throw new Error('Invalid payment amount');
 return amountMinor;
}
module.exports={issueLinkToken,verify,status,validateAmount};
