const test=require('node:test');
const assert=require('node:assert/strict');
const {calculateBalance}=require('../backend/payments/balance.cjs');
test('confirmed and pending allocations reduce payable balance',()=>assert.deepEqual(calculateBalance(28000,5000,10000),{pendingMinor:5000,onlineConfirmedMinor:10000,availableMinor:13000,overallocatedMinor:0}));
test('overallocated balance cannot be paid',()=>assert.equal(calculateBalance(10000,15000,0).availableMinor,0));
test('overallocated amount is visible',()=>assert.equal(calculateBalance(10000,15000,0).overallocatedMinor,5000));
test('invalid amounts rejected',()=>assert.throws(()=>calculateBalance(10000,-1,0)));
