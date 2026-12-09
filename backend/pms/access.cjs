const {randomBytes,createHash}=require('node:crypto');
class InvalidAccess extends Error {}
const hash=token=>createHash('sha256').update(token).digest('hex');
async function request(method,query,body){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Access database unavailable');
 const url=new URL('/rest/v1/booking_access_links'+query,SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const res=await fetch(url,{method,headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok)throw new Error('Access database unavailable');
 const rows=await res.json();if(!Array.isArray(rows))throw new Error('Invalid access response');return rows;
}
async function issue(booking,q){
 const token=randomBytes(32).toString('base64url');
 const expiresAt=new Date(Math.max(Date.now(),Date.parse(booking.checkout))+30*86400000).toISOString();
 const rows=await request('POST','',{token_hash:hash(token),reservation_id:booking.reservationId,lookup:{checkin:q.checkin,checkout:q.checkout,adults:q.adults,childAges:q.childAges||[]},expires_at:expiresAt});
 if(rows.length!==1)throw new Error('Link creation failed');
 return {token,linkId:rows[0].link_id,expiresAt};
}
async function resolve(token){
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new InvalidAccess('Invalid access');
 const rows=await request('GET','?token_hash=eq.'+hash(token)+'&revoked_at=is.null&select=reservation_id,lookup,expires_at');
 if(rows.length!==1||!(Date.parse(rows[0].expires_at)>Date.now()))throw new InvalidAccess('Invalid access');
 return {...rows[0].lookup,reservationId:rows[0].reservation_id};
}
async function revoke(linkId){
 if(typeof linkId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(linkId))throw new InvalidAccess('Invalid link ID');
 const rows=await request('PATCH','?link_id=eq.'+linkId+'&revoked_at=is.null',{revoked_at:new Date().toISOString()});
 return rows.length===1;
}
module.exports={issue,resolve,revoke,InvalidAccess};
