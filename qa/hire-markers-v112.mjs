import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {HireFeedbackFeed,HIRE_MARKER_SECONDS} from "../src/game/hire-feedback.ts";
import {showGuideArrow,guidanceGoal,automaticGuideGoal} from "../src/game/guidance.ts";
import {serialize,restore} from "../src/game/save.ts";
import {SPAWN} from "../src/game/layout.ts";
const m=Object.assign(new AlphaShift(),{phase:2,fixed:true,fuelled:true,heat:100,age:10,served:5,coins:1000,
 stock:{wood:500,scrap:500,coal:500},bag:{wood:500,scrap:500,coal:500},passengers:[],queue:0});
const feed=new HireFeedbackFeed(),step=()=>m.tick(.05,0,0);feed.reset(m);
function pay(key){
 Object.assign(m,SPAWN);step();
 const pad=m.pads.find(p=>p.key===key);assert(pad,key);Object.assign(m,{x:pad.x,y:pad.y});m.purchase(key);
 const total=()=>m.crew.length+(m.battle?.archers.length??0)+Number(!!m.battle?.cart);
 const prev=total();for(let i=0;i<200&&total()===prev;i++)step();
 assert.equal(total(),prev+1,key);
}
function observe(kind,slot){
 feed.observe(m);const e=feed.markers.at(-1);assert(e);assert.equal(e.kind,kind);assert.equal(e.slot,slot);
 if(kind!=="archer"&&kind!=="freight")assert.equal(m.crew[slot].job,kind);
}
assert(showGuideArrow(m));assert.equal(guidanceGoal(m).action,"cook");assert(!feed.observe(m));assert.equal(feed.markers.length,0);
pay("porter");observe("porter",0);assert(showGuideArrow(m));assert.equal(guidanceGoal(m).action,"cook");
pay("cook");observe("cook",1);assert(showGuideArrow(m));assert.equal(guidanceGoal(m).action,"stoker");
pay("stoker");observe("stoker",2);assert(showGuideArrow(m));assert.equal(m.phase,2);assert(m.trainUnlocked);assert.equal(automaticGuideGoal(m).site,"train");
pay("porter2");observe("porter",3);assert.equal(automaticGuideGoal(restore(serialize(m))).site,"train");
m.served=24;assert(m.trainUnlocked);assert(showGuideArrow(m));assert.equal(m.phase,2);
m.phase=3;m.battle=new Battle();m.battle.repair=1;m.battle.rest=1000;m.battle.archerTower=true;assert(showGuideArrow(m));
pay("mechanic");pay("mechanic2");
// Newly observed together: both appear now rather than queueing visually.
observe("mechanic",5);assert.deepEqual(feed.markers.slice(-2).map(e=>[e.kind,e.slot,e.born]),[["mechanic",4,m.age],["mechanic",5,m.age]]);
pay("archer");observe("archer",0);pay("archer");observe("archer",1);pay("archer");observe("archer",2);
pay("cart");observe("freight",0);
const size=feed.markers.length;assert(size>0);feed.observe(m);assert.equal(feed.markers.length,size);
m.age+=HIRE_MARKER_SECONDS+.01;feed.observe(m);assert.equal(feed.markers.length,0);
const loaded=restore(serialize(m));feed.reset(loaded);assert(!feed.observe(loaded));assert.equal(feed.markers.length,0);
const fresh=new AlphaShift();feed.reset(fresh);assert(!feed.observe(fresh));assert.equal(feed.markers.length,0);assert(showGuideArrow(fresh));
console.log("PASS all ten real hire slots (including simultaneous notices), independent expiry, silent loaded roster; phase-2 arrow targets train after all three roles.");
