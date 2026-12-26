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
function createEffect(ctx:AudioContext,kind:SoundKind):AudioBuffer {
  const sr=ctx.sampleRate||44100,len=lengths[kind],b=ctx.createBuffer(1,Math.ceil(sr*len),sr);
  const out=b.getChannelData(0),rand=rng(32781+kind.charCodeAt(0)*101);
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
  return b;
}
function createWind(ctx:AudioContext):AudioBuffer {
  const rate=ctx.sampleRate||44100,n=Math.ceil(rate*5),b=ctx.createBuffer(1,n,rate);
  const a=b.getChannelData(0),random=rng(0x851ca29);
  let slow=0,fast=0;
  for(let i=0;i<n;i++){
    const r=random();
    slow+=.004*(r-slow);fast+=.055*(r-fast);
    a[i]=cap((fast-slow)*1.75+slow*.8,-.65,.65);
  }
  // Blend the tail into the head and use a shared endpoint to avoid audible
  // loop clicks. No tones, chords, or musical pulses.
  const seam=Math.ceil(rate*.035),end=(a[0]+a[n-1])*.5;
  for(let i=0;i<seam;i++){
    const f=i/seam;a[i]=end*(1-f)+a[i]*f;
    const j=n-1-i;a[j]=end*(1-f)+a[j]*f;
  }
  return b;
}

type Voice={source:AudioBufferSourceNode;gain:GainNode;pan?:StereoPannerNode};
export class StationSound {
  private prefs=readPrefs();
  get volume():number{return this.prefs.volume;}
  get muted():boolean{return this.prefs.muted;}
  /** Unmuted intent is separate from the browser granting audio playback. */
  get needsUnlock():boolean {
    return !this.unsupported&&this.active&&!this.prefs.muted&&this.prefs.volume>0
      &&(!this.context||this.context.state!=="running");
  }
  private context?:AudioContext;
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
    this.resumePendingAt=-Infinity;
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
          this.resumePendingAt=-Infinity;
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
    if(this.unsupported||!this.active||typeof document!=="undefined"&&document.hidden)return;
    const state=String(this.context?.state??"");
    // WebKit can leave resume() pending indefinitely after interruption.
    // A *new user gesture* may recreate that broken context synchronously.
    if(state==="closed"||state==="interrupted"||
      state!=="running"&&Number.isFinite(this.resumePendingAt)&&performance.now()-this.resumePendingAt>1200)
      this.releaseContext();
    if(!this.context&&!this.createContext())return;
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
    this.stopEffects();
    this.syncTransport();
  }
  observe(m:AlphaShift,active:boolean):void {
    this.setActive(active);
    if(m.phase!==this.phase){this.phase=m.phase;this.updateWind();}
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
      this.resumePendingAt=-Infinity;master.gain.value=this.prefs.volume;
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
  private windLevel():number{return this.phase===3?.16:this.phase===2?.093:.068;}
  private updateWind():void {
    if(this.wind)this.wind.gain.gain.value=this.windLevel();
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
