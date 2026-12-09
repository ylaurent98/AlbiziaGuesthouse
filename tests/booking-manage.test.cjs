const test=require('node:test');
const assert=require('node:assert/strict');
const {issueLinkToken,verify,validateAmount}=require('../backend/pms/manage.cjs');
test('signed token rejects tampering and expiration',()=>{
 process.env.BOOKING_LINK_SECRET='test-only-secret-at-least-32-characters';
 const data={reservationId:'123',checkin:'2026-12-09',checkout:'2026-12-11',adults:2};
 const t=issueLinkToken({...data,expiresAt:Date.now()+60000});
 assert.equal(verify(t).reservationId,'123');
 assert.throws(()=>verify(t+'x'));
 assert.throws(()=>verify(issueLinkToken({...data,expiresAt:Date.now()-1})));
});
test('custom amount must be positive integer bani within balance',()=>{
 assert.equal(validateAmount(28000,28000),28000);
 assert.equal(validateAmount(1,28000),1);
 for(const x of [0,-1,28001,1.5,'100'])assert.throws(()=>validateAmount(x,28000));
});
