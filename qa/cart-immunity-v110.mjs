import assert from 'node:assert/strict';
import {AlphaShift} from '../src/game/alpha.ts';
import {Battle} from '../src/game/battle.ts';
import {STRUCTURES,STRUCTURE_IDS,DAMAGEABLE_STRUCTURE_IDS,structureId,damageableStructureId,structurePoint,structureOnPath} from '../src/game/structures.ts';
import {FORT_SITES,fortById} from '../src/game/perimeter.ts';
import {POINTS,SPAWN} from '../src/game/layout.ts';
import {FREIGHT_HOME,FREIGHT_STORE,FREIGHT_SPEED,freightPath} from '../src/game/freight.ts';
import {hire} from '../src/game/crew.ts';
import {B} from '../src/game/balance.ts';
import {serialize,restore} from '../src/game/save.ts';
const fresh=()=>{const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,served:24,queue:0,passengers:[],coins:100,bag:{wood:0,scrap:0,coal:0},stock:{wood:0,scrap:0,coal:0},stoveBuild:{wood:2,scrap:1}});m.battle=new Battle();m.battle.rest=10000;m.battle.integrity=m.battle.maxHP;m.battle.repair=1;return m;};
const step=m=>m.tick(.05,0,0),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
assert(structureId('yardCart'));assert(!damageableStructureId('yardCart'));assert(!STRUCTURE_IDS.includes('yardCart'));assert.deepEqual(STRUCTURE_IDS,DAMAGEABLE_STRUCTURE_IDS);assert.equal(STRUCTURE_IDS.length,6);
let m=fresh(),b=m.battle,c=structurePoint('yardCart'),fort=fortById('fort-16');
assert(!STRUCTURE_IDS.includes('yardCart'));
assert.notEqual(structureOnPath({x:c.x-20,y:c.y},fort,()=>true,false),'yardCart');
b.structures.yardCart=0;
assert.deepEqual(b.getStructure('yardCart'),{hp:44,maxHp:44});assert(!b.structureRepairable('yardCart'));
assert(!m.actions('yardCart').some(a=>a.key==='rebuild'));
let e={id:19,x:c.x,y:c.y,hp:200,maxHp:200,speed:40,fort:fort.id,passed:false,structureTarget:'yardCart',approachChecked:true};
b.monsters=[e];const start={x:e.x,y:e.y};assert(!b.attackTarget(e));step(m);
assert(!e.structureTarget);assert.equal(b.getStructure('yardCart').hp,44);assert.equal(b.damagingMonsters.length,0);assert(dist(start,e)>0&&dist(start,e)<=e.speed*.05+1e-6);
// Older snapshots retain the physical freight worker, route, carried
// materials and completed shipments, but never a broken cart or stale target.
for(let wood=0;wood<=2;wood++)for(let scrap=0;scrap<=1;scrap++){
 m=fresh();b=m.battle;b.build('cart');b.structures.yardCart=0;b.structures.workshop=17;b.cartTrips=7;b.cartPhase=.625;
 b.freight={...FREIGHT_HOME,stage:'store',wood:3,scrap:2,wait:0,route:freightPath(FREIGHT_HOME,FREIGHT_STORE)};
 assert(b.freight.route.length);const savedFreight=structuredClone(b.freight);
 b.monsters=[{id:19,x:c.x,y:c.y,hp:200,maxHp:200,speed:40,fort:fort.id,passed:false,structureTarget:'yardCart',approachChecked:true}];
 const mechanic=hire('mechanic');mechanic.mechanicTask={site:'yardCart',key:'rebuild',part:-1,clock:.34,working:true};mechanic.trips=9;m.crew=[mechanic];
 const old={site:'yardCart',key:'rebuild',label:'Ремонт тележки',total:3,progress:wood+scrap,remaining:{wood:2-wood,scrap:1-scrap,coins:0},playerApproved:false};
 m.construction=[old,structuredClone(old)];m=restore(serialize(m));assert(m);
 b=m.battle;assert(b.cart);assert.deepEqual(b.freight,savedFreight);assert.equal(b.cartTrips,7);assert.equal(b.cartPhase,.625);assert.equal(b.getStructure('workshop').hp,17);assert.equal(b.getStructure('yardCart').hp,44);assert(!Object.hasOwn(b.structures,'yardCart'));
 assert(!b.monsters[0].structureTarget);assert(!m.crew[0].mechanicTask);assert.equal(m.crew[0].trips,9);assert.equal(m.crew[0].x,mechanic.x);assert.equal(m.crew[0].y,mechanic.y);
 assert.deepEqual(m.stock,{wood,scrap,coal:0});assert.equal(m.coins,100);assert(!m.orderAt('yardCart','rebuild'));
 const again=restore(serialize(m));assert.deepEqual(again.stock,m.stock);assert.deepEqual(again.battle.freight,savedFreight);assert(!again.orderAt('yardCart','rebuild'));
}
m=fresh();m.construction=[{site:'yardCart',key:'rebuild',label:'malformed',total:3,progress:3,remaining:{wood:0,scrap:0,coal:1,coins:0}}];m=restore(serialize(m));assert.deepEqual(m.stock,{wood:0,scrap:0,coal:0});assert(!m.orderAt('yardCart','rebuild'));
// Transport visibly moves at its full real speed even when the old HP
// field is zero; cargo is deposited exactly once, after physical arrival.
m=fresh();b=m.battle;b.build('cart');b.structures.yardCart=0;b.cartTrips=3;b.freight={...FREIGHT_HOME,stage:'store',wood:3,scrap:2,wait:0,route:freightPath(FREIGHT_HOME,FREIGHT_STORE)};
const from={x:b.freight.x,y:b.freight.y};step(m);assert(Math.abs(dist(from,b.freight)-FREIGHT_SPEED*.05)<1e-6);
for(let i=0;i<2400&&b.cartTrips===3;i++)step(m);assert.equal(b.cartTrips,4);assert.deepEqual(m.stock,{wood:3,scrap:2,coal:0});assert.equal(b.freight.wood,0);assert.equal(b.freight.scrap,0);assert.equal(m.coins,100);assert.equal(b.getStructure('yardCart').hp,44);
// A real destroyed workshop cannot delete already-hired mechanics, and they
// can resume repairing their own workshop when the enemy leaves.
m=fresh();b=m.battle;b.wave=3;m.crew=[hire('mechanic'),hire('mechanic')];m.crew[1].x+=26;m.crew[1].y+=12;
const pos=structurePoint('workshop');b.monsters=[{id:1,x:pos.x,y:pos.y,hp:500,maxHp:500,speed:0,passed:true,structureTarget:'workshop'}];
for(let i=0;i<300&&b.getStructure('workshop').hp>0;i++){step(m);assert.equal(m.crew.filter(w=>w.job==='mechanic').length,2);}
assert.equal(b.getStructure('workshop').hp,0);assert.equal(m.crew.length,2);
const actors=JSON.parse(JSON.stringify(m.crew));m=restore(serialize(m));assert(m);b=m.battle;assert.equal(b.getStructure('workshop').hp,0);assert.deepEqual(m.crew,actors);
b.monsters=[];m.stock={wood:2,scrap:1,coal:B.trainCoalReserve};at(m,SPAWN);
for(let i=0;i<800&&b.getStructure('workshop').hp===0;i++)step(m);
assert.equal(b.getStructure('workshop').hp,45);assert.equal(m.crew.filter(w=>w.job==='mechanic').length,2);assert.deepEqual(m.stock,{wood:0,scrap:0,coal:B.trainCoalReserve});
assert(m.crew.some(w=>w.trips>0));assert.equal(m.coins,100);
// Cook trolley has never possessed HP; actual combat contact cannot remove
// it, its physical meal cargo, or the cook. It still serves all three.
m=fresh();b=m.battle;m.cookCart=true;let cook=hire('cook');Object.assign(cook,{x:POINTS.hall.x+100,y:POINTS.hall.y+26,wait:0,returning:false,mealLoad:3,cartReady:true});m.crew=[cook];
m.queue=3;m.passengers=[{id:1,x:POINTS.hall.x+32,y:POINTS.hall.y+27,state:'wait'},{id:2,x:POINTS.hall.x+57,y:POINTS.hall.y+27,state:'wait'},{id:3,x:POINTS.hall.x+32,y:POINTS.hall.y+50,state:'wait'}];
b.monsters=[{id:8,x:cook.x,y:cook.y,hp:200,maxHp:200,speed:0,passed:true,structureHandled:true}];
const ca={x:cook.x,y:cook.y},served=m.served;step(m);assert(Math.abs(dist(ca,cook)-B.cookCartSpeed*.05)<1e-6);assert(m.cookCart);assert.equal(m.crew.length,1);assert.equal(cook.mealLoad,3);
m=restore(serialize(m));assert(m.cookCart);cook=m.crew[0];assert.equal(cook.mealLoad,3);assert(cook.cartReady);
for(let i=0;i<400&&m.served===served;i++)step(m);
assert.equal(m.served,served+3);assert.equal(m.coins,118);assert.equal(cook.mealLoad,0);assert(m.cookCart&&m.crew.length===1);
console.log('PASS immortal typed freight hub, stale attack/rebuild cleanup, six exact old paid refunds once, full-speed physical cargo delivery, destroyed workshop retains both mechanics and actual repairs, safe cook trolley contact/save/three admissions');
