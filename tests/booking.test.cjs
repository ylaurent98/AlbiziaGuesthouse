const test=require('node:test');const assert=require('node:assert/strict');const {dates,occupancy,reservation}=require('../backend/5stardesk.cjs');
test('invalid date rejected',()=>assert.throws(()=>dates({checkin:'2027-02-30',checkout:'2027-03-03'})));
test('occupancy maps to provider',()=>assert.deepEqual(occupancy({adults:2,childAges:[5]}),{adulti:'2',copii:'1',varste_copii:'5'}));
test('live booking disabled by default',async()=>{delete process.env.ENABLE_LIVE_BOOKINGS;await assert.rejects(reservation({}),/disabled/)});

const {publicRoom,fits,inStock}=require('../backend/5stardesk.cjs');
const queen={id_camera:'7391',nume_camera:'Queen',numar_camere:'6',ocupare_min:'2',ocupare_max:'2',ocupare_max_total:'2'};
test('virtual rooms excluded by ID and name',()=>{assert.equal(publicRoom(queen),true);assert.equal(publicRoom({...queen,id_camera:'8416'}),false);assert.equal(publicRoom({...queen,id_camera:'12140'}),false);assert.equal(publicRoom({...queen,nume_camera:'Camera Virtuala'}),false)});
test('occupancy respects adult and total limits',()=>{assert.equal(fits(queen,{adults:2}),true);assert.equal(fits(queen,{adults:3}),false);assert.equal(fits(queen,{adults:2,childAges:[5]}),false);assert.equal(fits({...queen,ocupare_min:'3'},{adults:2}),false)});
test('inventory must be a positive integer',()=>{assert.equal(inStock(queen),true);assert.equal(inStock({...queen,numar_camere:'0'}),false);assert.equal(inStock({...queen,numar_camere:'invalid'}),false)});
