const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const id='12345678-1234-1234-1234-123456789abc';
const lookup={checkin:'2027-07-01',checkout:'2027-07-04',adults:2,childAges:[]};
const booking={reference:id,reservationId:'123',checkin:lookup.checkin,checkout:lookup.checkout,totalMinor:10000,detailsMatch:true,status:'Rezervare noua'};
function setup(matches,intent={lookup,total_minor:10000,reservation_id:null},patchRows=[{}]){
 const calls=[],mod={exports:{}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../backend/pms/recover-initial.cjs'),'utf8'),{module:mod,require:n=>{assert.equal(n,'./read.cjs');return {getBookings:async q=>{assert.equal(q,lookup);return matches;}}},process:{env:{SUPABASE_URL:'https://example.com',SUPABASE_SECRET_KEY:'dummy'}},URL,AbortSignal,fetch:async(url,opt)=>{calls.push({url:String(url),method:opt.method,body:opt.body});return {ok:true,json:async()=>opt.method==='GET'?[intent]:patchRows};}});
 return {run:mod.exports.recoverInitial,calls};
}
test('exact reference recovers reservation ID but preserves review state',async()=>{const s=setup([booking]);const x=await s.run(id);assert.equal(x.recovered,true);assert.equal(x.pmsWritePerformed,false);assert.equal(x.state,'review');assert.equal(s.calls.length,2);assert.deepEqual(JSON.parse(s.calls[1].body),{reservation_id:'123'});assert.match(s.calls[1].url,/reservation_id=is.null/);});
for(const [name,matches,reason] of [['missing',[],'reference_not_found'],['duplicate',[booking,booking],'ambiguous_reference'],['price mismatch',[{...booking,totalMinor:999}],'booking_mismatch'],['date mismatch',[{...booking,checkout:'2027-07-05'}],'booking_mismatch'],['cancelled',[{...booking,status:'Anulata'}],'booking_mismatch'],['inconsistent payment details',[{...booking,detailsMatch:false}],'booking_mismatch']]){
 test(name+' does not update intent',async()=>{const s=setup(matches);const x=await s.run(id);assert.equal(x.recovered,false);assert.equal(x.reason,reason);assert.equal(s.calls.length,1);});
}
test('conflicting saved reservation is not overwritten',async()=>{const s=setup([booking],{lookup,total_minor:10000,reservation_id:999});assert.equal((await s.run(id)).recovered,false);assert.equal(s.calls.length,1);});
test('concurrent state change prevents recovery update',async()=>{const s=setup([booking],undefined,[]);assert.equal((await s.run(id)).recovered,false);});
test('invalid order ID rejected before database access',async()=>{const s=setup([]);await assert.rejects(s.run('bad'),/Invalid order/);assert.equal(s.calls.length,0);});
