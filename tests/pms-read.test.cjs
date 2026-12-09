const test=require('node:test');
const assert=require('node:assert/strict');
const {normalize,isoDate}=require('../backend/pms/read.cjs');
const fixture={id:'123',id_intern:'test',prima_zi:'09 Dec 2026',ultima_zi:'11 Dec 2026',status_rezervare:'Rezervare confirmata',pret_camera:'400.00',pret_extra:'0.00',pret_taxe:0,platit:120,plati_detaliat:[{suma:'120.00',tip:'cash',data:'09 Dec 2026'}],email:'private@example.com',cod_yala:'secret'};
test('normalizes cash payment without guest data',()=>{const x=normalize(fixture);assert.equal(x.balanceMinor,28000);assert.equal(x.detailsMatch,true);assert.equal(x.email,undefined);assert.equal(x.cod_yala,undefined);});
test('preserves identical payments',()=>{const x=normalize({...fixture,platit:240,plati_detaliat:[...fixture.plati_detaliat,...fixture.plati_detaliat]});assert.equal(x.payments.length,2);assert.equal(x.detailsMatch,true);});
test('flags inconsistent totals',()=>assert.equal(normalize({...fixture,platit:0}).detailsMatch,false));
test('rejects invalid date',()=>assert.throws(()=>isoDate('31 Feb 2026')));
