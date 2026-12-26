import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {FREIGHT_SPEED,FREIGHT_STORE,freightWalkable,freightSegmentClear} from "../src/game/freight.ts";
import {orbitTargets} from "../src/game/orbit.ts";
import {serialize,restore} from "../src/game/save.ts";
import {POINTS,ARCHER_TOWER} from "../src/game/layout.ts";
const dt=.05;
const tick=(m,t)=>{for(let i=0;i<Math.round(t/dt);i++)m.tick(dt,0,0)};
const fresh=()=>{const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,coins:250,served:14,queue:0,passengers:[],clock:0,stoveBuild:{wood:2,scrap:1},stock:{wood:20,coal:100,scrap:20}});m.battle=new Battle();m.battle.rest=1000;return m;};
let m=fresh(),pad=m.pads.find(p=>p.key==="cart");Object.assign(m,{x:pad.x,y:pad.y});tick(m,3);assert(m.battle.cart&&m.battle.freight);assert.equal(m.coins,236);assert.equal(m.stock.wood,17);assert.equal(m.stock.scrap,18);
Object.assign(m,{x:600,y:1150});const hit=(k)=>m.strikes.filter(s=>s.resource===k&&s.actorX!==m.x).length;
let loads={wood:0,scrap:0},initial={...m.stock},trips=0,lastTime=0;
for(let i=0;i<1700&&trips<2;i++){
 const w=m.battle.freight,a={x:w.x,y:w.y},pre={wood:w.wood,scrap:w.scrap},n0=m.battle.cartTrips;
 m.tick(dt,0,0);
 const after=m.battle.freight;
 assert(freightWalkable(after)&&freightSegmentClear(a,after));assert(Math.hypot(after.x-a.x,after.y-a.y)<=FREIGHT_SPEED*dt+1e-6);
 for(const k of ["wood","scrap"]){if(after[k]>pre[k])loads[k]+=after[k]-pre[k];}
 if(m.battle.cartTrips>n0){
   trips++;assert.deepEqual([after.x,after.y],[FREIGHT_STORE.x,FREIGHT_STORE.y]);
   assert.equal(m.stock.wood,initial.wood+trips*3);assert.equal(m.stock.scrap,initial.scrap+trips*3);
   assert.equal(after.wood+after.scrap,0);assert(m.age-lastTime>=15&&m.age-lastTime<=42);lastTime=m.age;
 }else {assert.equal(m.stock.wood,initial.wood+trips*3);assert.equal(m.stock.scrap,initial.scrap+trips*3);}
 if(i===240){const restored=restore(serialize(m));assert.deepEqual(restored.battle.freight,m.battle.freight);m=restored;}
}
assert.equal(trips,2);assert(loads.wood>=6&&loads.scrap>=6);
for(const phase of [.1,.4,.8]){
 const raw=JSON.parse(serialize(fresh()));raw.state.battle.cart=true;raw.state.battle.cartPhase=phase;raw.state.battle.cartTrips=5;delete raw.state.battle.freight;
 const a=restore(JSON.stringify(raw));assert(a.battle.cart&&a.battle.cartTrips===5);
 assert.equal(a.battle.freight.wood,phase>=.25?3:0);assert.equal(a.battle.freight.scrap,phase>=.75?3:0);
 assert.equal(a.stock.wood,20);assert.equal(a.stock.scrap,20);
 const b=restore(serialize(a));assert.deepEqual(b.battle.freight,a.battle.freight);assert.equal(b.battle.cartTrips,5);
}
const q=fresh(),levels={wood:2,coal:2},wood=q.nodes.find(n=>n.resource==="wood"),ore=q.nodes.find(n=>n.resource==="scrap"),coal=q.nodes.find(n=>n.resource==="coal");
for(const p of [wood,ore,coal]){const t=orbitTargets(p.x,p.y,levels,2,[p],[]);assert.equal(t.wood,p.resource==="wood");assert.equal(t.coal,p.resource!=="wood");assert.equal(t.sword,false);}
assert.deepEqual(orbitTargets(POINTS.hall.x,POINTS.hall.y,levels,3,q.nodes,[]),{wood:false,coal:false,sword:false});
assert(orbitTargets(0,0,levels,1,[],[{x:50,y:0,hp:10}]).sword);
assert(!orbitTargets(0,0,levels,1,[],[{x:50,y:0,hp:0}]).sword);
assert(!orbitTargets(0,0,levels,3,[],[{x:500,y:0,hp:10}]).sword);
const archer=q.pads.find(p=>p.key==="archerTower");assert.equal(archer.x,ARCHER_TOWER.x+10);assert.equal(archer.y,ARCHER_TOWER.y+54);
const sword=q.pads.find(p=>p.key==="sword");assert.deepEqual([sword.x,sword.y],[1055,1095]);
console.log("PASS freight purchases, physical speed and obstacle clearance, two actual shipments from nodes with exact cargo/delivery, reload, legacy carts, contextual orbit type and distance, tower pad location");
