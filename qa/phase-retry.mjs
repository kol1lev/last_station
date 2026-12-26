import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { B } from "../src/game/balance.ts";
import { POINTS } from "../src/game/layout.ts";
import { hire } from "../src/game/crew.ts";
import { StationMetrics } from "../src/analytics.ts";
import { capturePhaseCheckpoint, repeatPhase, restoreSession, serialize, restore, persist, readShiftSession, clearShift } from "../src/game/save.ts";

// Real save envelope and reload path; no external storage or telemetry.
const store=new Map(),key="sever.station.shift.v1";
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const exact=(actual,expected)=>{
 for(const k of ["phase","x","y","age","heat","coins","served","queue","clock","work","fixed","fuelled","pack","bottomless","sword","stokerBoost","cookCart","tutorialDone","tutorialUpgradeAt","tutorialUpgradeBaseline","tutorialSwordDone","bag","stock","toolLevels","crew","stoveBuild","construction"])
   assert.deepEqual(actual[k],expected[k],k);
 assert.deepEqual(actual.nodes.map(n=>[n.id,n.hp,n.regrow]),expected.nodes.map(n=>[n.id,n.hp,n.regrow]));
 assert.deepEqual(actual.drops,expected.drops);
 if(expected.battle)for(const k of ["wave","rest","aliveTime","integrity","repair","cart","cartPhase","archerTower","archers","structures","monsters","forts"])
   assert.deepEqual(actual.battle[k],expected.battle[k],"battle."+k);
};
const tick=(m,t=.05)=>m.tick(t,0,0);
const failCold=m=>{m.heat=0;tick(m);assert(m.lost);};
const failSiege=m=>{m.battle.integrity=.01;m.battle.monsters=[{id:999,x:POINTS.hall.x+2,y:POINTS.hall.y+43,hp:50,maxHp:50,speed:35,passed:true,structureHandled:true}];tick(m,.08);assert(m.lost&&m.battle.failed);};
let m=new AlphaShift(),cp=capturePhaseCheckpoint(m),original=restore(cp.snapshot);
assert.equal(cp.kind,"entry");assert.equal(cp.phase,1);assert.equal(original.age,0);
assert.equal(repeatPhase(m,cp),undefined,"Living attempts may not farm a checkpoint");
persist(m,cp);let reload=readShiftSession();assert.equal(reload.checkpoint.snapshot,cp.snapshot);
m.coins=31;m.bag.wood=7;failCold(m);persist(m,cp);
reload=readShiftSession();assert(reload.shift.lost);assert.equal(reload.shift.coins,31);assert.equal(restore(serialize(m)),undefined,"Legacy parser still rejects defeat");
let retry=repeatPhase(reload.shift,reload.checkpoint);assert(retry);exact(retry.shift,original);assert.notEqual(retry.shift.runId,m.runId);assert.equal(retry.shift.attemptStartAge,0);
assert.equal(retry.checkpoint.snapshot,cp.snapshot);assert.equal(retry.checkpoint.runId,retry.shift.runId);
failCold(retry.shift);let again=repeatPhase(retry.shift,retry.checkpoint);assert(again);exact(again.shift,original);assert.notEqual(again.shift.runId,retry.shift.runId);

const rows=[],metrics=new StationMetrics(e=>rows.push(e));
m=new AlphaShift();cp=capturePhaseCheckpoint(m);metrics.begin(m,false);
// Execute the actual first-phase final admission, not a synthetic phase assignment.
m.fixed=m.fuelled=true;m.stoveBuild={wood:2,scrap:1};m.heat=70;m.age=41.25;
m.served=B.firstGuests-1;m.queue=2;m.passengers=[{id:11,x:POINTS.hall.x+32,y:POINTS.hall.y+27,state:"wait"},{id:12,x:POINTS.hall.x+57,y:POINTS.hall.y+27,state:"wait"}];
m.coins=18;m.x=POINTS.hall.x;m.y=POINTS.hall.y+22;m.bag={wood:2,coal:3,scrap:1};metrics.observe(m);
assert(m.serve());assert.equal(m.phase,2);
const cp2=capturePhaseCheckpoint(m,cp);assert.equal(cp2.phase,2);assert.notEqual(cp2.snapshot,cp.snapshot);
metrics.observe(m);const state2=restore(cp2.snapshot);assert.equal(state2.coins,24);assert.equal(state2.heat,84);
m.tick(.05,0,0);assert.strictEqual(capturePhaseCheckpoint(m,cp2),cp2,"Later ticks cannot overwrite entry");
// Development fixture reaches the real 24th admission, then pays the first physical train part.
m.x=POINTS.hall.x+18;m.y=POINTS.hall.y+20;m.age=188.5;m.heat=97;m.clock=4;
m.served=B.unlockTrainGuests-1;m.queue=3;m.passengers=[{id:21,x:POINTS.hall.x+32,y:POINTS.hall.y+27,state:"wait"},{id:22,x:POINTS.hall.x+57,y:POINTS.hall.y+27,state:"wait"},{id:23,x:POINTS.hall.x+32,y:POINTS.hall.y+50,state:"wait"}];
m.coins=80;m.bag={wood:4,coal:3,scrap:2};m.stock={wood:40,scrap:32,coal:42};m.pack=1;m.toolLevels={wood:1,coal:1};
m.tutorialDone=true;m.tutorialUpgradeAt=41.25;m.tutorialUpgradeBaseline=2;m.tutorialSwordDone=false;
m.crew=[hire("porter"),hire("stoker"),hire("cook")];m.crew[0].x+=21;m.crew[0].y+=18;m.crew[0].load=2;m.crew[0].cargo="wood";m.crew[0].returning=true;m.crew[1].wait=.42;m.crew.forEach(w=>w.wait=100);
const node=m.nodes[3];node.hp=0;node.regrow=5.25;m.drops=[{id:node.id,resource:node.resource,x:node.x+12,y:node.y+9,count:4}];metrics.observe(m);
assert(m.serve());assert.equal(m.phase,2);assert(!m.battle&&m.trainUnlocked);
const framePad=m.pads.find(p=>p.key==="repair");Object.assign(m,{x:framePad.x,y:framePad.y});
for(let i=0;i<400&&!m.battle;i++)tick(m);assert.equal(m.phase,3);assert.equal(m.battle.repair,1);assert.equal(m.battle.rest,B.openingAlarmSec);
const cp3=capturePhaseCheckpoint(m,cp2);metrics.observe(m);
const entry3=restore(cp3.snapshot);assert.equal(entry3.coins,98);assert.deepEqual(entry3.stock,{wood:38,scrap:28,coal:33});assert.equal(entry3.battle.wave,0);
assert.equal(entry3.battle.rest,35);assert.equal(entry3.battle.aliveTime,0);
assert.equal(entry3.tutorialDone,true);assert.equal(entry3.tutorialUpgradeAt,41.25);assert.equal(entry3.tutorialUpgradeBaseline,2);assert.equal(entry3.tutorialSwordDone,false);
persist(m,cp3);reload=readShiftSession();assert.equal(reload.checkpoint.snapshot,cp3.snapshot);
const oldId=m.runId;
// Change the run drastically, including paid upgrades, personnel and waves.
m.tutorialSwordDone=true;m.coins=999;m.bag.wood=77;m.pack=2;m.toolLevels.wood=2;m.crew.push(hire("mechanic"));m.stock.coal=91;m.nodes[3].hp=m.nodes[3].maxHp;m.drops=[];m.battle.wave=5;m.battle.rest=7.4;m.age+=300;m.x+=75;
metrics.observe(m);failSiege(m);metrics.observe(m);metrics.observe(m);metrics.finish(m,"restart");
assert.equal(rows.filter(e=>e.run_id===oldId&&e.event==="run_end").length,1);assert.equal(rows.at(-1).properties.reason,"station_lost");
persist(m,cp3);
reload=readShiftSession();assert(reload.shift.lost&&reload.shift.battle.failed);assert.equal(reload.shift.battle.wave,5);assert.equal(reload.checkpoint.snapshot,cp3.snapshot);
metrics.begin(reload.shift,true);metrics.observe(reload.shift);metrics.finish(reload.shift,"station_lost");
assert.equal(rows.filter(e=>e.run_id===oldId&&e.event==="run_end").length,1);
retry=repeatPhase(reload.shift,reload.checkpoint);assert(retry);exact(retry.shift,entry3);assert.notEqual(retry.shift.runId,oldId);assert.equal(retry.shift.attemptStartAge,entry3.age);
metrics.begin(retry.shift,false,retry.checkpoint.kind);metrics.observe(retry.shift);
const newId=retry.shift.runId;
assert.deepEqual(rows.filter(e=>e.run_id===newId).map(e=>[e.event,e.phase,e.game_seconds,e.properties]),[["run_start",3,0,{start_mode:"phase_retry",checkpoint:"entry"}]]);
const stock={...retry.shift.stock};const coins=retry.shift.coins;tick(retry.shift);assert.equal(retry.shift.coins,coins);assert.deepEqual(retry.shift.stock,stock);assert(retry.shift.battle.rest<35);
retry.shift.age+=2;failCold(retry.shift);metrics.observe(retry.shift);
assert.equal(rows.at(-1).event,"run_end");assert.equal(rows.at(-1).game_seconds,2);assert.equal(rows.at(-1).properties.reason,"cold");
persist(retry.shift,retry.checkpoint);reload=readShiftSession();again=repeatPhase(reload.shift,reload.checkpoint);exact(again.shift,entry3);
assert.notEqual(again.shift.runId,newId);assert.equal(again.checkpoint.snapshot,cp3.snapshot);
metrics.begin(again.shift,false,again.checkpoint.kind);assert.equal(rows.at(-1).game_seconds,0);
assert.equal(rows.filter(e=>e.event==="phase_enter"&&e.run_id===oldId).length,2);
assert.equal(rows.filter(e=>e.event==="phase_enter"&&e.run_id!==oldId).length,0);
assert.equal(rows.filter(e=>e.event==="worker_hired"&&e.run_id!==oldId).length,0);
assert.equal(rows.filter(e=>e.event==="first_guest"&&e.run_id!==oldId).length,0);

// The transition inside a real simulation tick does not consume even a
// fraction of the opening alarm before the phase-III camera tour.
const boundary=Object.assign(new AlphaShift(),{phase:2,fixed:true,fuelled:true,heat:100,served:B.unlockTrainGuests,queue:0,passengers:[],crew:[hire("cook"),hire("stoker"),hire("porter")],stock:{wood:24,scrap:21,coal:30}});
boundary.crew.forEach(w=>w.wait=100);tick(boundary,.05);assert(boundary.trainUnlocked&&boundary.phase===2&&!boundary.battle);
const boundaryPad=boundary.pads.find(p=>p.key==="repair");Object.assign(boundary,{x:boundaryPad.x,y:boundaryPad.y});for(let i=0;i<400&&!boundary.battle;i++)tick(boundary,.05);assert.equal(boundary.phase,3);assert.equal(boundary.battle.repair,1);assert.equal(boundary.battle.rest,B.openingAlarmSec);assert.equal(boundary.battle.aliveTime,0);
const boundaryCheckpoint=capturePhaseCheckpoint(boundary);
assert.equal(restore(boundaryCheckpoint.snapshot).battle.rest,B.openingAlarmSec);
tick(boundary,.05);assert(boundary.battle.rest<B.openingAlarmSec);

// A v95 mid-phase active save has no authentic entry to recover. Keep the
// first validated loaded state, never invent resources or restart the waves.
const legacy=restore(cp3.snapshot);legacy.age+=55;legacy.coins=27;legacy.stock.scrap=1;legacy.battle.wave=2;legacy.battle.rest=13.5;
const oldSave=serialize(legacy);let legacySession=restoreSession(oldSave);assert.equal(legacySession.checkpoint.kind,"legacy");
assert.equal(restore(legacySession.checkpoint.snapshot).battle.wave,2);
persist(legacySession.shift,legacySession.checkpoint);legacySession.shift.age+=11;legacySession.shift.coins=55;
persist(legacySession.shift,legacySession.checkpoint);reload=readShiftSession();assert.equal(reload.checkpoint.snapshot,legacySession.checkpoint.snapshot);
failCold(reload.shift);retry=repeatPhase(reload.shift,reload.checkpoint);assert.equal(retry.shift.coins,27);assert.equal(retry.shift.battle.wave,2);assert.equal(retry.shift.battle.rest,13.5);
assert.equal(retry.checkpoint.kind,"legacy");
// Mismatched and malformed checkpoints cannot replay another shift or grant defaults.
const bad=JSON.parse(serialize(legacy,legacySession.checkpoint));bad.checkpoint.runId="other-attempt";
assert.equal(restoreSession(JSON.stringify(bad)).checkpoint.kind,"legacy");
legacy.lost=true;
const lostBad=JSON.parse(serialize(legacy,legacySession.checkpoint));lostBad.checkpoint.snapshot="{not json";
const unusable=restoreSession(JSON.stringify(lostBad));assert(unusable.shift.lost);assert.equal(unusable.checkpoint,undefined);assert.equal(repeatPhase(unusable.shift,unusable.checkpoint),undefined);
// Full restart is separate and victory clears the entire session.
clearShift();assert.equal(readShiftSession(),undefined);const fresh=new AlphaShift();assert.equal(fresh.phase,1);assert.equal(fresh.coins,0);assert.equal(fresh.age,0);assert.notEqual(fresh.runId,oldId);
fresh.done=true;persist(fresh,capturePhaseCheckpoint(fresh));assert.equal(store.has(key),false);
console.log("PASS phase-entry snapshots, physical saved resources/actors/waves/timers, cold and siege defeat reload, repeated retries, fresh run IDs/attempt clock/no replayed achievements, legacy fallback and full restart/victory.");
