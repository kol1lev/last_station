import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { StationMetrics } from "../src/analytics.ts";
import { serialize, restore } from "../src/game/save.ts";
import { hire } from "../src/game/crew.ts";
import { Battle } from "../src/game/battle.ts";
const rows = [],
  meter = new StationMetrics((e) => rows.push(e)),
  s = new AlphaShift();
meter.begin(s, false);
s.fixed = s.fuelled = true;
meter.observe(s);
s.served = 1;
meter.observe(s);
s.phase = 2;
s.crew.push(hire("porter"));
meter.observe(s);
meter.observe(s);
let r = restore(serialize(s));
assert.equal(r.runId, s.runId);
meter.begin(r, true);
meter.observe(r);
r.phase = 3;
r.battle = new Battle();
r.battle.wave = 1;
meter.observe(r);
r.battle.departure = 0;
meter.observe(r);
r.done = true;
meter.observe(r);
meter.observe(r);
meter.finish(r, "restart");
assert.deepEqual(
  rows.map((x) => x.event),
  [
    "run_start",
    "stove_repaired",
    "first_guest",
    "phase_enter",
    "worker_hired",
    "phase_enter",
    "wave_cleared",
    "train_departed",
    "run_end",
  ],
);
assert.equal(rows[8].properties.reason, "evacuated");
assert.equal(new Set(rows.map((e) => e.run_id)).size, 1);
const fresh = new AlphaShift();
assert.notEqual(s.runId, fresh.runId);
meter.begin(fresh, false);
meter.finish(fresh, "restart");
assert.equal(rows.at(-1).properties.reason, "restart");
new StationMetrics().observe(fresh);
console.log(
  "analytics: eight locally observed event types, restart, resume and duplicate suppression passed; no external transport",
);

// Additional users honed in later gameplay: independent archer and freight
// actors, one actual wave_clear per cleared wave, and terminal saved shift.
const detailed=[],later=new StationMetrics(e=>detailed.push(e)),campaign=new AlphaShift();campaign.phase=3;campaign.battle=new Battle();
later.begin(campaign,true);campaign.battle.archers.push({id:1,x:0,y:0,cooldown:0});campaign.battle.cart=true;later.observe(campaign);
assert.deepEqual(detailed.map(e=>e.properties.role),['archer','freight']);
assert(detailed.every(e=>e.version===e.game_version&&e.game_version.match(/^0\.7\./)));
campaign.done=true;later.observe(campaign);assert.equal(restore(serialize(campaign)),undefined);later.begin(campaign,true);later.finish(campaign,'restart');assert.equal(detailed.filter(e=>e.event==='run_end').length,1);
const broken=new StationMetrics(()=>{throw Error('ad blocked');});assert.doesNotThrow(()=>{broken.begin(new AlphaShift(),false);});

// Network transport uses a synthetic counter and a controlled fake SDK. This
// verifies method calls and consent behavior, not real Yandex report delivery.
const {MetricaTransport,track,counterIdFor,CONSENT_KEY,METRICA_TAG}=await import('../src/analytics.ts');
assert.equal(counterIdFor('12345678'),12345678);for(const invalid of [null,undefined,'','0','-1','123x',123,'1e6','9999999999999999'])assert.equal(counterIdFor(invalid),0);
function fakeHost(store=new Map()){
 const scripts=[],calls=[],host={location:{origin:'https://qa.example',pathname:'/last_station/',href:'https://qa.example/last_station/?sensitive=never'},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},document:{createElement:()=>({remove(){this.removed=true;}}),head:{appendChild:s=>scripts.push(s)}}};
 return {host,scripts,calls,store,loaded(){host.ym=(...args)=>calls.push(args);scripts.at(-1).onload?.();}};
}
const h=fakeHost(),id=12345678,t=new MetricaTransport(id,h.host),r1=new AlphaShift(),send=(event,properties={})=>t.send(track(event,{run_id:r1.runId,phase:1,game_seconds:2,...properties}));
assert(!t.allowed);t.begin();send('run_start');assert.equal(h.scripts.length,0);
t.setConsent(true);assert.equal(h.scripts.length,1);assert.equal(h.scripts[0].src,METRICA_TAG);send('run_start');send('worker_hired',{role:'porter',email:'should-not-send'});assert.equal(h.calls.length,0);
h.loaded();assert.deepEqual(h.calls.map(c=>c[1]),['init','hit','reachGoal','reachGoal']);const init=h.calls[0][2];assert(init.defer&&!init.webvisor&&!init.trackLinks&&!init.clickmap&&!init.ecommerce&&!init.accurateTrackBounce&&init.disableYtm);assert.equal(h.calls[1][2],'https://qa.example/last_station/');assert.equal(h.calls[1][3].referer,'');
assert.deepEqual(Object.keys(h.calls.at(-1)[3]).sort(),['game_seconds','game_version','phase','role','run_id']);assert.equal(h.calls.at(-1)[3].role,'porter');
const validCallCount=h.calls.length;for(const patch of [{run_id:'private-email-text'},{phase:9},{game_seconds:Infinity},{game_version:'unknown'}])t.send({...track('run_start',{run_id:r1.runId,phase:1,game_seconds:0}),...patch});assert.equal(h.calls.length,validCallCount);
t.setConsent(false);assert.equal(h.calls.at(-1)[1],'destruct');const count=h.calls.length;send('first_guest');assert.equal(h.calls.length,count);assert.equal(h.host[`disableYaCounter${id}`],true);assert.equal(JSON.parse(h.store.get(CONSENT_KEY)).allowed,false);
t.setConsent(true);assert.equal(h.calls.at(-1)[1],'hit');send('first_guest');assert.equal(h.calls.at(-1)[2],'first_guest');
const a=fakeHost(),newShift=new MetricaTransport(id,a.host);newShift.setConsent(true);assert.equal(a.scripts.length,0,'intro consent must not start analytics before real shift');newShift.begin();newShift.send(track('run_start',{run_id:r1.runId,phase:1,game_seconds:0}));const pending=a.scripts[0];newShift.setConsent(false);assert.equal(pending.removed,true);assert.equal(a.calls.length,0);newShift.setConsent(true);a.loaded();assert.deepEqual(a.calls.map(c=>c[1]),['init','hit'],'revoked queued events never replay');
const failure=fakeHost(),blockedTag=new MetricaTransport(id,failure.host);blockedTag.setConsent(true);blockedTag.begin();failure.scripts[0].onerror();blockedTag.send(track('run_start',{run_id:r1.runId,phase:1,game_seconds:0}));assert.equal(failure.scripts.length,1);assert.equal(failure.calls.length,0);
const oldCounter=fakeHost(h.store),different=new MetricaTransport(id+1,oldCounter.host);assert(!different.allowed,'consent does not silently apply to another counter');
assert.deepEqual(track('worker_hired',{run_id:r1.runId,phase:2,game_seconds:3,role:'unexpected person',email:'x'}).properties,{});
console.log('PASS analytics consent opt-in, delayed init, eight whitelisted gameplay goals, sanitized URL, revoke/destruct/no replay, counter scope, SDK failure, resumed outcome dedupe and new worker roles');

// Unknown is distinct from a saved refusal. A suggestion must not authorize
// collection; an explicit false decision persists even if already inactive.
const freshPref=fakeHost(),unknown=new MetricaTransport(id,freshPref.host);
assert.equal(unknown.savedChoice,undefined);assert(!unknown.allowed);assert.equal(freshPref.store.has(CONSENT_KEY),false);
unknown.prepareEntry();unknown.send(track('run_start',{run_id:r1.runId,phase:1,game_seconds:0}));assert.equal(freshPref.scripts.length,0);
unknown.setConsent(false);assert.equal(unknown.savedChoice,false);assert.equal(JSON.parse(freshPref.store.get(CONSENT_KEY)).allowed,false);
const declinedReload=new MetricaTransport(id,fakeHost(freshPref.store).host);assert.equal(declinedReload.savedChoice,false);assert(!declinedReload.allowed);
const oldChoice=new MetricaTransport(id,h.host);assert.equal(oldChoice.savedChoice,true);assert(oldChoice.allowed);
const oldCount=h.calls.length;t.prepareEntry();send('first_guest');assert.equal(h.calls.length,oldCount);t.begin();send('first_guest');assert.equal(h.calls.length,oldCount+1);
console.log('PASS explicit unknown/declined/allowed preferences and no event during a new welcome');
