import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle,partCost} from "../src/game/battle.ts";
import {hire} from "../src/game/crew.ts";
import {B} from "../src/game/balance.ts";
import {FORT_SITES} from "../src/game/perimeter.ts";
import {POINTS} from "../src/game/layout.ts";
import {serialize,restore} from "../src/game/save.ts";
import {StationMetrics} from "../src/analytics.ts";
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y}),step=m=>m.tick(.05,0,0),tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)step(m)};
const fresh=()=>{const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,coins:100,served:14,queue:0,passengers:[],stock:{wood:0,scrap:0,coal:0},stoveBuild:{wood:2,scrap:1}});m.battle=new Battle();m.battle.rest=1000;m.battle.integrity=m.battle.maxHP;return m;};
let m=fresh(),events=[],meter=new StationMetrics(e=>events.push(e));meter.begin(m,false);
const p=m.pads.find(p=>p.key==="mechanic");assert(!m.actions("workshop").some(a=>a.key==="mechanic2"));at(m,p);
for(let i=0;i<80&&!m.crew.length;i++){step(m);meter.observe(m);}
assert.equal(m.crew.length,1);assert.equal(m.coins,82);assert.equal(m.costFor("mechanic2").coins,30);
tick(m,4);assert.equal(m.crew.length,1);assert.equal(m.coins,82);m.purchase("mechanic2");
for(let i=0;i<80&&m.crew.length<2;i++){step(m);meter.observe(m);}
assert.equal(m.crew.length,2);assert.equal(m.coins,52);assert(!m.actions("workshop").some(a=>a.key==="mechanic"||a.key==="mechanic2"));
assert.equal(events.filter(e=>e.event==="worker_hired"&&e.properties.role==="mechanic").length,2);
assert(Math.hypot(m.crew[0].x-m.crew[1].x,m.crew[0].y-m.crew[1].y)>15);
m.crew.unshift(hire("porter"),hire("stoker"),hire("cook"));let saved=restore(serialize(m));assert(saved&&saved.crew.length===5&&saved.crew.filter(w=>w.job==="mechanic").length===2);
for(const count of [1,2]){
 const a=fresh(),c=partCost(0);a.stock={wood:c.wood,scrap:c.scrap,coal:c.coal+B.trainCoalReserve};
 a.crew=Array.from({length:count},()=>hire("mechanic"));
 let both=false,elapsed=0;
 for(let i=0;i<1100&&a.battle.repair===0;i++){
   if(count===2&&a.crew.every(w=>w.mechanicTask?.key==="repair"&&w.mechanicTask.working)){
    both=true;assert(Math.hypot(a.crew[0].x-a.crew[1].x,a.crew[0].y-a.crew[1].y)>20);
   }
   step(a);elapsed+=.05;
 }
 assert.equal(a.battle.repair,1);assert.equal(a.coins,100);assert.deepEqual(a.stock,{wood:0,scrap:0,coal:B.trainCoalReserve});if(count===2)assert(both);
 console.log("train part with",count,"mechanic(s)",elapsed.toFixed(2),"s");
}
const a=fresh();a.crew=[hire("mechanic"),hire("mechanic")];const [x,y]=FORT_SITES.filter(f=>f.kind==="wall").slice(0,2);
a.battle.build("wall",x.id);a.battle.build("wall",y.id);a.battle.integrity=a.battle.maxHP;a.battle.getFort(x.id).hp=0;a.battle.getFort(y.id).hp=0;
a.stock={wood:4,scrap:2,coal:0};tick(a,35);
assert.equal(a.battle.getFort(x.id).hp,60);assert.equal(a.battle.getFort(y.id).hp,60);assert.deepEqual(a.stock,{wood:0,scrap:0,coal:0});
console.log("PASS second hire exact price/limit/telemetry, separate visible positions, 5-worker save, simultaneous single train ledger, distinct damaged wall tasks");
