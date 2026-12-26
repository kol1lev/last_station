/** Original procedural sound effects and a quiet, non-musical winter wind.
 * Sound never affects simulation, purchases, time, saves, or gameplay balance. */
import type { AlphaShift } from "./alpha.ts";
import { POINTS, ARCHER_TOWER } from "./layout.ts";
import { fortById } from "./perimeter.ts";
import { STRUCTURE_IDS, structurePoint } from "./structures.ts";

export type SoundKind = "wood" | "coal" | "ore" | "coin" | "build" | "melee" | "archer" | "warning" | "train";
export type SoundCue = { kind: SoundKind; gain: number; pan: number };
type Point = { x: number; y: number };

const PREF_KEY = "sever.station.audio.v1";
const DEFAULT_VOLUME = .55;
const MAX_EFFECTS = 12;
const cap = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const validVolume = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? cap(v, 0, 1) : DEFAULT_VOLUME;
const cooldown: Record<SoundKind, number> = {
  wood:.14, coal:.14, ore:.15, coin:.22, build:.16,
  melee:.16, archer:.20, warning:1.25, train:1.8,
};

type Snapshot = {
  run: string;
  age: number;
  phase: number;
  strikeSeq: number;
  hitKeys: Set<string>;
  coins: number;
  served: number;
  stoveBuild: number;
  fixed: boolean;
  orders: Map<string, { progress:number; remaining:number; site:string }>;
  structureHp: Map<string, number>;
  fortHp: Map<string, number>;
  integrity: number;
  trainParts: number;
  wave: number;
  departure: number;
};

function hitKey(h: { id:number;time:number;source:string }):string {
  return h.source+":"+h.id+":"+h.time;
}
function snapshot(m: AlphaShift): Snapshot {
  const b=m.battle;
  return {
    run:m.runId,age:m.age,phase:m.phase,
    strikeSeq:Math.max(0,...m.strikes.map(s=>s.seq)),
    hitKeys:new Set(b?.hits.map(hitKey)??[]),
    coins:m.coins,served:m.served,stoveBuild:m.stoveBuild.wood+m.stoveBuild.scrap,fixed:m.fixed,
    orders:new Map(m.construction.map(c=>[c.site+":"+c.key,{progress:c.progress,remaining:Math.max(0,c.total-c.progress),site:c.site}])),
    structureHp:new Map(b?STRUCTURE_IDS.map(id=>[id,b.getStructure(id).hp]):[]),
    fortHp:new Map(Object.entries(b?.forts??{}).flatMap(([id,f])=>f?[[id,f.hp] as const]:[])),
    integrity:b?.integrity??0,trainParts:b?.repair??0,wave:b?.wave??0,departure:b?.departure??-1,
  };
}
function sitePoint(id:string):Point|undefined {
  return id==="archerTower"?ARCHER_TOWER:fortById(id)??POINTS[id as keyof typeof POINTS];
}
function localCue(kind:SoundKind, player:Point, source?:Point, intensity=1):SoundCue {
  if(!source)return {kind,gain:intensity,pan:0};
  const dx=source.x-player.x,dy=source.y-player.y,d=Math.hypot(dx,dy);
  // Sound is local to the keeper. A distant working crew is nearly silent.
  return {kind,gain:intensity*cap(1-d/460,.035,1)**1.6,pan:cap(dx/260,-.85,.85)};
}

/** Deterministic edge detector; remembers only the bounded recent simulation
 * events. Observing while inactive still consumes them, preventing backlog. */
export class StationSoundEvents {
  private previous?:Snapshot;
  private last=new Map<SoundKind,number>();
  reset(m:AlphaShift):void {
    this.previous=snapshot(m);
    this.last.clear();
  }
  observe(m:AlphaShift,enabled=true):SoundCue[] {
    const n=snapshot(m),p=this.previous;
    this.previous=n;
    if(!p||n.run!==p.run||n.age<p.age){
      this.last.clear();
      return [];
    }
    // Preserve the strike high-water mark even once the bounded array is empty.
    n.strikeSeq=Math.max(n.strikeSeq,p.strikeSeq);
    if(!enabled)return [];
    const fresh=new Map<SoundKind,SoundCue>();
    const offer=(kind:SoundKind,source?:Point,intensity=1)=>{
      const cue=localCue(kind,m,source,intensity);
      if(cue.gain<.03)return;
      if((this.last.get(kind)??-Infinity)+cooldown[kind]>n.age+1e-6)return;
      const old=fresh.get(kind);
      if(!old||cue.gain>old.gain)fresh.set(kind,cue);
    };
    for(const s of m.strikes){
      if(s.seq>p.strikeSeq&&n.age-s.age<=.75)
        offer(s.resource==="wood"?"wood":s.resource==="coal"?"coal":"ore",s);
    }
    const b=m.battle;
    if(b){
      for(const h of b.hits){
        if(!p.hitKeys.has(hitKey(h))&&b.aliveTime-h.time<=.55)
          offer(h.source==="player"?"melee":"archer",h);
      }
      if(n.wave>p.wave||n.phase===3&&p.phase!==3)offer("warning");
      if(n.departure>=0&&p.departure<0)offer("train",POINTS.train);
      if(p.phase===3){
        for(const [id,hp] of n.structureHp){
          if(hp>(p.structureHp.get(id)??hp)+.1)
            offer("build",structurePoint(id as (typeof STRUCTURE_IDS)[number]),.75);
        }
        for(const [id,hp] of n.fortHp){
          if(hp>(p.fortHp.get(id)??hp)+.1)offer("build",sitePoint(id),.65);
        }
        if(n.integrity>p.integrity+.1)offer("build",POINTS.hall,.7);
        if(n.trainParts>p.trainParts)offer("build",POINTS.train,1);
      }
    }
    if(n.served>p.served||n.coins>p.coins)offer("coin",undefined,.85);
    if(n.stoveBuild>p.stoveBuild||n.fixed&&!p.fixed)offer("build",POINTS.stove);
    for(const [id,current] of n.orders){
      const old=p.orders.get(id);
      if(current.progress>(old?.progress??0)){
        const at=sitePoint(current.site);
        offer("build",at,.65);
      }
    }
    for(const [id,old] of p.orders){
      // The model removes orders only on actual completion.
      if(!n.orders.has(id)){
        const at=sitePoint(old.site);
        offer("build",at,1);
      }
    }
    for(const cue of fresh.values())this.last.set(cue.kind,n.age);
    return [...fresh.values()];
  }
}

type Prefs={muted:boolean;volume:number};
function readPrefs():Prefs {
  try {
    const raw=globalThis.localStorage?.getItem(PREF_KEY);
    if(raw){
      const p=JSON.parse(raw);
      if(p&&typeof p==="object")return {muted:p.muted===true,volume:validVolume(p.volume)};
    }
  }catch{/* Disabled storage does not disable sound. */}
  return {muted:false,volume:DEFAULT_VOLUME};
}

function rng(seed:number):()=>number {
  let x=seed|0;
  return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/2147483648-1;};
}
const TAU=Math.PI*2;
const lengths:Record<SoundKind,number> = {
  wood:.19,coal:.19,ore:.26,coin:.23,build:.24,melee:.27,archer:.29,warning:.78,train:1.55,
};
/** Synthesize a cached one-shot buffer. Each one-shot uses one buffer source
 * only, so the 12-voice cap is also a hard cap on active effect sources. */
function effectSamples(sr:number,kind:SoundKind):Float32Array {
  const len=lengths[kind],out=new Float32Array(Math.ceil(sr*len));
  const rand=rng(32781+kind.charCodeAt(0)*101);
  let lp=0,lp2=0;
  for(let i=0;i<out.length;i++){
    const t=i/sr,u=t/len,n=rand();
    lp+=.14*(n-lp);lp2+=.026*(n-lp2);
    const high=n-lp,mid=lp-lp2;
    const attack=Math.min(1,t/.006),fade=Math.max(0,Math.min(1,(len-t)/.035));
    let sample=0;
    switch(kind){
      case "wood":
        sample=.49*Math.sin(TAU*(110*t-40*t*t))*Math.exp(-21*t)
          +(.38*mid+.17*high)*Math.exp(-31*t);
        break;
      case "coal": {
        const crack=(Math.exp(-28*t)+.65*Math.exp(-34*Math.abs(t-.047))+.5*Math.exp(-42*Math.abs(t-.105)));
        sample=(.35*high+.46*mid+.20*lp)*crack+.14*Math.sin(TAU*82*t)*Math.exp(-20*t);
        break;
      }
      case "ore":
        sample=(.33*Math.sin(TAU*910*t)+.21*Math.sin(TAU*1427*t)*Math.exp(-3*t)+.12*Math.sin(TAU*2263*t))*Math.exp(-12*t)
          +.36*high*Math.exp(-65*t);
        break;
      case "coin":
        sample=.32*Math.sin(TAU*(1340*t+300*t*t))*Math.exp(-13*t)
          +.25*Math.sin(TAU*2061*t)*Math.exp(-18*t)+.18*high*Math.exp(-49*t);
        break;
      case "build": {
        const second=t>.061?t-.061:-1;
        sample=(.42*Math.sin(TAU*168*t)+.23*Math.sin(TAU*330*t)+.33*mid)*Math.exp(-29*t);
        if(second>=0)sample+=(.39*mid+.22*Math.sin(TAU*132*second))*Math.exp(-24*second);
        break;
      }
      case "melee": {
        const impact=Math.max(0,t-.095),swish=Math.sin(Math.PI*cap(t/.135,0,1));
        sample=(.48*mid+.24*high)*swish;
        if(t>.095)sample+=(.40*Math.sin(TAU*115*impact)+.35*mid)*Math.exp(-24*impact);
        break;
      }
      case "archer":
        sample=(.32*Math.sin(TAU*(420*t-230*t*t))+.22*Math.sin(TAU*823*t))*Math.exp(-17*t)
          +(.38*mid+.20*high)*Math.sin(Math.PI*cap(t/.17,0,1))*.8;
        break;
      case "warning": {
        const v=Math.sin(Math.PI*u)**.60;
        const f=TAU*(155*t+34*t*t);
        sample=(.42*Math.sin(f)+.17*Math.sin(f*2.01)+.18*mid)*v*(1+.12*Math.sin(TAU*8*t));
        break;
      }
      case "train": {
        const blast=Math.sin(Math.PI*cap((t-.10)/1.20,0,1))**.85;
        const steam=Math.sin(Math.PI*cap(t/len,0,1))**.70;
        const f=TAU*(560*t+31*t*t+8*Math.sin(t*4));
        sample=steam*(.31*mid+.18*high)+blast*(.30*Math.sin(f)+.13*Math.sin(f*1.52));
        break;
      }
    }
    out[i]=cap(sample*attack*fade,-.9,.9);
  }
  return out;
}
function createEffect(ctx:AudioContext,kind:SoundKind):AudioBuffer {
  const rate=ctx.sampleRate||44100,pcm=effectSamples(rate,kind),b=ctx.createBuffer(1,pcm.length,rate);
  b.getChannelData(0).set(pcm);return b;
}
function windSamples(rate:number):Float32Array {
  // A stationary filtered noise bed; the long period avoids repeated audible
  // gusts and reduces platform decoder wrap transitions. Pre-roll removes
  // the filter's startup ramp. The final overlap ends at the sample directly
  // preceding the first sample of the next loop (not a fade to silence).
  const n=Math.ceil(rate*12),seam=Math.ceil(rate*.25),raw=new Float32Array(n+seam),random=rng(0x851ca29);
  let slow=0,fast=0;
  for(let i=-Math.ceil(rate*.25);i<raw.length;i++){
    const r=random();
    slow+=.004*(r-slow);fast+=.055*(r-fast);
    if(i>=0)raw[i]=cap((fast-slow)*1.75+slow*.8,-.65,.65);
  }
  const a=raw.slice(seam);
  for(let j=0;j<seam;j++){
    const angle=(j+.5)/seam*Math.PI/2;
    a[n-seam+j]=raw[n+j]*Math.cos(angle)+raw[j]*Math.sin(angle);
  }
  return a;
}
function createWind(ctx:AudioContext):AudioBuffer {
  const rate=ctx.sampleRate||44100,pcm=windSamples(rate),b=ctx.createBuffer(1,pcm.length,rate);
  b.getChannelData(0).set(pcm);return b;
}

const MEDIA_RATE=22050;
/** Portable mono PCM16 WAV. No network, file, protected sample, or WebAudio
 * dependency: it is the exact same procedural synthesis as the primary engine. */
function wavData(samples:Float32Array,level:number):string {
  const bytes=new Uint8Array(44+samples.length*2),v=new DataView(bytes.buffer);
  const str=(offset:number,t:string)=>{for(let i=0;i<t.length;i++)bytes[offset+i]=t.charCodeAt(i);};
  str(0,"RIFF");v.setUint32(4,bytes.length-8,true);str(8,"WAVE");str(12,"fmt ");
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,MEDIA_RATE,true);v.setUint32(28,MEDIA_RATE*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,"data");
  v.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,Math.round(cap(samples[i]*level,-1,1)*32767),true);
  // Avoid spreading the full audio buffer into a single call stack.
  let raw="";
  for(let i=0;i<bytes.length;i+=0x4000)raw+=String.fromCharCode(...bytes.subarray(i,i+0x4000));
  return "data:audio/wav;base64,"+btoa(raw);
}
function appleMobile():boolean {
  if(typeof navigator==="undefined")return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent)||/Mac/i.test(navigator.platform??"")&&navigator.maxTouchPoints>1;
}
const priority:Record<SoundKind,number>={warning:9,train:10,coin:7,build:6,melee:5,archer:4,ore:3,coal:2,wood:1};
/** WebKit media-element fallback: one stable wind element and one stable
 * effect element, authorized synchronously in a real gesture. Reusing the same
 * elements matters on iOS, where each new element may need a fresh gesture. */
class StationMediaSound {
  private ambient:HTMLAudioElement;
  private effect:HTMLAudioElement;
  private enabled=false;
  private windReady=false;
  private fxReady=false;
  private windPending=false;
  private windAuthorized=false;
  private lastWindRetry=-Infinity;
  private windFailed=false;
  private fxBusy=false;
  private fxKind?:SoundKind;
  private windToken=0;
  private fxToken=0;
  private windKey="";
  private volume=DEFAULT_VOLUME;
  private phase=1;
  private windPCM?:Float32Array;
  private effectPCM=new Map<SoundKind,Float32Array>();
  private uriCache=new Map<string,string>();
  get ready(){return this.enabled&&this.windReady&&!this.ambient.paused&&this.fxReady;}
  get effectsReady(){return this.enabled&&this.fxReady;}
  constructor(){
    this.ambient=new Audio();this.effect=new Audio();
    for(const el of [this.ambient,this.effect]){
      el.preload="auto";el.muted=false;
      el.setAttribute("playsinline","");el.setAttribute("webkit-playsinline","");
      if(typeof HTMLElement!=="undefined"&&el instanceof HTMLElement&&document.body){
        el.hidden=true;el.setAttribute("aria-hidden","true");document.body.appendChild(el);
      }
    }
    this.ambient.loop=true;
    this.ambient.addEventListener("pause",()=>{if(this.ambient.paused)this.windReady=false;});
    this.ambient.addEventListener("error",()=>{this.windReady=false;this.windPending=false;this.windFailed=true;});
    this.effect.addEventListener("ended",()=>{this.fxBusy=false;this.fxKind=undefined;});
    this.effect.addEventListener("pause",()=>{if(this.effect.paused){this.fxBusy=false;this.fxKind=undefined;}});
    this.effect.addEventListener("error",()=>{this.fxReady=false;this.fxBusy=false;});
  }
  private pause(el:HTMLAudioElement):void {try{el.pause();}catch{}}
  stopEffects():void {
    this.fxToken++;this.pause(this.effect);this.fxBusy=false;this.fxKind=undefined;
  }
  private stop():void {
    this.windToken++;this.windReady=false;this.windPending=false;this.windFailed=false;
    this.pause(this.ambient);this.stopEffects();
  }
  // Keep the mobile wind at one quiet level throughout all phases; changing
  // the encoded source at a phase boundary would interrupt iOS playback.
  private windLevel():number{return .065;}
  recoverWind():void {
    if(!this.enabled||!this.windAuthorized||!this.ambient.paused||this.windPending||this.windFailed||this.fxBusy)return;
    const now=performance.now();
    if(now-this.lastWindRetry<1000)return;
    this.lastWindRetry=now;
    this.sync(this.enabled,this.volume,this.phase);
  }
  private windUrl():string {
    this.windPCM??=windSamples(MEDIA_RATE);
    return wavData(this.windPCM,this.windLevel()*this.volume);
  }
  private soundUrl(cue:SoundCue):string {
    let pcm=this.effectPCM.get(cue.kind);
    if(!pcm){pcm=effectSamples(MEDIA_RATE,cue.kind);this.effectPCM.set(cue.kind,pcm);}
    // Quantization bounds the URI cache while preserving quiet spatial falloff.
    const raw=cap(cue.gain*this.volume*.8,0,.8);
    const gain=raw<.025?raw:Math.round(raw*40)/40;
    const key=cue.kind+":"+gain.toFixed(4);
    let uri=this.uriCache.get(key);
    if(!uri){
      uri=wavData(pcm,gain);
      if(this.uriCache.size>=12){const first=this.uriCache.keys().next().value;if(first!==undefined)this.uriCache.delete(first);}
      this.uriCache.set(key,uri);
    }
    return uri;
  }
  /** Both element play() calls execute directly in the explicit tap; never
   * chain the effect primer after the ambient Promise (activation would expire). */
  sync(active:boolean,volume:number,phase:number,gesture=false,forcePrimer=false):void {
    const oldVolume=this.volume;
    this.enabled=active&&volume>0;this.volume=volume;this.phase=phase;
    if(!this.enabled){this.stop();return;}
    if(oldVolume!==volume)this.stopEffects();
    const key=String(Math.round(volume*100));
    if(key!==this.windKey){
      this.windToken++;this.pause(this.ambient);this.windReady=false;this.windPending=false;this.windFailed=false;
      this.windKey=key;this.ambient.src=this.windUrl();
    }
    if((this.ambient.paused||!this.windReady)&&(!this.windPending||gesture)&&(!this.windFailed||gesture)&&(!this.windAuthorized||!this.fxBusy||forcePrimer)){
      const token=++this.windToken;this.windPending=true;this.windFailed=false;
      const ok=()=>{
        if(token!==this.windToken)return;
        this.windPending=false;
        if(this.enabled&&!this.ambient.paused){this.windReady=true;this.windFailed=false;this.windAuthorized=true;}else{this.windReady=false;if(!this.enabled)this.pause(this.ambient);}
      };
      const fail=()=>{
        if(token!==this.windToken)return;
        this.windPending=false;this.windReady=false;this.windFailed=true;
      };
      try{const result=this.ambient.play();if(result)void result.then(ok).catch(fail);else ok();}
      catch{fail();}
    }
    if(gesture&&(!this.fxReady||forcePrimer&&!this.fxBusy))this.prime();
  }
  private prime():void {
    this.stopEffects();const token=++this.fxToken;
    this.fxReady=false;this.fxBusy=true;
    // Has an audio track, is not muted, and contains zero PCM samples.
    // 40 ms is long enough for the media decoder to open the output path.
    this.effect.src=wavData(new Float32Array(Math.ceil(MEDIA_RATE*.04)),0);
    const ok=()=>{if(token!==this.fxToken)return;this.fxReady=this.enabled;if(!this.enabled)this.pause(this.effect);};
    const fail=()=>{if(token===this.fxToken){this.fxReady=false;this.fxBusy=false;}};
    try{const result=this.effect.play();if(result)void result.then(ok).catch(fail);else ok();}
    catch{fail();}
  }
  play(cue:SoundCue):void {
    if(!this.effectsReady)return;
    const important=priority[cue.kind]>=9;
    if(this.fxBusy&&!this.effect.paused&&!this.effect.ended&&(!important||this.fxKind&&priority[this.fxKind]>=9))return;
    this.stopEffects();
    const token=++this.fxToken;this.fxBusy=true;this.fxKind=cue.kind;
    this.effect.src=this.soundUrl(cue);
    const ok=()=>{if(token===this.fxToken){this.fxReady=this.enabled;if(!this.enabled)this.pause(this.effect);}};
    const fail=()=>{if(token===this.fxToken){this.fxReady=false;this.fxBusy=false;this.fxKind=undefined;}};
    try{const result=this.effect.play();if(result)void result.then(ok).catch(fail);else ok();}
    catch{fail();}
  }
}

type Voice={source:AudioBufferSourceNode;gain:GainNode;pan?:StereoPannerNode};
export class StationSound {
  private prefs=readPrefs();
  get volume():number{return this.prefs.volume;}
  get muted():boolean{return this.prefs.muted;}
  /** Unmuted intent is separate from the browser granting audio playback. */
  get needsUnlock():boolean {
    return this.active&&!this.prefs.muted&&this.prefs.volume>0
      &&(this.media?!this.media.ready:(!this.context||this.context.state!=="running"));
  }
  private context?:AudioContext;
  private media?:StationMediaSound;
  private master?:GainNode;
  private effectGain=.075;
  private windBuffer?:AudioBuffer;
  private wind?:Voice;
  private voices=new Set<Voice>();
  private buffers=new Map<SoundKind,AudioBuffer>();
  private events=new StationSoundEvents();
  private active=true;
  private phase=1;
  private unlocked=false;
  private unsupported=false;
  private attemptedWeb=false;
  private webHasRun=false;
  private transportToken=0;
  private resumePendingAt=-Infinity;
  private primeSource?:AudioBufferSourceNode;
  constructor(){
    if(typeof document!=="undefined")
      document.addEventListener("visibilitychange",()=>this.syncTransport());
  }
  private store():void {
    try{globalThis.localStorage?.setItem(PREF_KEY,JSON.stringify(this.prefs));}catch{}
  }
  private releaseContext():void {
    const old=this.context;
    this.transportToken++;
    this.stopEffects();this.stopWind();this.stopPrime();
    try{this.master?.disconnect();}catch{}
    this.context=undefined;this.master=undefined;this.windBuffer=undefined;this.buffers.clear();this.unlocked=false;
    this.resumePendingAt=-Infinity;this.webHasRun=false;
    if(old){old.onstatechange=null;try{void old.close().catch(()=>{});}catch{}}
  }
  private createContext():boolean {
    if(typeof window==="undefined")return false;
    const Ctor=window.AudioContext??(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!Ctor){this.unsupported=true;return false;}
    try{
      const c=new Ctor();
      this.context=c;
      this.effectGain=.075;
      this.master=c.createGain();
      this.master.gain.value=0;
      if(typeof c.createDynamicsCompressor==="function"){
        try{
          const limiter=c.createDynamicsCompressor();
          limiter.threshold.value=-18;limiter.knee.value=18;
          limiter.ratio.value=10;limiter.attack.value=.003;limiter.release.value=.14;
          this.master.connect(limiter);limiter.connect(c.destination);
          this.effectGain=.69;
        }catch{this.master.connect(c.destination);}
      }else this.master.connect(c.destination);
      c.onstatechange=()=>{
        if(this.context!==c)return;
        if(c.state==="running"){
          this.webHasRun=true;this.resumePendingAt=-Infinity;
          if(this.canPlay()){
            if(this.master)this.master.gain.value=this.prefs.volume;
            this.startWind();this.updateWind();
          }else this.syncTransport();
        }else{
          // Safari can independently enter its nonstandard "interrupted"
          // state. Drop obsolete sources; the next real tap repairs transport.
          this.stopEffects();this.stopWind();
          if(this.master)this.master.gain.value=0;
        }
      };
      return true;
    }catch{
      this.releaseContext();
      return false; // construction failures can be transient on iOS
    }
  }
  private stopPrime():void {
    const p=this.primeSource;if(!p)return;
    this.primeSource=undefined;p.onended=null;
    try{p.stop();}catch{}
    try{p.disconnect();}catch{}
  }
  private prime():void {
    const c=this.context,master=this.master;
    if(!c||!master||typeof document==="undefined")return;
    this.stopPrime();
    try{
      // Safari may require source.start() itself inside a trusted gesture.
      // One zero-filled sample opens the output path with no audible event.
      const p=c.createBufferSource();
      p.buffer=c.createBuffer(1,1,c.sampleRate||44100);p.connect(master);
      this.primeSource=p;
      p.onended=()=>{if(this.primeSource===p)this.primeSource=undefined;try{p.disconnect();}catch{}};
      p.start();
    }catch{this.stopPrime();}
  }
  /** Call synchronously inside a trusted click, touchend or key gesture.
   * Do not await loading or persist operations before this call. */
  unlock(forcePrimer=false):void {
    if(!this.active||typeof document!=="undefined"&&document.hidden||this.prefs.muted||this.prefs.volume<=0)return;
    if(this.media){this.media.sync(this.canPlay(),this.prefs.volume,this.phase,true,forcePrimer);return;}
    const state=String(this.context?.state??"");
    // iPhone Chrome also uses WebKit. Prefer the independent media-element
    // path there from the very first tap; an explicit blocked-context retry
    // can switch other devices to it as well, never running both engines.
    if(typeof Audio!=="undefined"&&(appleMobile()||this.unsupported||forcePrimer&&this.attemptedWeb&&state!=="running"&&(!this.webHasRun||state==="interrupted"||state==="closed"||Number.isFinite(this.resumePendingAt)&&performance.now()-this.resumePendingAt>1200))){
      try{
        this.releaseContext();
        this.media=new StationMediaSound();this.unlocked=true;
        this.media.sync(this.canPlay(),this.prefs.volume,this.phase,true,true);
        return;
      }catch{this.media=undefined;}
    }
    if(this.unsupported)return;
    // WebKit can leave resume() pending indefinitely after interruption.
    // A *new user gesture* may recreate that broken context synchronously.
    if(state==="closed"||state==="interrupted"||
      state!=="running"&&Number.isFinite(this.resumePendingAt)&&performance.now()-this.resumePendingAt>1200)
      this.releaseContext();
    if(!this.context){this.attemptedWeb=true;if(!this.createContext())return;}
    const first=!this.unlocked;
    this.unlocked=true;
    if(this.canPlay()&&(forcePrimer||first||this.context?.state!=="running"))this.prime();
    this.syncTransport(true);
  }
  setMuted(v:boolean):void {
    if(this.prefs.muted===v)return;
    this.prefs.muted=v;this.store();this.syncTransport();
  }
  setVolume(v:number):void {
    const value=validVolume(v);
    if(value===this.prefs.volume)return;
    this.prefs.volume=value;this.store();this.syncTransport();
  }
  setActive(v:boolean):void {
    if(this.active===v)return;
    this.active=v;this.syncTransport();
  }
  reset(m:AlphaShift):void {
    this.events.reset(m);this.phase=m.phase;
    this.stopEffects();this.media?.stopEffects();
    this.syncTransport();
  }
  observe(m:AlphaShift,active:boolean):void {
    this.setActive(active);
    if(m.phase!==this.phase){this.phase=m.phase;if(this.media)this.syncTransport();else this.updateWind();}
    if(this.media){
      this.media.recoverWind();
      const cues=this.events.observe(m,this.canPlay()&&this.media.effectsReady);
      const best=cues.sort((a,b)=>priority[b.kind]-priority[a.kind]||b.gain-a.gain)[0];
      if(best&&this.canPlay())this.media.play(best);
      return;
    }
    const ready=this.canPlay()&&this.context?.state==="running";
    const cues=this.events.observe(m,Boolean(ready));
    if(ready)for(const cue of cues)this.play(cue);
  }
  private canPlay():boolean {
    return this.unlocked&&this.active&&!this.prefs.muted&&this.prefs.volume>0
      &&(typeof document==="undefined"||!document.hidden);
  }
  private stop(v:Voice):void {
    v.source.onended=null;
    try{v.source.stop();}catch{}
    try{v.source.disconnect();v.gain.disconnect();v.pan?.disconnect();}catch{}
  }
  private stopEffects():void {
    for(const v of this.voices)this.stop(v);
    this.voices.clear();
  }
  private stopWind():void {
    if(this.wind)this.stop(this.wind);
    this.wind=undefined;
  }
  private syncTransport(gesture=false):void {
    if(this.media){this.media.sync(this.canPlay(),this.prefs.volume,this.phase,gesture);return;}
    const c=this.context,master=this.master;
    if(!c||!master)return;
    const token=++this.transportToken;
    const enable=this.canPlay();
    master.gain.value=enable?this.prefs.volume:0;
    if(!enable){
      this.stopEffects();this.stopWind();this.stopPrime();
      this.resumePendingAt=-Infinity;
      if(c.state==="running")void c.suspend().then(()=>{
        if(token!==this.transportToken&&this.canPlay())this.syncTransport();
      }).catch(()=>{});
      return;
    }
    const afterResume=()=>{
      if(this.context!==c||!this.canPlay()||c.state!=="running")return;
      this.webHasRun=true;this.resumePendingAt=-Infinity;master.gain.value=this.prefs.volume;
      this.startWind();this.updateWind();
    };
    if(c.state==="running")afterResume();
    else {
      // Do not enqueue resume() every frame/visibility event. A fresh real
      // gesture is always allowed to retry a locked or pending context.
      if(!gesture&&Number.isFinite(this.resumePendingAt))return;
      this.resumePendingAt=performance.now();
      try{void c.resume().then(afterResume).catch(()=>{
        if(this.context===c)this.resumePendingAt=-Infinity;
      });}catch{this.resumePendingAt=-Infinity;}
    }
  }
  private windLevel():number{return this.phase===3?.065:this.phase===2?.043:.029;}
  private updateWind():void {
    if(this.wind){
      const gain=this.wind.gain.gain,c=this.context;
      if(c&&typeof gain.setTargetAtTime==="function")gain.setTargetAtTime(this.windLevel(),c.currentTime,.35);
      else gain.value=this.windLevel();
    }
  }
  private startWind():void {
    const c=this.context,master=this.master;
    if(!c||!master||this.wind||!this.canPlay())return;
    try{
      this.windBuffer??=createWind(c);
      const source=c.createBufferSource(),gain=c.createGain();
      source.buffer=this.windBuffer;source.loop=true;gain.gain.value=this.windLevel();
      source.connect(gain);gain.connect(master);
      this.wind={source,gain};
      source.start();
    }catch{/* The sound layer may fail without disrupting the game. */}
  }
  private play(cue:SoundCue):void {
    const c=this.context,master=this.master;
    if(!c||!master||!this.canPlay()||this.voices.size>=MAX_EFFECTS)return;
    let voice:Voice|undefined;
    try{
      let buffer=this.buffers.get(cue.kind);
      if(!buffer){buffer=createEffect(c,cue.kind);this.buffers.set(cue.kind,buffer);}
      const source=c.createBufferSource(),gain=c.createGain();
      source.buffer=buffer;
      // A tiny pitch variation makes repeated physical impacts less mechanical.
      source.playbackRate.value=.96+Math.random()*.08;
      gain.gain.value=cue.gain*this.effectGain;
      source.connect(gain);
      const pan=typeof c.createStereoPanner==="function"?c.createStereoPanner():undefined;
      if(pan){pan.pan.value=cue.pan;gain.connect(pan);pan.connect(master);}
      else gain.connect(master);
      voice={source,gain,pan};
      const owned=voice;
      this.voices.add(owned);
      source.onended=()=>{
        this.voices.delete(owned);
        try{source.disconnect();gain.disconnect();pan?.disconnect();}catch{}
      };
      source.start();
    }catch{
      if(voice){this.voices.delete(voice);this.stop(voice);}
    }
  }
}
