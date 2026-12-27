import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {hire} from "../src/game/crew.ts";
import {structurePoint} from "../src/game/structures.ts";
import {serialize,restore} from "../src/game/save.ts";
const m=Object.assign(new AlphaShift(),{phase:2,fixed:true,fuelled:true,heat:100,coins:200,served:6});
const step=(s=m)=>s.tick(.05,0,0);
for(const [role,site] of [["cook","canteen"],["porter","store"],["mechanic","workshop"]]){
 if(role==="mechanic"){m.phase=3;m.battle=new Battle();m.battle.rest=1e4;const pt=structurePoint(site);
  m.battle.monsters=[{id:1,...pt,hp:100,maxHp:100,speed:20,passed:true,structureTarget:site}];
  step();assert(!m.battle.monsters[0].structureTarget);assert.equal(m.battle.getStructure(site).hp,58);m.battle.monsters=[];}
 const p=m.pads.find(p=>p.key===role);assert(p);assert(!m.hasBuilding(site));
 Object.assign(m,{x:p.x,y:p.y});
 for(let i=0;i<160&&!m.hasBuilding(site);i++){
  if(m.orderAt(site,role)?.progress)assert(!m.crew.some(w=>w.job===role));
  step();
 }
 assert(m.hasBuilding(site));assert.equal(m.buildingProgress(site),0);
 step();assert(m.buildingProgress(site)>0&&m.buildingProgress(site)<1);
 const mid=restore(serialize(m));assert(mid.hasBuilding(site));assert.equal(mid.buildingProgress(site),1);
 for(let i=0;i<40;i++)step();assert.equal(m.buildingProgress(site),1);
 if(role!=="cook"){
  m.purchase(role+"2");
  for(let i=0;i<160&&m.crew.filter(w=>w.job===role).length<2;i++){step();assert.equal(m.buildingProgress(site),1);}
  assert.equal(m.crew.filter(w=>w.job===role).length,2);
 }
}
const old=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,battle:new Battle(),crew:[hire("cook")],stock:{wood:7,scrap:3,coal:0}});
old.battle.structures.workshop=3;
old.construction.push({site:"workshop",key:"rebuild",remaining:{wood:0,scrap:1,coins:0},total:3,progress:2,label:"old"});
let r=restore(serialize(old));assert(r);assert(!r.orderAt("workshop","rebuild"));assert(!r.hasBuilding("workshop"));
assert.deepEqual(r.stock,{wood:9,scrap:3,coal:0});assert(!Object.hasOwn(r.battle.structures,"workshop"));
assert.deepEqual(restore(serialize(r)).stock,r.stock);assert(r.pads.some(p=>p.key==="mechanic"));
console.log("PASS three first physical purchases: empty before completion, 1.45s construction, immediate restored progress, no repeat on second hires, empty lot not attacked, old paid repair refunded once.");
