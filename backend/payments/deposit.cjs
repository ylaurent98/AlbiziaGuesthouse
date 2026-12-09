function calculateDeposit(total,checkin,checkout,percentage,payInFull=false){
 const nights=(Date.parse(checkout)-Date.parse(checkin))/86400000;
 if(!Number.isSafeInteger(total)||total<=0||!Number.isInteger(nights)||nights<1||!Number.isInteger(percentage)||percentage<1||percentage>100||typeof payInFull!=='boolean')throw new Error('Invalid deposit inputs');
 const applied=payInFull?100:percentage;
 const amount=Math.max(1,Math.round(total*applied/100));
 return {nights,total,percentage:applied,amount,balance:total-amount};
}
async function getDepositPercentage(nights,onStage=()=>{}){
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY){onStage('supabase_configuration');throw new Error('Database not configured');}
 const url=new URL('/rest/v1/deposit_policy',SUPABASE_URL);
 if(url.protocol!=='https:'){onStage('supabase_configuration');throw new Error('HTTPS required');}
 url.searchParams.set('nights_min','lte.'+nights);
 url.searchParams.set('order','nights_min.desc');
 url.searchParams.set('limit','1');
 url.searchParams.set('select','percentage');
 const res=await fetch(url,{headers:{apikey:SUPABASE_SECRET_KEY},signal:AbortSignal.timeout(10000),redirect:'error'});
 if(res.status===401||res.status===403)onStage('supabase_access');
 if(res.status===404)onStage('deposit_policy_missing');
 if(!res.ok)throw new Error('Deposit policy unavailable');
 const rows=await res.json();
 if(!Array.isArray(rows)||rows.length!==1){onStage('deposit_policy_missing');throw new Error('Deposit policy missing');}
 return rows[0].percentage;
}
module.exports={calculateDeposit,getDepositPercentage};
