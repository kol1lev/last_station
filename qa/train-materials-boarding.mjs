import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle,partCost,legacyPartCost,previousPartCost,trainParts,waveEnemyCount} from "../src/game/battle.ts";
import {B} from "../src/game/balance.ts";
import {serialize,restore} from "../src/game/save.ts";
import {actionDisplay} from "../src/game/hud.ts";
import {units} from "../src/game/physical.ts";
import {POINTS,SPAWN} from "../src/game/layout.ts";
import {hire} from "../src/game/crew.ts";
const fresh=()=>{const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,coins:111,served:14,queue:0,passengers:[],stock:{wood:300,scrap:300,coal:195+B.trainCoalReserve},stoveBuild:{wood:2,scrap:1}});m.battle=new Battle();m.battle.rest=1000;return m;};
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
const tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)m.tick(.05,0,0)};
const sum=(k)=>trainParts.reduce((n,_,i)=>n+(partCost(i)[k]??0),0);
assert.deepEqual(["wood","scrap","coal","coins"].map(sum),[90,90,98,0]);
let m=fresh(),p=m.pads.find(p=>p.key==="repair");at(m,p);
assert.deepEqual(m.recipeAt("train").map(r=>r.icon),["wood","scrap","coal"]);
assert.match(actionDisplay(m,"repair","",""),/icon coal/);assert.doesNotMatch(actionDisplay(m,"repair","",""),/icon coin/);
for(let i=0;i<1900&&m.battle.repair<5;i++)tick(m,.05);assert.equal(m.battle.repair,5);assert(!m.lost);assert.equal(m.coins,111);assert.deepEqual(m.stock,{wood:210,scrap:210,coal:97+B.trainCoalReserve});
assert(m.battle.boarding);assert(!m.actions("train").some(a=>a.key==="board"));const boardingAt=m.battle.boardingAt;tick(m,.2);assert.equal(m.battle.boardingAt,boardingAt);assert.equal(m.battle.wave,0);assert(m.battle.rest>900);assert(!m.battle.embarkable);
m.purchase("depart");assert.equal(m.battle.departure,-1);m=restore(serialize(m));assert(m.battle.boarding);assert(m.battle.boardingAt>=0);tick(m,7.5);assert(!m.battle.embarkable);tick(m,.6);assert(m.battle.embarkable);assert.equal(m.battle.departure,-1);m.purchase("depart");assert.equal(m.battle.departure,0);
let bag=fresh();bag.stock.coal=B.trainCoalReserve;bag.bag.coal=partCost(0).coal;at(bag,bag.pads.find(p=>p.key==="repair"));
for(let i=0;i<500&&bag.battle.repair===0;i++)tick(bag,.05);
assert.equal(bag.battle.repair,1);assert.equal(bag.bag.coal,0);assert.equal(bag.stock.coal,B.trainCoalReserve);assert.equal(bag.coins,111);
// Preserve every paid type of an old pending train order. Completed earlier
// parts remain repaired, and legacy coin payment is returned only once.
for(let i=0;i<5;i++)for(let pw=0;pw<=legacyPartCost(i).wood;pw++)for(let ps=0;ps<=legacyPartCost(i).scrap;ps++)for(const pc of [0,Math.floor(legacyPartCost(i).coins/2),legacyPartCost(i).coins]){
 const a=fresh();a.battle.repair=i;const old=legacyPartCost(i),cost=partCost(i);
 a.construction=[{site:"train",key:"repair",label:old.name,total:units(old),progress:pw+ps+pc,remaining:{wood:old.wood-pw,scrap:old.scrap-ps,coins:old.coins-pc},playerApproved:true,padOnly:true}];
 const r=restore(serialize(a));assert(r);assert.equal(r.battle.repair,i);assert.equal(r.coins,111+pc);
 const order=r.orderAt("train","repair");assert.equal(order.total,units(cost));assert.equal(order.progress,pw+ps);
 assert.deepEqual(order.remaining,{wood:cost.wood-pw,scrap:cost.scrap-ps,coal:cost.coal,coins:0});assert(order.padOnly);
 const again=restore(serialize(r));assert.equal(again.coins,111+pc);assert.deepEqual(again.orderAt("train","repair"),order);
}
// Credit v83/84 exact paid wood, metal and coal (no coin refund).
for(let i=0;i<5;i++){
 const old=previousPartCost(i),cost=partCost(i),choices=n=>[...new Set([0,1,Math.floor(n/2),n])];
 for(const pw of choices(old.wood))for(const ps of choices(old.scrap))for(const pc of choices(old.coal)){
  const a=fresh();a.battle.repair=i;
  a.construction=[{site:"train",key:"repair",label:old.name,total:units(old),progress:pw+ps+pc,remaining:{wood:old.wood-pw,scrap:old.scrap-ps,coal:old.coal-pc,coins:0},playerApproved:true,padOnly:true}];
  const r=restore(serialize(a));assert(r);assert.equal(r.battle.repair,i);assert.equal(r.coins,111);
  const order=r.orderAt("train","repair");assert.equal(order.total,units(cost));assert.equal(order.progress,pw+ps+pc);
  assert.deepEqual(order.remaining,{wood:cost.wood-pw,scrap:cost.scrap-ps,coal:cost.coal-pc,coins:0});assert(order.padOnly);
  const again=restore(serialize(r));assert.equal(again.coins,111);assert.deepEqual(again.orderAt("train","repair"),order);
 }
}
let early=fresh();early.battle.repair=5;Object.assign(early.battle,{wave:3,engaged:true,pending:4,spawnDelay:1.2,rest:51});
early.battle.monsters=[{id:8,x:1240,y:620,hp:18,maxHp:28,speed:0,fort:"fort-0",passed:true}];
at(early,POINTS.train);const prior=JSON.parse(JSON.stringify(early.battle.monsters));
const resumed=restore(serialize(early));assert(!resumed.battle.boarding);early=resumed;tick(early,.05);assert(early.battle.boarding&&early.battle.wave===3&&!early.battle.between);assert.equal(early.battle.pending,4);assert(early.battle.spawnDelay<1.2&&early.battle.spawnDelay>1.1);assert.equal(early.battle.rest,51);assert.deepEqual(early.battle.monsters.map(e=>e.id),prior.map(e=>e.id));
early.purchase("depart");assert.equal(early.battle.departure,-1);
let b=early.battle;
tick(early,7.5);assert(!b.embarkable);assert.equal(b.departure,-1);
tick(early,.6);assert(b.embarkable&&b.wave===3&&!b.between);assert.equal(b.departure,-1);
const count=b.nextId,pending=b.pending,integrity=b.integrity;
early.purchase("depart");assert.equal(b.departure,0);tick(early,1);
assert.equal(b.nextId,count);assert.equal(b.pending,pending);assert.equal(b.integrity,integrity);assert(b.departure>0);
// The exact same departure is allowed after any later wave or between waves.
let late=fresh();late.battle.repair=5;late.battle.wave=10;late.battle.rest=15;
at(late,POINTS.train);tick(late,.05);assert(late.battle.boarding);const previous=late.battle.rest;
tick(late,8.1);assert(late.battle.embarkable);assert(late.battle.between);assert(late.battle.rest<previous&&late.battle.rest>0);
late.purchase("depart");assert.equal(late.battle.departure,0);
let later=new Battle();later.repair=5;Object.assign(later,{wave:6,engaged:true,pending:0,monsters:[]});later.beginBoarding();later.tick(.05,()=>{},()=>{});assert.equal(later.rest,B.waveRestSec);later.rest=0;later.tick(.05,()=>{},()=>{});assert.equal(later.wave,7);assert.equal(later.pending+1,waveEnemyCount(7));
console.log("PASS exact 90 wood/90 metal/98 coal no coins, reserve and bag, every legacy partial/refund, immediate boarding, eight seconds to manual departure even mid-wave, endless cadence untouched");

// A real mechanic-led final stage also starts boarding, away from the pad.
let auto=fresh();auto.battle.repair=4;auto.battle.integrity=auto.battle.maxHP;const last=partCost(4);auto.stock={wood:last.wood,scrap:last.scrap,coal:last.coal+B.trainCoalReserve};auto.crew=[hire("mechanic"),hire("mechanic")];at(auto,SPAWN);
for(let i=0;i<2000&&!auto.battle.boarding&&!auto.lost;i++)tick(auto,.05);assert(!auto.lost);assert.equal(auto.battle.repair,5);assert(auto.battle.boarding&&!auto.battle.embarkable);assert.equal(auto.battle.departure,-1);assert.deepEqual(auto.stock,{wood:0,scrap:0,coal:B.trainCoalReserve});const start=auto.battle.boardingAt;auto=restore(serialize(auto));tick(auto,8.1);assert(auto.battle.embarkable);assert.equal(auto.battle.boardingAt,start);assert.equal(auto.battle.departure,-1);
console.log("PASS physical mechanic final assembly automatically starts one boarding clock, reload preserves it, departure stays manual");
