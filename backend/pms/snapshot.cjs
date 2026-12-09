async function saveSnapshots(bookings,fetchedAt){
 if(!Array.isArray(bookings)||!Number.isFinite(Date.parse(fetchedAt)))throw new Error('Invalid snapshot');
 if(!bookings.length)return 0;
 const ids=new Set();
 const rows=bookings.map(b=>{
 if(ids.has(b.reservationId))throw new Error('Duplicate reservation ID; inspect PMS response');
 ids.add(b.reservationId);
 return {reservation_id:b.reservationId,snapshot:b,fetched_at:fetchedAt};
 });
 const {SUPABASE_URL,SUPABASE_SECRET_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SECRET_KEY)throw new Error('Database not configured');
 const url=new URL('/rest/v1/pms_booking_snapshots?on_conflict=reservation_id',SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('HTTPS required');
 const res=await fetch(url,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok)throw new Error('Snapshot storage failed');
 return rows.length;
}
module.exports={saveSnapshots};
