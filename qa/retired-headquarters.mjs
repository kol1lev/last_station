import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {POINTS,SPAWN} from "../src/game/layout.ts";
import {hire} from "../src/game/crew.ts";
import {structureId} from "../src/game/structures.ts";
import {serialize,restore} from "../src/game/save.ts";
const tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)m.tick(.05,0,0)},at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
let m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,coins:50,served:14,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},battle:new Battle()});m.battle.rest=1000;m.battle.integrity=50;
assert(!m.visible().some(s=>s.id==="defense")&&!m.pads.some(p=>p.site==="defense"));
assert(!m.actions("defense").length&&!structureId("defense"));
at(m,POINTS.hall);m.purchase("patch");tick(m,.6);assert.equal(m.battle.integrity,50);assert(!m.orderAt("defense","patch"));
const raw=JSON.parse(serialize(m));
raw.state.construction=[{site:"defense",key:"patch",label:"Ремонт перрона",total:3,progress:1,remaining:{wood:1,scrap:1,coins:0},playerApproved:true},
 {site:"defense",key:"rebuild",label:"Ремонт штаба",total:3,progress:2,remaining:{wood:0,scrap:1,coins:0},playerApproved:true}];
raw.state.battle.structures={defense:0};raw.state.stock={wood:0,scrap:1,coal:0};
m=restore(JSON.stringify(raw));assert(m);
assert.deepEqual(m.stock,{wood:2,scrap:1,coal:0});assert(!m.orderAt("defense","rebuild"));
assert(m.orderAt("defense","patch")?.progress===1);assert.equal(m.orderAt("defense","patch").playerApproved,false);
m=restore(serialize(m));assert.deepEqual(m.stock,{wood:2,scrap:1,coal:0});assert.equal(m.battle.integrity,50);
at(m,POINTS.workshop);m.purchase("mechanic");tick(m,1.2);assert(m.crew.some(w=>w.job==="mechanic"));
at(m,SPAWN);
for(let i=0;i<500&&m.battle.integrity===50;i++)tick(m,.05);
assert.equal(m.battle.integrity,90);assert.equal(m.stock.wood,1);assert.equal(m.stock.scrap,0);
assert(!m.orderAt("defense","patch"));
assert(Math.hypot(m.crew[0].x-POINTS.hall.x,m.crew[0].y-POINTS.hall.y)<100);
// Expanding the defense adds capacity, never erases an existing platform deficit.
const b=new Battle();b.integrity=55;const deficit=b.maxHP-b.integrity;b.build("wall");b.build("gate");assert.equal(b.maxHP-b.integrity,deficit);
console.log("PASS no visible headquarters or manual platform patch, exact old ledger/refund, real mechanic repair at station using only storage");
