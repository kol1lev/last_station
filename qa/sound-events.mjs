import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { Battle } from "../src/game/battle.ts";
import { POINTS } from "../src/game/layout.ts";
import { StationSoundEvents,StationSound } from "../src/game/sound.ts";

const kinds=c=>c.map(x=>x.kind).sort();
const m=new AlphaShift(),events=new StationSoundEvents();
events.reset(m);
assert.deepEqual(events.observe(m),[]);
function moveStrike(r){
  const n=m.nodes.find(x=>x.resource===r&&x.hp>0);
  m.x=n.x;m.y=n.y;m.age+=.25;
  assert(m.gatherAt(n.x,n.y,r,1)>0);
}
for(const [r,k] of [["wood","wood"],["coal","coal"],["scrap","ore"]]){
  moveStrike(r);
  const got=events.observe(m);
  assert.deepEqual(kinds(got),[k]);
  assert(got[0].gain>.9);
  assert.deepEqual(events.observe(m),[],"a frame must not replay a strike");
}
moveStrike("wood");
assert.deepEqual(events.observe(m,false),[]);
assert.deepEqual(events.observe(m,true),[],"replaying a paused/muted strike");
const far=m.nodes.find(x=>x.resource==="wood"&&x.hp>0);
m.age+=.25;m.x=far.x+400;m.y=far.y;
assert(m.gatherAt(far.x,far.y,"wood",1)>0);
const distant=events.observe(m);
assert(distant[0]?.gain<.1&&distant[0]?.pan<0,"distance and pan must reflect actual strike position");
m.fixed=true;m.fuelled=true;m.heat=100;
for(let i=0;i<220&&!m.passengers.some(p=>p.state==="wait");i++)m.tick(.05,0,0);
events.reset(m);
assert(m.serve());
assert.deepEqual(kinds(events.observe(m)),["coin"]);
assert.deepEqual(events.observe(m),[]);
m.age+=.5;m.x=POINTS.workshop.x;m.y=POINTS.workshop.y;m.construction.push({site:"workshop",key:"sword",label:"test order",progress:0,total:2,remaining:{wood:2,scrap:0,coins:0}});
assert.deepEqual(events.observe(m),[]);
m.age+=.25;m.construction[0].progress=1;
assert.deepEqual(kinds(events.observe(m)),["build"]);
m.age+=.25;m.construction=[];
assert.deepEqual(kinds(events.observe(m)),["build"]);
assert.deepEqual(events.observe(m),[]);
m.age+=2;m.phase=3;m.battle=new Battle();
assert.deepEqual(kinds(events.observe(m)),["warning"]);
m.age+=2;m.battle.wave++;
assert.deepEqual(kinds(events.observe(m)),["warning"]);
m.age+=.5;m.x=POINTS.hall.x;m.y=POINTS.hall.y;
m.battle.monsters=[{id:1,x:m.x+10,y:m.y,hp:100,maxHp:100,speed:0}];
m.battle.melee(1,m.x,m.y,1);
assert.deepEqual(kinds(events.observe(m)),["melee"]);
assert.deepEqual(events.observe(m),[]);
m.age+=.5;m.battle.aliveTime+=.25;
m.battle.hits.push({id:1,x:m.x+12,y:m.y,time:m.battle.aliveTime,source:"archer"});
assert.deepEqual(kinds(events.observe(m)),["archer"]);
m.age+=.5;m.battle.repair++;
assert.deepEqual(kinds(events.observe(m)),["build"]);
m.age+=2;m.battle.structures.hall=5;events.observe(m);
m.age+=.25;m.battle.restoreStructure("hall");
assert.deepEqual(kinds(events.observe(m)),["build"]);
m.age+=2;m.battle.departure=0;
assert.deepEqual(kinds(events.observe(m)),["train"]);
assert.deepEqual(events.observe(m),[]);
events.reset(m);
assert.deepEqual(events.observe(m),[],"restored snapshots must not emit historical events");

const fresh=new AlphaShift();
events.observe(fresh);
assert.deepEqual(events.observe(fresh),[],"new game baseline");
console.log("PASS real harvest/service/combat, completion/repair, warning/departure, attenuation, cooldown and no replay");

// Fake only the browser boundary. WebAudio code still creates its real
// procedural sample buffers and tracks source lifecycle on this interface.
class FakeNode {
  gain={value:1};pan={value:0};playbackRate={value:1};
  connect(){} disconnect(){}
}
class FakeSource extends FakeNode{
  loop=false;buffer=null;onended=null;running=false;
  constructor(owner){super();this.owner=owner;}
  start(){this.running=true;this.owner.sources.push(this);}
  stop(){this.running=false;}
}
class FakeContext{
  state="suspended";sampleRate=8000;destination={};sources=[];
  static instances=[];
  constructor(){FakeContext.instances.push(this);}
  createGain(){return new FakeNode();}
  createStereoPanner(){return new FakeNode();}
  createBuffer(_channels,length,_rate){
    const signal=new Float32Array(length);
    return{getChannelData(){return signal;}};
  }
  createBufferSource(){return new FakeSource(this);}
  resume(){this.state="running";return Promise.resolve();}
  suspend(){this.state="suspended";return Promise.resolve();}
}
const memory=new Map();
Object.defineProperty(globalThis,"window",{value:{AudioContext:FakeContext},configurable:true});
Object.defineProperty(globalThis,"localStorage",{value:{
  getItem:k=>memory.get(k)??null,
  setItem:(k,v)=>memory.set(k,v),
},configurable:true});
let listener;
Object.defineProperty(globalThis,"document",{value:{
  hidden:false,addEventListener(_type,cb){listener=cb;},
},configurable:true});
const settle=()=>new Promise(resolve=>queueMicrotask(resolve));
const sound=new StationSound(),sim=new AlphaShift();
sound.reset(sim);
assert.equal(sound.volume,.55);assert.equal(sound.muted,false);
const strike=()=>{
  const n=sim.nodes.find(q=>q.resource==="wood");
  n.hp=n.maxHp;
  sim.x=n.x;sim.y=n.y;sim.age+=.3;
  assert(sim.gatherAt(n.x,n.y,"wood",1)>0);
  sound.observe(sim,true);
};
strike();
assert.equal(FakeContext.instances.length,0,"no audio context before gesture");
sound.unlock();await settle();
const ctx=FakeContext.instances[0];
assert(ctx);
assert.equal(ctx.sources.filter(s=>s.loop&&s.running).length,1);
assert.equal(ctx.sources.filter(s=>!s.loop).length,0,"no replay when unlocking");
strike();
assert.equal(ctx.sources.filter(s=>!s.loop&&s.running).length,1);
const first=ctx.sources.find(s=>!s.loop);
assert(first.buffer.getChannelData(0).some(v=>v!==0));
sound.observe(sim,true);
assert.equal(ctx.sources.filter(s=>!s.loop&&s.running).length,1);
for(let i=0;i<30;i++)strike();
assert.equal(ctx.sources.filter(s=>!s.loop&&s.running).length,12,"hard one-shot concurrency limit");
sound.setMuted(true);await settle();
assert(!ctx.sources.some(s=>s.running));
assert.equal(ctx.state,"suspended");
const count=ctx.sources.length;strike();
assert.equal(ctx.sources.length,count);
sound.setVolume(.27);assert.equal(sound.volume,.27);
assert.deepEqual(JSON.parse(memory.get("sever.station.audio.v1")),{muted:true,volume:.27});
sound.setMuted(false);await settle();
assert.equal(ctx.sources.filter(s=>s.loop&&s.running).length,1);
sound.observe(sim,true);
assert.equal(ctx.sources.filter(s=>!s.loop&&s.running).length,0,"no muted backlog on unmute");
strike();
sound.setActive(false);
assert(!ctx.sources.some(s=>s.running),"pause stops all active sources immediately");
sound.setActive(true);await settle();
assert(ctx.sources.some(s=>s.loop&&s.running));
document.hidden=true;listener();
assert(!ctx.sources.some(s=>s.running),"hidden document stops wind and all effects");
document.hidden=false;listener();await settle();
assert(ctx.sources.some(s=>s.loop&&s.running));
sound.reset(sim);
assert(!ctx.sources.some(s=>!s.loop&&s.running));
sound.setVolume(0);assert(!ctx.sources.some(s=>s.running));
const saved=new StationSound();assert.equal(saved.volume,0);
Object.defineProperty(globalThis,"localStorage",{get(){throw Error("blocked storage");},configurable:true});
const blocked=new StationSound();assert.equal(blocked.volume,.55);
blocked.setVolume(.2);assert.equal(blocked.volume,.2);
console.log("PASS gesture only, real procedural PCM, one loop, 12 concurrent sources, mute/pause/hide/volume and storage failure");
