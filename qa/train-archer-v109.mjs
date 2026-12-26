import assert from 'node:assert/strict';
import {AlphaShift} from '../src/game/alpha.ts';
import {Battle,partCost,expensivePartCost,previousPartCost,legacyPartCost,trainParts,ARCHER_CAP,ARCHER_DAMAGE,PLATFORM_ATTACK_POINT} from '../src/game/battle.ts';
import {serialize,restore,capturePhaseCheckpoint,repeatPhase} from '../src/game/save.ts';
import {units} from '../src/game/physical.ts';
import {hire} from '../src/game/crew.ts';
import {POINTS,SPAWN} from '../src/game/layout.ts';
import {B} from '../src/game/balance.ts';
import {structurePoint} from '../src/game/structures.ts';
const keys=['wood','scrap','coal'],priceRows=[[12,11,12],[15,13,15],[18,18,18],[21,23,23],[24,25,30]];
assert.deepEqual(trainParts.map((_,i)=>keys.map(k=>partCost(i)[k])),priceRows);
assert.deepEqual(keys.map(k=>trainParts.reduce((n,_,i)=>n+partCost(i)[k],0)),[90,90,98]);
for(let i=0;i<5;i++)for(const k of keys)assert(Math.abs(partCost(i)[k]-expensivePartCost(i)[k]/2)<=.5);
const fresh=(phase=3,part=0,porter=true)=>{
  const m=Object.assign(new AlphaShift(),{phase,served:24,fixed:true,fuelled:true,heat:100,queue:0,passengers:[],coins:123,bag:{wood:2,scrap:1,coal:3},stock:{wood:40,scrap:50,coal:60},stoveBuild:{wood:2,scrap:1},crew:[hire('cook'),hire('stoker'),...(porter?[hire('porter')]:[])]});
  m.crew.forEach(w=>w.wait=10000);
  if(phase===3){m.battle=new Battle();m.battle.repair=part;m.battle.rest=10000;}
  return m;
};
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y}),step=m=>m.tick(.05,0,0),wait=(m,n)=>{for(let i=0;i<n;i++)step(m)};
const ledger=(old,paid,approved=true)=>({site:'train',key:'repair',label:old.name,total:units(old),progress:Object.values(paid).reduce((a,b)=>a+b,0),remaining:{wood:old.wood-paid.wood,scrap:old.scrap-paid.scrap,coal:(old.coal??0)-paid.coal,coins:old.coins-paid.coins},playerApproved:approved,padOnly:approved});
let cases=0;
for(const phase of [2,3])for(let i=0;i<(phase===2?1:5);i++)for(const porter of (phase===2?[false,true]:[true]))for(const old of [expensivePartCost(i),previousPartCost(i),legacyPartCost(i)]){
 const next=partCost(i),values=k=>[...new Set([0,1,Math.min(next[k]-1,old[k]??0),Math.min(next[k],old[k]??0),Math.min(next[k]+1,old[k]??0),old[k]??0])].filter(v=>v>=0&&v<=(old[k]??0));
 for(const wood of values('wood'))for(const scrap of values('scrap'))for(const coal of values('coal'))for(const coins of [...new Set([0,old.coins])]){
  const q=fresh(phase,i,porter),paid={wood,scrap,coal,coins},approved=cases%2===0;
  q.construction=[ledger(old,paid,approved)];at(q,SPAWN);const r=restore(serialize(q));assert(r);assert.equal(r.phase,phase);
  assert.equal(r.battle?.repair,phase===3?i:undefined);assert.equal(r.coins,q.coins+coins);assert.deepEqual(r.bag,q.bag);
  const current=r.orderAt('train','repair');assert(current,JSON.stringify({phase,i,old,paid}));
  const credited=Object.fromEntries(keys.map(k=>[k,Math.min(next[k],paid[k])]));
  assert.equal(current.total,units(next));assert.equal(current.progress,Object.values(credited).reduce((a,b)=>a+b,0));
  for(const k of keys){assert.equal(current.remaining[k],next[k]-credited[k]);assert.equal(r.stock[k],q.stock[k]+paid[k]-credited[k]);}
  assert.equal(current.remaining.coins,0);assert.equal(current.playerApproved,approved);assert.equal(!!current.padOnly,approved);
  const again=restore(serialize(r));assert.deepEqual(again.stock,r.stock);assert.deepEqual(again.bag,r.bag);assert.deepEqual(again.orderAt('train','repair'),current);assert.equal(again.coins,r.coins);cases++;
 }
}
console.log('PASS',cases,'old phase II/III price ledgers, per-material cap/excess refund/no duplicate, old currencies, exact current 90/90/98');
// Duplicate or malformed historical orders cannot manufacture a refund.
let a=fresh(3,2),old=expensivePartCost(2),all={wood:old.wood,scrap:old.scrap,coal:old.coal,coins:0};
a.construction=[ledger(old,all),ledger(old,all)];let r=restore(serialize(a));assert.equal(r.construction.length,1);for(const k of keys)assert.equal(r.stock[k],a.stock[k]+old[k]-partCost(2)[k]);
a=fresh(3,2);const bad=ledger(old,all);bad.remaining.wood=-1;bad.progress+=1;a.construction=[bad];r=restore(serialize(a));assert(!r.orderAt('train','repair'));assert.deepEqual(r.stock,a.stock);
// Full old overpayment still needs the real train purchase interaction.
// Without porter it also cannot enter phase III until the actual hire.
a=fresh(2,0,false);old=expensivePartCost(0);a.construction=[ledger(old,{wood:old.wood,scrap:old.scrap,coal:old.coal,coins:0})];at(a,POINTS.train);r=restore(serialize(a));assert(!r.trainUnlocked);assert.equal(r.orderAt('train','repair').progress,35);const stash={...r.stock},carry={...r.bag};wait(r,40);assert.equal(r.phase,2);assert(!r.battle);assert.deepEqual(r.stock,stash);
at(r,r.pads.find(p=>p.key==='porter'));for(let i=0;i<100&&!r.trainUnlocked;i++)step(r);assert(r.trainUnlocked);assert.equal(r.phase,2);assert(!r.battle);
r.crew.forEach(w=>w.wait=10000);at(r,r.pads.find(p=>p.key==='repair'));for(let i=0;i<200&&!r.battle;i++)step(r);assert.equal(r.phase,3);assert.equal(r.battle.repair,1);assert.equal(r.battle.rest,B.openingAlarmSec);assert.deepEqual(r.stock,{wood:stash.wood+6,scrap:stash.scrap+5,coal:stash.coal});assert.deepEqual(r.bag,carry);
const cp=capturePhaseCheckpoint(r);r.lost=true;const retry=repeatPhase(r,cp);assert(retry);assert.equal(retry.shift.battle.repair,1);assert.deepEqual(retry.shift.stock,r.stock);
// Completed old stages remain completed; no retroactive refund of consumed
// construction, and the terminal train/boarding ledger remains intact.
a=fresh(3,5);a.battle.beginBoarding();r=restore(serialize(a));assert.equal(r.battle.repair,5);assert(r.battle.boarding);assert.deepEqual(r.stock,a.stock);assert(!r.orderAt('train','repair'));
// Immortal archer roster: actual hire function creates three physical allies,
// full-contact monsters still damage their proper structures only, allies
// keep firing, and every valid owned actor survives reload without coin spend.
a=fresh(3,1);let b=a.battle;b.build('archerTower');for(let i=0;i<6;i++)b.build('archer');assert.equal(b.archers.length,ARCHER_CAP);
const ids=b.archers.map(e=>e.id);const p=structurePoint('hall');b.wave=4;b.integrity=b.maxHP;b.rest=10000;
for(const e of b.archers){e.x=p.x;e.y=p.y;e.cooldown=0;}
b.monsters=[{id:1,x:p.x,y:p.y,hp:500,maxHp:500,speed:0,passed:true,structureTarget:'hall'}];
const health=b.getStructure('hall').hp;let arrows=0;
for(let i=0;i<60;i++){b.tick(.05,()=>{},()=>{});arrows+=b.hits.filter(h=>h.time===b.aliveTime&&h.source==='archer').length;assert.deepEqual(b.archers.map(e=>e.id),ids);}
assert(b.getStructure('hall').hp<health);assert(arrows>=ARCHER_CAP);assert(b.monsters[0].hp<500-ARCHER_DAMAGE);
const snapshot=b.archers.map(e=>({...e}));r=restore(serialize(a));assert.deepEqual(r.battle.archers,snapshot);assert.equal(r.coins,a.coins);
// Even a valid roster accompanying a pre-migration wall record is kept.
let raw=JSON.parse(serialize(a));raw.state.battle.fortLayoutVersion=1;raw.state.battle.forts={};r=restore(JSON.stringify(raw));assert(r);assert.equal(r.battle.archerTower,true);assert.deepEqual(r.battle.archers,snapshot);
b=r.battle;b.structures.hall=0;b.monsters=[{id:2,...PLATFORM_ATTACK_POINT,hp:500,maxHp:500,speed:0,passed:true,structureHandled:true}];
const integrity=b.integrity;for(let i=0;i<40;i++)b.tick(.05,()=>{},()=>{});assert(b.integrity<integrity);assert.deepEqual(b.archers.map(e=>e.id),ids);assert(b.monsters[0].hp<500);
console.log('PASS exact physical first-frame completion/phase retry, no double credit, completed train retained, all immortal archers keep firing under contact and building/platform damage, current and legacy valid rosters survive saves');
