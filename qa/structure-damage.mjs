import {ownWorkplace} from "./workplace-fixture.mjs";
import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle,PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS} from "../src/game/battle.ts";
import {STRUCTURE_IDS,STRUCTURES,structurePoint,structureOnPath} from "../src/game/structures.ts";
import {fortById} from "../src/game/perimeter.ts";
import {B} from "../src/game/balance.ts";
import {POINTS,SPAWN,PASSENGER_EXIT} from "../src/game/layout.ts";
import {hire} from "../src/game/crew.ts";
import { enemyEntryRoute } from "../src/game/enemy-entry.ts";
import {serialize,restore} from "../src/game/save.ts";
function fresh(phase=3,pack=0){
 const m=Object.assign(new AlphaShift(),{phase,pack,fixed:true,fuelled:true,heat:100,served:phase===1?0:14,coins:100,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1}});
 if(phase===3){m.battle=new Battle();m.battle.rest=1000;m.battle.repair=5;m.battle.integrity=m.battle.maxHP;}
 return m;
}
const tick=(m,s)=>{for(let i=0;i<Math.round(s/.05);i++)m.tick(.05,0,0)};
const step=b=>b.tick(.05,()=>{},()=>{});
for(const id of STRUCTURE_IDS){
 const b=new Battle();b.wave=3;b.rest=1000;
 const health=b.integrity,p=structurePoint(id);
 const foe={id:1,x:p.x+111,y:p.y+77,hp:100,maxHp:100,speed:0,passed:true,structureTarget:id};
 b.monsters=[foe];
 for(let i=0;i<20;i++)step(b);
 assert.equal(b.getStructure(id).hp,STRUCTURES[id].maxHp);
 foe.speed=42;
 for(let i=0;i<180&&b.getStructure(id).hp===STRUCTURES[id].maxHp;i++)step(b);
 assert(b.getStructure(id).hp<STRUCTURES[id].maxHp);
 assert.equal(b.integrity,health);
 assert.equal(b.attackTarget(foe)?.site,id);
 assert(Math.hypot(foe.x-p.x,foe.y-p.y)<=STRUCTURES[id].radius+1e-6);
 for(const other of STRUCTURE_IDS)if(other!==id)assert.equal(b.getStructure(other).hp,STRUCTURES[other].maxHp);
 b.structures[id]=0;
 for(let i=0;i<1000&&b.integrity===health;i++)step(b);
 assert(b.integrity<health&&foe.structureHandled);
 assert(Math.hypot(foe.x-PLATFORM_ATTACK_POINT.x,foe.y-PLATFORM_ATTACK_POINT.y)<=PLATFORM_ATTACK_RADIUS+1e-6);
 assert.equal(b.attackTarget(foe)?.kind,"platform");
}
const m=fresh();m.battle.structures.store=0;m.battle.structures.stove=19;m.stock={wood:2,scrap:1,coal:0};m.bag={wood:8,scrap:8,coal:8};m.crew=[hire("mechanic"),hire("mechanic")];ownWorkplace(m,"store");
for(let i=0;i<800&&!m.orderAt("store","rebuild")?.progress;i++)m.tick(.05,0,0);
assert(m.orderAt("store","rebuild")?.progress===1);
const resumed=restore(serialize(m));assert(resumed);
tick(resumed,18);assert.equal(resumed.battle.getStructure("store").hp,45);assert.equal(resumed.battle.getStructure("stove").hp,19);
assert.deepEqual(resumed.stock,{wood:0,scrap:0,coal:0});
assert.deepEqual(resumed.bag,m.bag);assert.equal(resumed.battle.integrity,resumed.battle.maxHP);
const legacy=JSON.parse(serialize(fresh()));delete legacy.state.battle.structures;
const old=restore(JSON.stringify(legacy));assert(old);for(const id of STRUCTURE_IDS)assert.equal(old.battle.getStructure(id).hp,STRUCTURES[id].maxHp);
for(const phase of [1,2,3])for(const pack of [0,1])for(const total of [4,8])for(let paid=0;paid<total;paid++){
 const old=JSON.parse(serialize(fresh(phase,pack)));old.state.x=1192;old.state.y=756;
 old.state.construction=[{site:"store",key:"pack",label:"Рюкзак +2",remaining:{wood:0,scrap:0,coins:total-paid},total,progress:paid,playerApproved:true}];
 let q=restore(JSON.stringify(old));assert(q);assert.equal(q.costFor("pack").coins,0);const money=100+paid;assert.equal(q.coins,money);assert(!q.orderAt("hall","pack"));
 tick(q,.5);assert.equal(q.pack,pack);q=restore(serialize(q));assert.equal(q.coins,money);
 const p=q.pads.find(x=>x.key==="pack"),recipe=q.costFor("pack");q.stock={wood:recipe.wood,scrap:recipe.scrap,coal:0};Object.assign(q,{x:p.x,y:p.y});
 tick(q,.15);assert(q.orderAt("hall","pack").progress>0);for(let i=0;i<100&&q.pack===pack;i++)tick(q,.05);assert.equal(q.pack,pack+1);assert.equal(q.coins,money);
}
console.log("PASS independent building damage, actual platform-only global HP, local mechanic ledger/save, all 72 old 4/8-coin backpack refunds and material purchases");

// Every structure can be encountered along at least one actual spawn route.
const routes=new Battle();routes.wave=3;const offered=new Set();
for(let i=0;i<20;i++){
 routes.spawn();const e=routes.monsters.at(-1),f=fortById(e.fort);
 const [x,y]=enemyEntryRoute(e.id).at(-1);offered.add(structureOnPath({x,y},f,()=>true,false)??structureOnPath(f,PLATFORM_ATTACK_POINT,()=>true,true));
}
assert(STRUCTURE_IDS.every(id=>offered.has(id)));
const siege=fresh(3),peace=fresh(2);
tick(siege,6);tick(peace,6);assert.equal(siege.queue,1);assert.equal(peace.queue,0);
assert.equal(siege.arrivalSec,5.5);assert.equal(peace.arrivalSec,10);
const visitor=fresh(3);visitor.queue=1;visitor.passengers=[{id:1,x:POINTS.hall.x+32,y:POINTS.hall.y+27,state:"wait"}];
assert(visitor.serve());assert.equal(visitor.queue,0);assert.equal(visitor.coins,100+B.passengerPay);
let steps=0,prev=visitor.passengers[0],wentNorth=false,lastPoint;
while(visitor.passengers.some(p=>p.id===1)&&steps<180){
 const before={...prev};visitor.tick(.05,0,0);const now=visitor.passengers.find(p=>p.id===1);
 if(now){
   assert(Math.hypot(now.x-before.x,now.y-before.y)<=B.passengerSpeed*.05+.001);
   if(now.y<before.y-.01)wentNorth=true;
   assert((now.leaveStep??0)>=(before.leaveStep??0));
   if(now.leaveStep===3){const q=restore(serialize(visitor));const r=q.passengers.find(p=>p.id===1);assert.deepEqual(r,now);}
   lastPoint={x:now.x,y:now.y};prev=now;
 }steps++;
}
assert(wentNorth&&steps<180&&!visitor.passengers.some(p=>p.id===1));
assert.deepEqual(lastPoint,PASSENGER_EXIT.at(-1));
console.log("PASS every remaining natural structure approach routes, phase III faster arrivals and continuous northbound platform exit");
