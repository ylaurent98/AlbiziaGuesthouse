const test=require('node:test');
const assert=require('node:assert/strict');
const {classify}=require('../backend/pms/reconcile.cjs');
test('matching increase is evidence only',()=>assert.equal(classify(12000,10000,{paidMinor:22000,detailsMatch:true}),'matching_increase'));
test('unchanged balance is not proof of failure',()=>assert.equal(classify(12000,10000,{paidMinor:12000,detailsMatch:true}),'no_increase'));
test('other increase',()=>assert.equal(classify(12000,10000,{paidMinor:17000,detailsMatch:true}),'different_increase'));
test('missing baseline or inconsistent details',()=>assert.equal(classify(null,10000,{paidMinor:22000,detailsMatch:true}),'insufficient_evidence'));
