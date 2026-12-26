import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {POINTS,SPAWN} from "../src/game/layout.ts";
import {hire} from "../src/game/crew.ts";
import {B} from "../src/game/balance.ts";
import {restore,serialize} from "../src/game/save.ts";
const dt=.05,tick=(m,t)=>{for(let i=0;i<Math.round(t/dt);i++)m.tick(dt,0,0)},at=(o,p)=>Object.assign(o,{x:p.x,y:p.y});
function fresh(phase=3,hired=true){
 const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,coins:100,served:phase===1?0:14,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},crew:hired?[hire("stoker")]:[]});
 if(phase===3){m.battle=new Battle();m.battle.rest=1000;}
 return m;
}
for(const [phase,hired] of [[1,true],[2,true],[3,false]]){const m=fresh(phase,hired);assert(!m.pads.some(p=>p.key==="stokerBoost")&&!m.costFor("stokerBoost"))}
let m=fresh(),w=m.crew[0];w.wait=10;w.load=6;w.returning=true;w.fuelFromStock=true;
const p=m.pads.find(p=>p.key==="stokerBoost");assert(p&&p.site==="stove"&&m.costFor(p.key).coins===30);
at(m,POINTS.stove);m.purchase("stokerBoost");tick(m,.8);assert.equal(m.coins,100);
at(m,{x:p.x+1.20*p.radius,y:p.y});assert.equal(m.purchasePadAt().key,"stokerBoost");tick(m,.5);assert.equal(m.coins,100);
tick(m,.7);const partial=m.orderAt("stove","stokerBoost");assert(partial&&partial.progress>0);
const money=m.coins;at(m,POINTS.stove);tick(m,.6);assert.equal(m.coins,money);
m=restore(serialize(m));at(m,p);tick(m,.55);assert.equal(m.coins,money);
tick(m,3);assert(m.stokerBoost&&m.coins===70&&!m.pads.some(p=>p.key==="stokerBoost"));w=m.crew[0];assert.equal(w.load,6);assert(w.returning&&w.fuelFromStock);
at(m,SPAWN);w.wait=0;w.load=0;w.returning=false;w.fuelSource="store";m.stock.coal=12;
at(w,{x:POINTS.store.x+10,y:POINTS.store.y+10});tick(m,.05);assert.equal(w.load,10);assert.equal(m.stock.coal,2);assert(w.returning&&w.fuelFromStock);
m=restore(serialize(m));w=m.crew[0];assert(m.stokerBoost&&w.load===10&&m.stock.coal===2);
w.wait=0;const before={x:w.x,y:w.y};tick(m,.05);assert(Math.abs(Math.hypot(w.x-before.x,w.y-before.y)-B.stokerBoostSpeed*dt)<1e-6);
at(w,{x:POINTS.stove.x+10,y:POINTS.stove.y+10});m.heat=99.9;w.wait=0;tick(m,.05);assert.equal(w.load,10);
m.heat=40;w.wait=0;tick(m,.05);assert.equal(w.load,6);assert(Math.abs(m.heat-(40-m.drain*.05+4*B.coalHeat))<1e-5);
w.load=0;w.returning=false;w.fuelSource="coal";w.wait=0;m.stock.coal=0;
at(w,{x:POINTS.coal.x+10,y:POINTS.coal.y+10});const hp=m.nodes.filter(n=>n.resource==="coal").reduce((a,n)=>a+n.hp,0);
tick(m,.05);assert.equal(w.load,5);assert.equal(m.nodes.filter(n=>n.resource==="coal").reduce((a,n)=>a+n.hp,0),hp-5);assert(!w.fuelFromStock);
const legacy=JSON.parse(serialize(fresh()));delete legacy.state.stokerBoost;legacy.state.crew[0].load=6;legacy.state.crew[0].returning=true;
const old=restore(JSON.stringify(legacy));assert(!old.stokerBoost&&old.crew[0].load===6);
console.log("PASS boosted stoker unlock/outer visible square, exact 30, old load and path, stock10/mine5 actual cargo, 105 speed and no full heat waste");
