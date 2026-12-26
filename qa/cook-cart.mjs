import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {POINTS,SPAWN} from "../src/game/layout.ts";
import {hire} from "../src/game/crew.ts";
import {B} from "../src/game/balance.ts";
import {serialize,restore} from "../src/game/save.ts";
const dt=.05,step=m=>m.tick(dt,0,0),tick=(m,t)=>{for(let i=0;i<Math.round(t/dt);i++)step(m)},at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
function fresh(phase=3,cook=true){
 const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,coins:100,served:phase===1?0:14,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},crew:cook?[hire("cook")]:[]});
 if(phase===3){m.battle=new Battle();m.battle.rest=1000;}
 return m;
}
function people(m,n){
 m.queue=n;m.passengers=Array.from({length:n},(_,i)=>({id:i+1,x:POINTS.hall.x+32+i%2*25,y:POINTS.hall.y+27+Math.floor(i/2)*23,state:"wait"}));m.resetPassengerIds();
}
for(const [phase,cook] of [[1,true],[2,true],[3,false]]){
 const m=fresh(phase,cook);assert(!m.actions("canteen").some(a=>a.key==="cookCart"));assert(!m.pads.some(p=>p.key==="cookCart"));assert.equal(m.costFor("cookCart"),undefined);
}
let m=fresh();let w=m.crew[0];at(w,{x:POINTS.hall.x+20,y:POINTS.hall.y+30});w.wait=4;
const p=m.pads.find(p=>p.key==="cookCart");assert(p&&p.site==="canteen"&&p.radius===B.upgradeRadius);assert.equal(m.costFor(p.key).coins,30);
assert(Math.hypot(p.x-POINTS.canteen.x,p.y-POINTS.canteen.y)>45+p.radius);
for(const q of m.pads)if(q!==p&&q.key!=="cookCart")assert(Math.hypot(p.x-q.x,p.y-q.y)>=p.radius+q.radius);
at(m,POINTS.canteen);m.purchase("cookCart");tick(m,.5);assert(!m.orderAt("canteen","cookCart")&&m.coins===100);
at(m,p);m.purchase("cookCart");tick(m,.5);assert.equal(m.coins,100);
at(m,POINTS.canteen);tick(m,.2);at(m,p);tick(m,.6);assert.equal(m.coins,100);
tick(m,.55);let order=m.orderAt("canteen","cookCart");assert(order&&order.progress>0);
const already=order.progress,money=m.coins;
at(m,POINTS.hall);tick(m,.2);assert.equal(m.coins,money);
m=restore(serialize(m));assert(m&&m.orderAt("canteen","cookCart")?.progress===already);at(m,p);tick(m,.5);assert.equal(m.coins,money);
tick(m,2);assert(m.cookCart&&!m.orderAt("canteen","cookCart"));assert.equal(m.coins,70);w=m.crew[0];assert(!w.cartReady&&w.mealLoad===0&&w.returning);
assert(!m.pads.some(x=>x.key==="cookCart"));
at(m,SPAWN);m.heat=90;m.clock=0;people(m,3);
let completedLoads=0,elapsed=0;
while(w.mealLoad<3&&elapsed<10){
 const prev={x:w.x,y:w.y,meal:w.mealLoad};step(m);elapsed+=dt;
 assert(Math.hypot(w.x-prev.x,w.y-prev.y)<=B.cookCartSpeed*dt+.001);
 if(w.mealLoad>prev.meal){assert(Math.hypot(w.x-POINTS.canteen.x-10,w.y-POINTS.canteen.y-10)<.001);completedLoads++;}
}
assert(w.mealLoad===3&&w.cartReady&&completedLoads===3&&!w.returning);
m=restore(serialize(m));assert(m.cookCart);w=m.crew[0];assert.equal(w.mealLoad,3);assert(w.cartReady&&!w.returning);
const base=m.served,startCoins=m.coins;
let served=false;
for(let i=0;i<500;i++){
 const old={x:w.x,y:w.y,heat:m.heat,load:w.mealLoad,served:m.served,drain:m.drain};
 step(m);
 assert(Math.hypot(w.x-old.x,w.y-old.y)<=B.cookCartSpeed*dt+.001);
 if(m.served>old.served){
  assert.equal(m.served-old.served,3);
  assert.equal(w.mealLoad,0);
  assert(Math.abs(m.heat-(old.heat-old.drain*dt-3*B.passengerHeat))<1e-6);
  assert(Math.hypot(w.x-POINTS.hall.x-10,w.y-POINTS.hall.y-26)<.001);
  assert(w.returning);served=true;break;
 }
}
assert(served&&m.served===base+3&&m.coins===startCoins+18);
function fixture(heat,n,load=3){
 const a=fresh();a.cookCart=true;a.heat=heat;a.clock=0;people(a,n);
 Object.assign(a.crew[0],{x:POINTS.hall.x+10,y:POINTS.hall.y+26,mealLoad:load,cartReady:true,returning:false,wait:0});return a;
}
for(const [heat,queue,expected] of [[9.9,3,0],[10.2,3,1],[18.2,3,2],[26.2,3,3],[100,2,2],[100,0,0]]){
 const a=fixture(heat,queue),w=a.crew[0],base=a.served;step(a);
 assert.equal(a.served-base,expected);
 assert.equal(a.queue,queue-expected);
 assert.equal(a.coins,100+6*expected);
 assert.equal(w.mealLoad,3-expected);
 assert.equal(w.returning,expected===3);
 assert(Math.abs(a.heat-(heat-B.siegeCold*dt-8*expected))<1e-6);
 const restored=restore(serialize(a));assert(restored&&restored.cookCart&&restored.crew[0].cartReady);
 assert.equal(restored.crew[0].mealLoad,3-expected);
 assert.equal(restored.crew[0].returning,expected===3);
}
const noCart=JSON.parse(serialize(fresh()));delete noCart.state.cookCart;
let old=restore(JSON.stringify(noCart));assert(old&&!old.cookCart&&old.crew[0].mealLoad===undefined);
let clean=fixture(90,0),ruin=fixture(90,0);for(const x of [clean,ruin])Object.assign(x.crew[0],{x:POINTS.canteen.x-100,y:POINTS.canteen.y+10,returning:true,mealLoad:1,cartReady:true});ruin.battle.structures.canteen=0;
const x=clean.crew[0].x;step(clean);step(ruin);
assert(Math.abs((ruin.crew[0].x-x)/(clean.crew[0].x-x)-.55)<.001);
console.log("PASS isolated cook trolley payment/hold/save, physical pickup and 3 loads, exactly 3 normal transactions, heat/queue boundary and unused portions, damaged canteen speed");

// Empty or cold platform: normal cook waits in place, then performs the real
// admission once the condition is met. There is no empty commute.
let baseCook=fresh(),normal=baseCook.crew[0];at(normal,{x:POINTS.hall.x+10,y:POINTS.hall.y+26});normal.wait=0;
const anchor={x:normal.x,y:normal.y};people(baseCook,0);tick(baseCook,2);assert.deepEqual({x:normal.x,y:normal.y},anchor);assert.equal(normal.returning,false);assert.equal(baseCook.coins,100);
people(baseCook,1);baseCook.heat=9.8;tick(baseCook,1);assert.deepEqual({x:normal.x,y:normal.y},anchor);assert(!normal.returning);assert.equal(baseCook.queue,1);
baseCook=restore(serialize(baseCook));normal=baseCook.crew[0];assert.deepEqual({x:normal.x,y:normal.y},anchor);baseCook.heat=90;tick(baseCook,.6);assert(normal.returning);assert.equal(baseCook.queue,0);assert.equal(baseCook.coins,106);
// Partial trolley service retains remaining food at the platform through save.
let partial=fixture(90,1),cart=partial.crew[0];step(partial);assert.equal(cart.mealLoad,2);assert(!cart.returning);tick(partial,2);assert.equal(cart.mealLoad,2);assert(!cart.returning);assert.deepEqual({x:cart.x,y:cart.y},anchor);
partial=restore(serialize(partial));cart=partial.crew[0];assert.equal(cart.mealLoad,2);assert(!cart.returning);
people(partial,2);partial.heat=90;tick(partial,.7);assert.equal(cart.mealLoad,0);assert(cart.returning);assert.equal(partial.coins,118);
const oldReturn=fixture(90,0,2);oldReturn.crew[0].returning=true;oldReturn.crew[0].x+=45;
const legacyLeftover=restore(serialize(oldReturn));assert.equal(legacyLeftover.crew[0].mealLoad,2);assert(!legacyLeftover.crew[0].returning);
console.log("PASS normal cook cold/empty stays put; upgraded cart keeps leftovers until empty, saved waiting/legacy partial returns, exact admissions and coins");
