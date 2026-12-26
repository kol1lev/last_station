import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PhaseCue,CUE_DEVELOPMENT_SEC,CUE_SIEGE_SEC} from "../src/game/phase-cue.ts";
import {AlphaShift} from "../src/game/alpha.ts";
import {restore,serialize} from "../src/game/save.ts";
import {hire} from "../src/game/crew.ts";
const m=Object.assign(new AlphaShift(),{fixed:true,fuelled:true,heat:100,served:4,queue:1,passengers:[{id:1,x:1292,y:719,state:"wait"}],stoveBuild:{wood:2,scrap:1}});
const cue=new PhaseCue();cue.reset(m.phase);
assert.equal(cue.update(m.phase,10).kind,undefined);assert(m.serve());assert.equal(m.phase,2);const state=serialize(m);
let f=cue.update(m.phase,20);assert.equal(f.kind,"development");assert.equal(f.reveal,0);assert.equal(f.strength,0);
f=cue.update(m.phase,20.4);assert(Math.abs(f.reveal-.5)<1e-8&&f.strength===1);
f=cue.update(m.phase,20.85);assert.equal(f.reveal,1);assert.equal(f.strength,1);
assert.equal(CUE_DEVELOPMENT_SEC,4.8);assert.equal(CUE_SIEGE_SEC,2.4);
f=cue.update(m.phase,23.6);assert.equal(f.kind,"development");assert.equal(f.strength,1);
f=cue.update(m.phase,24.5);assert.equal(f.kind,"development");assert(f.strength>0&&f.strength<1);
f=cue.update(m.phase,20+CUE_DEVELOPMENT_SEC+.1);assert.equal(f.kind,undefined);assert.equal(serialize(m),state);
// A genuine 24th admission plus staff unlocks the first physical part; only
// the completed ledger creates the second presentation cue.
m.crew=[hire("cook"),hire("stoker"),hire("porter")];m.crew.forEach(w=>w.wait=100);m.served=23;m.queue=1;m.passengers=[{id:2,x:1292,y:719,state:"wait"}];assert(m.serve());assert.equal(m.phase,2);m.stock={wood:24,scrap:21,coal:30};const pad=m.pads.find(p=>p.key==="repair");Object.assign(m,{x:pad.x,y:pad.y});for(let i=0;i<400&&!m.battle;i++)m.tick(.05,0,0);assert.equal(m.phase,3);assert.equal(m.battle.repair,1);
f=cue.update(m.phase,24);assert.equal(f.kind,"siege");assert.equal(f.strength,0);
f=cue.update(m.phase,24.4);assert.equal(f.strength,1);
f=cue.update(m.phase,24+CUE_SIEGE_SEC-.3);assert(f.strength>0&&f.strength<1);
f=cue.update(m.phase,24+CUE_SIEGE_SEC+.1);assert.equal(f.kind,undefined);
assert.equal(cue.update(m.phase,40).kind,undefined);
// No phase-3 replay on loading, pause/cancel, or new-game reset.
const loaded=restore(serialize(m)),reload=new PhaseCue();reload.reset(loaded.phase);assert.equal(reload.update(loaded.phase,loaded.age).kind,undefined);
reload.reset(2);assert.equal(reload.update(3,1).kind,"siege");assert.equal(reload.update(3,1.5,true).kind,undefined);assert.equal(reload.update(3,1.5).kind,undefined);
reload.reset(1);assert.equal(reload.update(1,0).kind,undefined);assert.equal(reload.update(2,10).kind,"development");
assert.equal(reload.update(2,11,true).kind,undefined);assert.equal(reload.update(2,11.1).kind,undefined);
reload.reset(2);assert.equal(reload.update(2,12).kind,undefined);
for(const n of ["hall","hall-cold","hall-glow"]){const x=readFileSync(new URL(`../public/art/${n}.svg`,import.meta.url),"utf8");assert.match(x,/width="196" height="151" viewBox="0 0 196 151"/);}
const cold=readFileSync(new URL("../public/art/hall-cold.svg",import.meta.url),"utf8"),warm=readFileSync(new URL("../public/art/hall.svg",import.meta.url),"utf8");assert.notEqual(cold,warm);assert.equal((cold.match(/<polygon/g)||[]).length,(warm.match(/<polygon/g)||[]).length);
const css=readFileSync(new URL("../src/style.css",import.meta.url),"utf8");assert.match(css,/#field::before,#field::after\{[^}]*pointer-events:none/);assert.match(css,/data-phase-cue="siege"/);
console.log("PASS phase cues exact transitions/reveal/expiry, no change to serialized gameplay, cancel on pause/reload, matching station assets and nonblocking CSS");
