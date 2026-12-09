const {occupancy}=require('../5stardesk.cjs');
function isoDate(v){
 if(typeof v!=='string')throw new Error('Invalid PMS date');
 const m=/^(\d{2}) ([A-Za-z]{3}) (\d{4})$/.exec(v);
 const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 const d=m?m[3]+'-'+String(months.indexOf(m[2])+1).padStart(2,'0')+'-'+m[1]:v;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw new Error('Invalid PMS date');
 return d;
}
function minor(v){
 if(!['number','string'].includes(typeof v)||! /^-?\d+(\.\d{1,2})?$/.test(String(v)))throw new Error('Invalid PMS amount');
 const n=Math.round(Number(v)*100);
 if(!Number.isSafeInteger(n))throw new Error('Invalid PMS amount');
 return n;
}
function normalize(r){
 if(!r||!/^\d+$/.test(String(r.id))||!Array.isArray(r.plati_detaliat))throw new Error('Unknown PMS booking format');
 const total=minor(r.pret_camera)+minor(r.pret_extra)+minor(r.pret_taxe);
 const paid=minor(r.platit);
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(total-paid))throw new Error('Invalid PMS total');
 const payments=r.plati_detaliat.map(p=>({amountMinor:minor(p.suma),method:String(p.tip),date:isoDate(p.data)}));
 return {reservationId:String(r.id),reference:typeof r.id_intern==='string'?r.id_intern:null,checkin:isoDate(r.prima_zi),checkout:isoDate(r.ultima_zi),status:String(r.status_rezervare),totalMinor:total,paidMinor:paid,balanceMinor:total-paid,payments,detailsMatch:payments.reduce((s,p)=>s+p.amountMinor,0)===paid};
}
async function getBookings(b){
 const checkin=isoDate(b.checkin),checkout=isoDate(b.checkout);
 if(checkout<=checkin||(Date.parse(checkout)-Date.parse(checkin))/86400000>31)throw new Error('Invalid query range');
 const o=occupancy(b);
 const {FIVESTARDESK_T:t,FIVESTARDESK_T1:t1}=process.env;
 if(!t||!t1)throw new Error('PMS not configured');
 const res=await fetch('https://www.5stardesk.com/apih.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({t,t1,actiune:'get_bookings',checkin,checkout,...o}),signal:AbortSignal.timeout(12000),redirect:'error'});
 if(!res.ok)throw new Error('PMS unavailable');
 const data=await res.json();
 if(data?.ok==='false')throw new Error('PMS rejected query');
 const rows=Array.isArray(data)?data:[data];
 return rows.map(normalize);
}
module.exports={getBookings,normalize,minor,isoDate};
