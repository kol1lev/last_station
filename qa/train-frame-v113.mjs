import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {B} from "../src/game/balance.ts";
import {partCost} from "../src/game/battle.ts";
import {hire} from "../src/game/crew.ts";
import {SPAWN} from "../src/game/layout.ts";
import {restore,serialize} from "../src/game/save.ts";
import {automaticGuideGoal,guidanceGoal} from "../src/game/guidance.ts";
import {taskDisplay} from "../src/game/hud.ts";
const fresh=guests=>Object.assign(new AlphaShift(),{phase:2,fixed:true,fuelled:true,heat:100,served:guests,coins:100,
  passengers:[],queue:0,stock:{wood:0,scrap:0,coal:6},bag:{wood:0,scrap:0,coal:0},
  crew:["stoker","cook","porter"].map(job=>({...hire(job),wait:900})),stoveBuild:{wood:2,scrap:1}});
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y}),step=m=>m.tick(.05,0,0);
const until=(m,f)=>{for(let i=0;i<400&&!f();i++)step(m);assert(f());};
for(const guests of [5,23,24,35]){
  let m=fresh(guests);
  const pad=m.pads.find(p=>p.key==="repair");
  assert(m.trainUnlocked&&m.canBuildTrainFrame&&pad);assert.equal(m.trainPrerequisites.ready,guests>=24);
  assert.equal(guidanceGoal(m).site,"wood");let guide=automaticGuideGoal(m);
  assert.deepEqual(guide.destination,{x:pad.x,y:pad.y});assert.equal(guide.site,"train");assert.equal(guide.arrowScale,1);
  if(guests<24)assert(taskDisplay(m).includes(guests+"/24"));
  at(m,pad);step(m);assert.equal(m.orderAt("train","repair").progress,0);
  assert.equal(automaticGuideGoal(m).arrowScale,1);
  m.bag.wood=1;until(m,()=>m.orderAt("train","repair")?.progress===1);
  m=restore(serialize(m));assert(m);assert.equal(m.orderAt("train","repair").progress,1);
  guide=automaticGuideGoal(m);assert.equal(guide.site,"train");assert(guide.quiet&&guide.arrowScale<.7&&guide.strength<1);
  const need=m.orderAt("train","repair").remaining;
  m.stock={wood:need.wood,scrap:need.scrap,coal:need.coal+B.trainCoalReserve};
  until(m,()=>m.trainFrameBuilt||m.battle);
  if(guests<24){
    assert.equal(m.phase,2);assert(!m.battle);assert(!m.costFor("repair"));assert(!m.pads.some(p=>p.site==="train"));
    assert.deepEqual(m.stock,{wood:0,scrap:0,coal:B.trainCoalReserve});assert.equal(m.coins,100);
    assert.equal(m.recipeAt("train")[0].current,guests);assert(taskDisplay(m).includes("Рама готова"));
    assert(!automaticGuideGoal(m));assert(!m.orderAt("train","repair"));m=restore(serialize(m));assert(m.trainFrameBuilt&&!m.battle);
    m.purchase("repair");for(let i=0;i<35;i++)step(m);
    assert(m.trainFrameBuilt&&!m.battle);assert(!m.orderAt("train","repair"));assert.equal(m.coins,100);
    // Actual 24th admission, not the test changing a purchase or progress flag.
    m.served=23;m.heat=95;m.queue=1;m.passengers=[{id:30,x:1292,y:719,state:"wait"}];at(m,SPAWN);assert(m.serve());
    step(m);assert.equal(m.coins,100+B.passengerPay+12);
  }else assert.equal(m.coins,112);
  assert.equal(m.phase,3);assert.equal(m.battle.repair,1);assert.equal(m.battle.rest,B.openingAlarmSec);
  assert.deepEqual(m.costFor("repair"),partCost(1));assert(!m.orderAt("train","repair"));
  assert.deepEqual(m.stock,{wood:6,scrap:5,coal:B.trainCoalReserve});
  m=restore(serialize(m));at(m,SPAWN);const cash=m.coins;step(m);assert.equal(m.battle.repair,1);assert.equal(m.coins,cash);
}
console.log("PASS real first payment and save → quiet depot arrow; completed frame before/after 24; quota gate, single bonus, no repeated frame or bypass to third phase.");
