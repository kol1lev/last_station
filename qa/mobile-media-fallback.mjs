import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { StationSound } from "../src/game/sound.ts";

const memory=new Map();
Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
  getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),
}});
const listeners=new Map();
Object.defineProperty(globalThis,"document",{configurable:true,value:{
  hidden:false,addEventListener(type,cb){listeners.set(type,cb);},
}});
const setUA=(ios)=>Object.defineProperty(globalThis,"navigator",{configurable:true,value:{
  userAgent:ios?"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/140.0 Mobile/15E148":"Mozilla/5.0 Chrome/140",
  platform:ios?"iPhone":"Linux",maxTouchPoints:ios?5:0,
}});
const settle=()=>new Promise(r=>setTimeout(r,0));
let inGesture=false,gestureId=0;
const tap=fn=>{inGesture=true;gestureId++;try{fn();}finally{inGesture=false;}};
const logs=[];
class FakeMedia extends EventTarget {
  static instances=[];
  static failCount=0;
  #src="";
  preload="";muted=false;loop=false;paused=true;ended=false;authorized=false;
  constructor(){super();this.id=FakeMedia.instances.length;FakeMedia.instances.push(this);}
  setAttribute(){}
  set src(v){this.#src=v;this.paused=true;this.ended=false;}
  get src(){return this.#src;}
  play(){
    const bytes=Buffer.from(this.src.split(",")[1]??"","base64");
    assert.equal(bytes.toString("ascii",0,4),"RIFF");
    assert.equal(bytes.toString("ascii",8,12),"WAVE");
    const samples=(bytes.length-44)/2;
    let peak=0;for(let i=44;i<bytes.length;i+=2)peak=Math.max(peak,Math.abs(bytes.readInt16LE(i)));
    logs.push({id:this.id,loop:this.loop,inGesture,gestureId,peak,samples});
    if(FakeMedia.failCount>0){FakeMedia.failCount--;return Promise.reject(new Error("NotAllowedError"));}
    if(!inGesture&&!this.authorized)return Promise.reject(new Error("NotAllowedError"));
    this.authorized=true;this.paused=false;this.ended=false;
    if(!this.loop&&peak===0)queueMicrotask(()=>{this.paused=true;this.ended=true;this.dispatchEvent(new Event("ended"));});
    return Promise.resolve();
  }
  pause(){if(!this.paused){this.paused=true;this.dispatchEvent(new Event("pause"));}}
  finish(){this.paused=true;this.ended=true;this.dispatchEvent(new Event("ended"));}
}
Object.defineProperty(globalThis,"Audio",{configurable:true,value:FakeMedia});
class StalledContext {
  static instances=[];
  state="suspended";sampleRate=8000;destination={};sources=[];
  constructor(){StalledContext.instances.push(this)}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  createBuffer(_c,length,_sr){return{length,getChannelData(){return new Float32Array(length)}};}
  createBufferSource(){return {connect(){},start(){},stop(){},disconnect(){},onended:null};}
  resume(){return new Promise(()=>{});}
  close(){this.state="closed";return Promise.resolve();}
  suspend(){this.state="suspended";return Promise.resolve();}
}
Object.defineProperty(globalThis,"window",{configurable:true,value:{AudioContext:StalledContext}});
const m=new AlphaShift();
function strike(sound){
  const n=m.nodes.find(n=>n.resource==="wood");n.hp=n.maxHp;
  m.x=n.x;m.y=n.y;m.age+=.4;
  assert(m.gatherAt(n.x,n.y,"wood",1)>0);
  sound.observe(m,true);
}

// True iOS user agents go straight to two media elements; no waiting on a
// permanently suspended AudioContext and no duplicate WebAudio output.
setUA(true);
const s=new StationSound();
s.reset(m);s.setActive(false);
tap(()=>s.unlock(true));
assert.equal(FakeMedia.instances.length,0,"intro cannot allocate or play media");
s.setActive(true);
tap(()=>s.unlock(true));await settle();
assert.equal(StalledContext.instances.length,0);
assert.equal(FakeMedia.instances.length,2);
assert(!s.needsUnlock);
const [wind,fx]=FakeMedia.instances;
const first=logs.slice();
assert(first.some(e=>e.loop&&e.peak>100&&e.inGesture));
assert(first.some(e=>!e.loop&&e.peak===0&&e.inGesture));
assert.equal(first[0].gestureId,first[1].gestureId,"both media elements must prime within one real tap");
strike(s);await settle();
assert(logs.some(e=>e.id===fx.id&&!e.inGesture&&e.peak>100&&e.samples>1000),"a real wood strike must play on the reused authorized media element");
assert.equal(FakeMedia.instances.length,2,"no dynamically allocated voice per hit");
// Routine gameplay input and phase changes must not restart a healthy bed.
const windSource=wind.src,windPlays=logs.filter(e=>e.id===wind.id).length;
for(let i=0;i<15;i++){tap(()=>s.unlock());s.observe(m,true);}
m.phase=2;s.observe(m,true);m.phase=3;s.observe(m,true);await settle();
assert.equal(wind.src,windSource,"phase change cannot replace the wind file");
assert.equal(logs.filter(e=>e.id===wind.id).length,windPlays,"ordinary input and phase transitions do not play/restart wind");
const wav=Buffer.from(windSource.split(",")[1],"base64"),pcm=[];
for(let i=44;i<wav.length;i+=2)pcm.push(wav.readInt16LE(i)/32768);
assert.equal(pcm.length,12*22050);
const rms=a=>Math.sqrt(a.reduce((sum,v)=>sum+v*v,0)/a.length),halfSecond=11025;
const windows=Array.from({length:24},(_,i)=>rms(pcm.slice(i*halfSecond,(i+1)*halfSecond)));
assert(Math.min(...windows)>0.7*Math.max(...windows),"stationary bed, no cyclic dropouts");
assert(rms(pcm)<.013,"quiet media ambience");
const seamDelta=Math.abs(pcm[0]-pcm.at(-1));
assert(seamDelta<.005,"crossfade has no sharp boundary discontinuity");
console.log("PASS stable wind source, no gesture/phase churn, 12s PCM RMS",rms(pcm).toFixed(5),"window range",Math.min(...windows).toFixed(5),Math.max(...windows).toFixed(5),"seam delta",seamDelta.toFixed(5));
// Model iOS media interruption: don’t fight the active SFX for output; resume
// once it is done, then keep playing rather than retrying each frame.
wind.pause();s.observe(m,true);
assert(wind.paused,"wind retry waits until current effect finishes");
fx.finish();s.observe(m,true);await settle();
assert(!wind.paused,"unexpected pause recovers after SFX finishes");
const healed=logs.filter(e=>e.id===wind.id).length;
for(let i=0;i<25;i++)s.observe(m,true);
assert.equal(logs.filter(e=>e.id===wind.id).length,healed);
m.phase=1;s.observe(m,true);

fx.finish();
s.setMuted(true);assert(wind.paused&&fx.paused);
const mutedCount=logs.length;strike(s);assert.equal(logs.length,mutedCount);
assert(JSON.parse(memory.get("sever.station.audio.v1")).muted);
s.setMuted(false);tap(()=>s.unlock(true));await settle();
assert(!s.needsUnlock&&!wind.paused);
s.setActive(false);assert(wind.paused&&fx.paused);
s.setActive(true);tap(()=>s.unlock(true));await settle();
assert(!wind.paused);
document.hidden=true;listeners.get("visibilitychange")();assert(wind.paused&&fx.paused);
document.hidden=false;listeners.get("visibilitychange")();await settle();assert(!wind.paused);

// PCM, not programmatic HTMLMediaElement.volume, controls actual iOS output.
let prior=logs.filter(x=>x.id===wind.id&&x.peak>0).at(-1).peak;
s.setVolume(.2);await settle();
const after=logs.filter(x=>x.id===wind.id&&x.peak>0).at(-1).peak;
assert(after<prior*.6,"PCM volume decreases in media fallback");
s.setVolume(0);assert(wind.paused&&fx.paused);
console.log("PASS iPhone prior volume, stable two-element media engine, same trusted-tap authorization, real gameplay WAV, mute/pause/hide and PCM volume");

// Desktop with a genuinely stalled AudioContext retains yellow pending state
// until an explicit retry switches to the independent media path.
memory.clear();setUA(false);
const desktop=new StationSound();desktop.reset(m);
tap(()=>desktop.unlock(true));
assert.equal(StalledContext.instances.length,1);assert(desktop.needsUnlock);
const old=StalledContext.instances[0];
tap(()=>desktop.unlock(true));await settle();
assert.equal(old.state,"closed");assert(!desktop.needsUnlock);
desktop.setActive(false);

// Media play() rejection must retain unmuted intent and pending/retry state,
// not silently toggle mute or create duplicate media elements.
memory.clear();setUA(true);
const reject=new StationSound();reject.reset(m);
FakeMedia.failCount=1;
tap(()=>reject.unlock(true));await settle();
assert(reject.needsUnlock&&!reject.muted);
const count=FakeMedia.instances.length;
tap(()=>reject.unlock(true));await settle();
assert(!reject.needsUnlock&&!reject.muted);
assert.equal(FakeMedia.instances.length,count);
reject.setActive(false);
console.log("PASS indefinitely hung WebAudio switches on explicit retry, one media engine, rejected media gesture stays unmuted/pending and retries same elements");
