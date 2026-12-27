import type { AlphaShift } from "./game/alpha.ts";
export const VERSION = "0.7.116-alpha";
export const EVENT_NAMES=["run_start","stove_repaired","first_guest","phase_enter","worker_hired","wave_cleared","train_departed","run_end"] as const;
export type EventName=typeof EVENT_NAMES[number];
type EndReason="evacuated"|"station_lost"|"cold"|"restart";
type EventProperties={
  run_start:{start_mode?:"phase_retry";checkpoint?:"entry"|"legacy"};stove_repaired:Record<never,never>;first_guest:Record<never,never>;
  phase_enter:{from:number;to:number};worker_hired:{role:string};wave_cleared:{wave:number};
  train_departed:{waves:number;guests:number};run_end:{reason:EndReason;served:number};
};
type CommonParams={run_id:string;game_seconds:number;phase:number};
export type StationEvent=CommonParams&{event:EventName;version:string;game_version:string;properties:Record<string,string|number>};
type Sink=(e:StationEvent)=>void;
type EntryControls={prepare:()=>void;confirm:(trusted:boolean)=>void;begin:(resumed:boolean)=>void};
const PROPERTY_KEYS:Record<EventName,readonly string[]>={run_start:["start_mode","checkpoint"],stove_repaired:[],first_guest:[],phase_enter:["from","to"],worker_hired:["role"],wave_cleared:["wave"],train_departed:["waves","guests"],run_end:["reason","served"]};
const ROLES=new Set(["porter","stoker","cook","mechanic","archer","freight"]);
const REASONS=new Set(["evacuated","station_lost","cold","restart"]);
function safeProperties(event:EventName,params:Record<string,unknown>){
  const result:StationEvent["properties"]={};
  for(const key of PROPERTY_KEYS[event]){
    const value=params[key];
    if(typeof value==="number"&&Number.isFinite(value)&&value>=0)result[key]=Math.floor(value);
    else if(typeof value==="string"&&((key==="role"&&ROLES.has(value))||(key==="reason"&&REASONS.has(value))||(key==="start_mode"&&value==="phase_retry")||(key==="checkpoint"&&(value==="entry"||value==="legacy"))))result[key]=value;
  }
  return result;
}
/** Course-compatible typed entry point. Always use a whitelisted gameplay
 * schema; no generic page, DOM, device, keyboard or pointer collection. */
export function track<K extends EventName>(event:K,params:CommonParams&EventProperties[K],sink?:Sink):StationEvent{
  const row:StationEvent={event,run_id:params.run_id,version:VERSION,game_version:VERSION,game_seconds:Math.floor(params.game_seconds),phase:params.phase,properties:safeProperties(event,params)};
  try{if(import.meta.env?.DEV)console.debug("[station analytics]",event,row);sink?.(row);}catch{/* Analytics may never interrupt a shift. */}
  return row;
}
type Snapshot={fixed:boolean;served:number;phase:number;jobs:string[];waves:number;departed:boolean;ended:boolean};
const snap=(m:AlphaShift):Snapshot=>({
  fixed:m.fixed,served:m.served,phase:m.phase,
  jobs:[...m.crew.map(w=>w.job),...((m.battle?.archers??[]).map(()=>"archer")),...(m.battle?.cart?["freight"]:[])],
  waves:m.battle?.clearedWaves??0,departed:(m.battle?.departure??-1)>=0,ended:m.done||m.lost,
});
/** Snapshot observer sees completed game actions, never speculative UI clicks. */
export class StationMetrics {
  private prev?:Snapshot;
  private endSent=false;
  private readonly sink?:Sink;private readonly onBegin?:(resumed:boolean)=>void;private readonly entry?:EntryControls;
  constructor(sink?:Sink,onBegin?:(resumed:boolean)=>void,entry?:EntryControls){this.sink=sink;this.onBegin=onBegin;this.entry=entry;}
  prepareEntry(){this.entry?.prepare();}
  confirmEntry(trusted:boolean){this.entry?.confirm(trusted);}
  private emit<K extends EventName>(m:AlphaShift,event:K,properties:EventProperties[K]){
    track(event,{run_id:m.runId,game_seconds:Math.floor(Math.max(0,m.age-m.attemptStartAge)),phase:m.phase,...properties},this.sink);
  }
  begin(m:AlphaShift,resumed:boolean,retry?:"entry"|"legacy"){
    this.endSent=resumed&&(m.done||m.lost);
    if(!this.sink)return;
    this.prev=snap(m);
    try{this.onBegin?.(resumed);}catch{}
    if(!resumed)this.emit(m,"run_start",retry?{start_mode:"phase_retry",checkpoint:retry}:{});
  }
  observe(m:AlphaShift){
    if(!this.sink||!this.prev)return;
    const p=this.prev,n=snap(m);
    if(n.fixed&&!p.fixed)this.emit(m,"stove_repaired",{});
    if(n.served>0&&p.served===0)this.emit(m,"first_guest",{});
    if(n.phase!==p.phase)this.emit(m,"phase_enter",{from:p.phase,to:n.phase});
    for(const job of new Set(n.jobs)){
      const before=p.jobs.filter(j=>j===job).length,after=n.jobs.filter(j=>j===job).length;
      for(let i=before;i<after;i++)this.emit(m,"worker_hired",{role:job});
    }
    for(let wave=p.waves+1;wave<=n.waves;wave++)this.emit(m,"wave_cleared",{wave});
    if(n.departed&&!p.departed)this.emit(m,"train_departed",{waves:n.waves,guests:m.served});
    if(n.ended&&!p.ended)this.finish(m,m.done?"evacuated":m.battle?.failed?"station_lost":"cold");
    this.prev=n;
  }
  finish(m:AlphaShift,reason:EndReason){
    if(this.endSent||!this.sink||!this.prev)return;
    this.emit(m,"run_end",{reason,served:m.served});this.endSent=true;
  }
}
/** ID is a public tag identifier, not a credential. Never ship OAuth tokens. */
export const counterIdFor=(value:unknown):number=>typeof value==="string"&&/^\d{1,12}$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):0;
const COUNTER_ID=counterIdFor(import.meta.env?.VITE_METRICA_COUNTER_ID);
export const METRICA_TAG="https://mc.yandex.ru/metrika/tag.js";
export const CONSENT_KEY="sever.station.analytics.v1";
const NOTICE_REVISION=1;
export type YmFunction=((counter:number,method:string,...args:unknown[])=>void)&{a?:IArguments[];l?:number};
type MetricaHost=Window&typeof globalThis&{ym?:YmFunction;[key:`disableYaCounter${number}`]:boolean|undefined};
const INIT_OPTIONS=Object.freeze({defer:true,clickmap:false,trackLinks:false,accurateTrackBounce:false,webvisor:false,trackHash:false,ecommerce:false,sendTitle:false,childIframe:false,disableYtm:true});
/** Yandex transport is instantiated only on a configured, network-capable
 * build. It never loads a tag before a real run and explicit consent. */
export class MetricaTransport {
  private readyToCollect=false;
  private initialized=false;
  private loaded=false;
  private failed=false;
  private script?:HTMLScriptElement;
  private pending:StationEvent[]=[];
  private ownedStub?:YmFunction;
  private consent=false;
  private choice:boolean|undefined;
  readonly id:number;private readonly host:MetricaHost;
  constructor(id:number,host:MetricaHost){
    this.id=id;this.host=host;
    try{
      const stored=JSON.parse(host.localStorage.getItem(CONSENT_KEY)??"null");
      if(stored?.counter_id===id&&stored?.notice_version===NOTICE_REVISION&&typeof stored?.allowed==="boolean")this.choice=stored.allowed;
      this.consent=this.choice===true;
    }catch{}
    host[`disableYaCounter${id}`]=!this.consent;
  }
  get allowed(){return this.consent;}
  /** Undefined means no explicit decision yet, not permission to collect. */
  get savedChoice(){return this.choice;}
  prepareEntry(){this.readyToCollect=false;}
  begin(){this.readyToCollect=true;this.start();}
  setConsent(allowed:boolean){
    if(this.choice===allowed)return;
    this.choice=allowed;this.consent=allowed;this.host[`disableYaCounter${this.id}`]=!allowed;
    try{this.host.localStorage.setItem(CONSENT_KEY,JSON.stringify({counter_id:this.id,notice_version:NOTICE_REVISION,allowed}));}catch{}
    if(allowed){this.failed=false;this.start();return;}
    // An early revoke must also discard unsent events, not queue them for a
    // possible later consent. The official destruct method stops the tag.
    this.pending=[];const script=this.script;
    if(script&&!this.loaded){script.onload=script.onerror=null;script.remove();this.script=undefined;}
    if(this.initialized)try{this.host.ym?.(this.id,"destruct");}catch{}
    this.initialized=false;
    if(this.host.ym===this.ownedStub&&!this.loaded){delete this.host.ym;this.ownedStub=undefined;}
  }
  private start(){
    if(!this.consent||!this.readyToCollect||this.initialized||this.failed||this.script&&!this.loaded)return;
    if(this.loaded||typeof this.host.ym==="function"&&this.host.ym!==this.ownedStub){this.initialize();return;}
    try{
      const stub:YmFunction=function(){(stub.a??=[]).push(arguments);};stub.l=Date.now();
      this.ownedStub=stub;this.host.ym=stub;
      const script=this.host.document.createElement("script");this.script=script;
      script.async=true;script.src=METRICA_TAG;
      script.referrerPolicy="no-referrer";
      script.onload=()=>{this.loaded=true;if(this.consent)this.initialize();};
      script.onerror=()=>{this.failed=true;this.pending=[];this.script=undefined;script.remove();if(this.host.ym===stub)delete this.host.ym;this.ownedStub=undefined;};
      this.host.document.head.appendChild(script);
    }catch{this.failed=true;this.pending=[];}
  }
  private initialize(){
    if(!this.consent||!this.readyToCollect||this.initialized||typeof this.host.ym!=="function")return;
    try{
      this.host.ym(this.id,"init",{...INIT_OPTIONS});
      this.initialized=true;
      // One explicitly consented page view. Do not forward query/hash/referrer.
      this.host.ym(this.id,"hit",this.host.location.origin+this.host.location.pathname,{referer:"",title:"Последний вокзал"});
      const queued=this.pending;this.pending=[];
      for(const row of queued)this.send(row);
    }catch{this.failed=true;this.pending=[];}
  }
  send(row:StationEvent){
    if(!this.consent||!this.readyToCollect||this.failed||!EVENT_NAMES.includes(row.event))return;
    if(row.game_version!==VERSION||!Number.isInteger(row.phase)||row.phase<1||row.phase>3||!Number.isSafeInteger(row.game_seconds)||row.game_seconds<0||!(/^(?:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[a-z0-9]{5,16}-[a-z0-9]{6,16})$/i.test(row.run_id)))return;
    if(!this.initialized){this.pending.push(row);if(this.pending.length>256)this.pending.shift();this.start();return;}
    // A fixed, low-cardinality set of fields and a per-attempt random ID.
    // Metrica receives no localStorage state, positions, input text or contacts.
    const data={game_version:row.game_version,run_id:row.run_id,phase:row.phase,game_seconds:row.game_seconds,...safeProperties(row.event,row.properties)};
    try{this.host.ym?.(this.id,"reachGoal",row.event,data);}catch{/* Offline/ad-block must not affect the game. */}
  }
}
function bindControls(transport:MetricaTransport|undefined,rows:StationEvent[]|undefined):EntryControls|undefined{
  const boxes=[...document.querySelectorAll<HTMLElement>("[data-analytics-consent]")];
  const cta=document.querySelector<HTMLButtonElement>("#introStart");
  const introBox=boxes.find(box=>box.closest("#intro"));
  const introInput=introBox?.querySelector<HTMLInputElement>("input[type=checkbox]");
  const pauseInputs=boxes.filter(box=>box!==introBox).map(box=>box.querySelector<HTMLInputElement>("input[type=checkbox]")!);
  // A suggested selection is NOT consent. Before the first trusted Start,
  // no permission is stored, no SDK initialized, and no event sent.
  let draft=transport?.savedChoice??true,entryConfirmed=false;
  const updateDraft=()=>{
    if(introInput)introInput.checked=draft;
    if(cta){const verb=cta.dataset.resume==="true"?"Продолжить":"Начать";cta.textContent=transport?verb+(draft?" со статистикой":" без статистики"):verb;}
  };
  const syncPause=()=>{for(const input of pauseInputs)input.checked=transport?.allowed??false;};
  for(const box of boxes)box.hidden=!transport;
  if(transport){
    updateDraft();syncPause();
    if(introInput)introInput.addEventListener("change",event=>{
      if(!event.isTrusted){updateDraft();return;}
      draft=introInput.checked;
      // Rejecting the suggestion is a real preference. Remember refusal
      // immediately and revoke earlier authorization if applicable. A positive
      // draft still needs the clearly named Start button to confirm it.
      if(!draft)transport.setConsent(false);
      updateDraft();syncPause();
    });
    for(const input of pauseInputs)input.addEventListener("change",event=>{
      if(!event.isTrusted){syncPause();return;}
      transport.setConsent(input.checked);
      if(input.checked)transport.begin();
      draft=transport.savedChoice??false;updateDraft();syncPause();
    });
  }
  const exportButton=document.querySelector<HTMLButtonElement>("#exportAnalytics");
  if(exportButton){exportButton.hidden=!rows;exportButton.onclick=()=>{
    if(!rows)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:"application/json"})),a=document.createElement("a");
    a.href=url;a.download="last-station-local-metrics.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  };}
  if(!transport)return;
  return {
    prepare:()=>{entryConfirmed=false;transport.prepareEntry();draft=transport.savedChoice??true;updateDraft();syncPause();},
    confirm:(trusted:boolean)=>{if(!trusted)return;entryConfirmed=true;transport.setConsent(draft);syncPause();},
    begin:(resumed:boolean)=>{if(resumed||entryConfirmed)transport.begin();},
  };
}
export function metricsForPage(){
  const local=new URLSearchParams(location.search).get("metrics")==="local",dev=!!import.meta.env?.DEV;
  const standalone=!!(globalThis as typeof globalThis&{__STATION_ART__?:unknown}).__STATION_ART__;
  // In the VK host the launch URL contains signed, user-specific parameters.
  // Even a carefully sanitized manual hit cannot constrain a third-party tag's
  // access to that URL. Keep the course counter exclusively on standalone web.
  const query=new URLSearchParams(location.search);
  const embedded=window.parent!==window||query.has("vk_app_id")||query.has("vk_platform")||query.has("sign");
  const transport=!embedded&&!local&&!standalone&&COUNTER_ID>0&&/^https?:$/.test(location.protocol)?new MetricaTransport(COUNTER_ID,window as MetricaHost):undefined;
  const rows:StationEvent[]|undefined=local?[]:undefined;
  if(rows)Object.defineProperty(window,"stationEvents",{configurable:true,get:()=>rows.map(e=>({...e,properties:{...e.properties}}))});
  const entry=bindControls(transport,rows);
  if(!rows&&!transport&&!dev)return new StationMetrics();
  return new StationMetrics(e=>{if(rows){rows.push(e);if(rows.length>256)rows.shift();}transport?.send(e);},resumed=>entry?.begin(resumed),entry);
}
