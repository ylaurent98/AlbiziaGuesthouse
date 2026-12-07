const test=require('node:test');const assert=require('node:assert/strict');const {dates,occupancy,reservation}=require('../backend/5stardesk.cjs');
test('invalid date rejected',()=>assert.throws(()=>dates({checkin:'2027-02-30',checkout:'2027-03-03'})));
test('occupancy maps to provider',()=>assert.deepEqual(occupancy({adults:2,childAges:[5]}),{adulti:'2',copii:'1',varste_copii:'5'}));
test('live booking disabled by default',async()=>{delete process.env.ENABLE_LIVE_BOOKINGS;await assert.rejects(reservation({}),/disabled/)});
