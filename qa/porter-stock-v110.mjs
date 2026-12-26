import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {hire} from "../src/game/crew.ts";
import {POINTS,SPAWN} from "../src/game/layout.ts";
import {B} from "../src/game/balance.ts";
import {compactHudQuantity} from "../src/game/hud.ts";
import {serialize,restore} from "../src/game/save.ts";
const dt=.05,step=m=>m.tick(dt,0,0),until=(m,p,n=1600)=>{for(let i=0;i<n&&!p();i++)step(m);assert(p(),JSON.stringify(m.crew));};
const fresh=()=>Object.assign(new AlphaShift(),{phase:2,fixed:true,fuelled:true,heat:100,served:5,queue:0,passengers:[],stock:{wood:0,scrap:0,coal:0},x:SPAWN.x,y:SPAWN.y,bag:{wood:0,scrap:0,coal:0}});
assert.equal(B.porterCarry,4);
for(const k of ["wood","scrap","coal"]){
 let m=fresh(),w=Object.assign(hire("porter"),{porterTarget:k,x:POINTS[k].x+10,y:POINTS[k].y+10,wait:0});m.crew=[w];
 const hp=()=>m.nodes.filter(n=>n.resource===k).reduce((a,n)=>a+n.hp,0),initial=hp();
 step(m);assert.equal(w.load,2);assert.equal(w.returning,false);assert.equal(hp(),initial-2);assert.equal(m.stock[k],0);
 m=restore(serialize(m));assert(m);w=m.crew[0];assert.equal(w.load,2);assert(!w.returning&&w.porterTarget===k);
 until(m,()=>w.returning,50);assert.equal(w.load,4);assert.equal(hp(),initial-4);assert.equal(m.stock[k],0);
 m=restore(serialize(m));w=m.crew[0];assert.equal(w.load,4);assert(w.returning);
 until(m,()=>w.trips===1);assert.equal(w.load,0);assert.equal(m.stock[k],4);assert.deepEqual(m.bag,{wood:0,scrap:0,coal:0});
 console.log("PASS real",k,"two visible harvest pulses, node HP -4, outbound and loaded save, physical 4 delivered");
}
// Only one available resource remains: deliver that exact partial, not
// four fake units and not a crew member waiting forever for another node.
let m=fresh(),k="scrap",w=Object.assign(hire("porter"),{porterTarget:k,x:POINTS[k].x+10,y:POINTS[k].y+10,wait:0});m.crew=[w];
let ns=m.nodes.filter(n=>n.resource===k&&Math.hypot(w.x-n.x,w.y-n.y)<=65);assert(ns.length>1);for(const n of ns){n.hp=0;n.regrow=9;}ns[0].hp=1;
step(m);assert.equal(w.load,1);until(m,()=>w.returning,30);assert.equal(w.load,1);until(m,()=>w.trips===1);assert.equal(m.stock.scrap,1);
console.log("PASS actual depleted source delivers only the one genuinely harvested unit");
// Two workers keep separate source reservations; real harvest equals
// on-hand cargo plus warehouse deliveries, including reload mid-cycle.
m=fresh();m.crew=[hire("porter"),hire("porter")];const received={wood:0,scrap:0,coal:0};
const wrap=q=>{const real=q.gatherAt.bind(q);q.gatherAt=(x,y,k,count,range,toGround)=>{const n=real(x,y,k,count,range,toGround);if(!toGround)received[k]+=n;return n;}};
wrap(m);let maxLoad=0;
for(let i=0;i<1600;i++){
 step(m);maxLoad=Math.max(maxLoad,...m.crew.map(w=>w.load));const active=m.crew.filter(w=>!w.returning&&w.porterTarget);
 assert.equal(new Set(active.map(w=>w.porterTarget)).size,active.length);
 for(const k of ["wood","scrap","coal"])assert.equal(m.stock[k]+m.crew.filter(w=>w.cargo===k).reduce((n,w)=>n+w.load,0),received[k]);
 if(i===777){m=restore(serialize(m));assert(m);wrap(m);}
}
assert.equal(maxLoad,4);assert(m.crew.every(w=>w.trips>=2));assert(received.wood>0&&received.scrap>0&&received.coal>0);
console.log("PASS two actual porters, 4 max, conserved real resource throughput",received,"stock",m.stock);
for(const n of [0,2,15,9999])assert.equal(compactHudQuantity(n),String(n));assert.equal(compactHudQuantity(12500),"12к");assert.equal(compactHudQuantity(1200000),"1,2млн");
console.log("PASS exact normal resource counters, compact oversized HUD display with exact title");
