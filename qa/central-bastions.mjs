import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {FORT_SITES,CENTRAL_FORT_IDS,centralFort} from "../src/game/perimeter.ts";
import {POINTS} from "../src/game/layout.ts";
import {restore,serialize} from "../src/game/save.ts";
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y}),tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)m.tick(.05,0,0)};
function fresh(){const m=Object.assign(new AlphaShift(),{phase:3,served:14,fixed:true,fuelled:true,heat:100,coins:1000,queue:0,passengers:[],stock:{wood:100,scrap:100,coal:100},bag:{wood:0,scrap:0,coal:0},stoveBuild:{wood:2,scrap:1},battle:new Battle()});m.battle.rest=1000;return m;}
const m=fresh();
assert.deepEqual(CENTRAL_FORT_IDS,["fort-4","fort-7","fort-14","fort-17"]);
for(const f of FORT_SITES){
 let list=m.actions(f.id);
 assert(list.some(a=>a.key===f.kind),"base wall or gate missing "+f.id);
 assert.equal(list.some(a=>a.key==="tower"),centralFort(f.id));
 assert.equal(list.some(a=>a.key==="guard"),centralFort(f.id));
 if(centralFort(f.id)){
   assert.equal(f.kind,"wall");const peers=FORT_SITES.filter(p=>p.side===f.side&&p.kind==="wall");
   const center=f.axis==="x"?1275:697.5;
   assert.equal(Math.abs((f.axis==="x"?f.x:f.y)-center),Math.min(...peers.map(p=>Math.abs((p.axis==="x"?p.x:p.y)-center))));
 }else{
   m.battle.build(f.kind,f.id);at(m,f);
   const before=m.coins;m.purchase("tower");m.purchase("guard");tick(m,.7);
   assert.equal(m.coins,before);assert(!m.orderAt(f.id,"tower")&&!m.orderAt(f.id,"guard"));
 }
}
assert.equal(m.battle.walls+m.battle.gates,16);
const previous=fresh(),outer=FORT_SITES.find(f=>f.id==="fort-0");
previous.battle.build(outer.kind,outer.id);previous.battle.build("tower",outer.id);previous.battle.build("guard",outer.id);previous.battle.getFort(outer.id).hp=47;
let old=restore(serialize(previous));assert.deepEqual(old.battle.getFort(outer.id),previous.battle.getFort(outer.id));
assert(old.actions(outer.id).some(a=>a.key==="patch"));
const pending=JSON.parse(serialize(fresh()));pending.state.construction=[{site:"fort-3",key:"tower",label:"Тепловая башня",total:17,progress:1,remaining:{wood:1,scrap:3,coins:12},playerApproved:true}];
let q=restore(JSON.stringify(pending));assert(q.orderAt("fort-3","tower")?.progress===1);assert(q.actions("fort-3").some(a=>a.key==="tower"));assert(!q.actions("fort-3").some(a=>a.key==="guard"));
const location=FORT_SITES.find(f=>f.id==="fort-3");at(q,location);q.purchase("tower");tick(q,3);
assert(q.battle.getFort("fort-3").tower);assert.equal(q.coins,988);assert.equal(q.stock.wood,99);assert.equal(q.stock.scrap,97);
assert(!q.actions("fort-3").some(a=>a.key==="tower"||a.key==="guard"));
const zero=structuredClone(pending);zero.state.construction[0].progress=0;zero.state.construction[0].remaining.wood=2;
assert(!restore(JSON.stringify(zero)).orderAt("fort-3","tower"));
let axe=fresh().pads.find(p=>p.key==="axe"),sword=fresh().pads.find(p=>p.key==="sword");
assert.deepEqual([axe.x,axe.y],[POINTS.wood.x,POINTS.wood.y-177]);
assert(Math.hypot(axe.x-sword.x,axe.y-sword.y)>200);assert(Math.hypot(axe.x-POINTS.workshop.x,axe.y-POINTS.workshop.y)>200);
console.log("PASS four central wall slots, all 20 ordinary defenses, off-center grandfathered towers/guards and paid order, no new off-center order, axe near woodland");
