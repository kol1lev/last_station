import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle,WAVE_ENEMY_COUNTS,waveEnemyCount,MAX_ACTIVE_ENEMIES} from "../src/game/battle.ts";
import {serialize,restore} from "../src/game/save.ts";
import {B} from "../src/game/balance.ts";
assert.equal(waveEnemyCount(10),184);
assert.deepEqual(WAVE_ENEMY_COUNTS,[8,16,36,52,68,88,112]);
assert(WAVE_ENEMY_COUNTS.every((n,i)=>i===0||n>WAVE_ENEMY_COUNTS[i-1]));
const b=new Battle(),counts=[],allIds=new Set();
let rewards=0;
for(let wave=1;wave<=10;wave++){
  // Unit test the real scheduler/spawn path, not a second wave formula.
  // Isolate spawn cadence from combat by removing each observed foe after
  // checking its real identity and HP; the full campaign test covers combat.
  b.rest=0;
  const times=[],ids=[];
  for(let frame=0;frame<Math.ceil((waveEnemyCount(wave)*2.25+5)/.05);frame++){
    b.tick(.05,(_message,n)=>{if(n)rewards++;},()=>{});
    for(const e of b.monsters){
      assert(!allIds.has(e.id));allIds.add(e.id);ids.push(e.id);times.push(b.aliveTime);
      assert.equal(e.hp,e.maxHp);assert.equal(e.maxHp,16+wave*4);
      assert(e.speed>=36+wave*2);
    }
    b.monsters=[];
    if(b.wave===wave&&b.between)break;
  }
  assert.equal(ids.length,waveEnemyCount(wave));assert.equal(rewards,wave);
  for(let i=1;i<times.length;i++)assert(Math.abs(times[i]-times[i-1]-2.25)<.055);
  assert.equal(b.pending,0);assert.equal(b.rest,64);counts.push(ids.length);
}
assert.equal(allIds.size,860);assert(b.between&&b.wave===10);
// Opening alarm is still 35 seconds. Test actual scheduler frame by frame,
// allowing the first wave to emit every real enemy then clear naturally.
assert.equal(B.openingAlarmSec,35);assert.equal(B.waveRestSec,64);
const schedule=new Battle();assert.equal(schedule.rest,35);const noted=new Set();
for(let i=0;i<698;i++)schedule.tick(.05,()=>{},()=>{});assert.equal(schedule.wave,0);assert(!schedule.engaged);
for(let i=0;i<500&&(!schedule.between||schedule.wave===0);i++){
 schedule.tick(.05,()=>{},()=>{});for(const e of schedule.monsters)noted.add(e.id);schedule.monsters=[];if(schedule.wave===1&&schedule.between)break;
}
assert.equal(noted.size,8);assert(schedule.wave===1&&schedule.between);assert.equal(schedule.rest,64);
for(let i=0;i<1278;i++)schedule.tick(.05,()=>{},()=>{});assert.equal(schedule.wave,1);assert(schedule.between);assert(schedule.rest>0&&schedule.rest<.101);
for(let i=0;i<3;i++)schedule.tick(.05,()=>{},()=>{});assert(schedule.wave===2&&schedule.engaged);assert.equal(schedule.pending+schedule.monsters.length,16);
const shift=new AlphaShift();Object.assign(shift,{phase:3,fixed:true,fuelled:true,heat:90,served:14,queue:0,passengers:[]});
shift.battle=new Battle();Object.assign(shift.battle,{wave:4,engaged:true,pending:2,nextId:20,spawnDelay:.3});
shift.battle.monsters=[{id:19,x:1300,y:700,hp:8,maxHp:32,speed:0,fort:"fort-4",passed:true}];
let loaded=restore(serialize(shift));assert(loaded);
assert.equal(loaded.battle.pending,2);assert.equal(loaded.battle.nextId,20);assert.deepEqual(loaded.battle.monsters,shift.battle.monsters);
// Existing underway rests retain actual remaining seconds, not a new 64.
const legacyRest=JSON.parse(serialize(shift));Object.assign(legacyRest.state.battle,{wave:3,engaged:false,pending:0,monsters:[],rest:12.4});
const resting=restore(JSON.stringify(legacyRest));assert.equal(resting.battle.rest,12.4);resting.battle.tick(.05,()=>{},()=>{});assert(Math.abs(resting.battle.rest-12.35)<1e-8);assert.equal(restore(serialize(resting)).battle.rest,resting.battle.rest);
const r=loaded.battle;let oldSpawns=0;for(let i=0;i<250&&!r.between;i++){const before=r.nextId;r.tick(.05,()=>{},()=>{});oldSpawns+=r.nextId-before;r.monsters=[];}
assert.equal(oldSpawns,2);assert.equal(r.wave,4);assert(r.between);assert.equal(r.rest,64);assert.equal(restore(serialize(loaded)).battle.rest,64);
r.rest=0;r.tick(.05,()=>{},()=>{});assert.equal(r.wave,5);assert.equal(r.pending+1,68);
const live=restore(serialize(loaded));assert.equal(live.battle.pending,r.pending);assert.equal(live.battle.nextId,r.nextId);
// Existing first and second v88 waves retain their old larger pending
// count until truly cleared; only the subsequent wave uses the new table.
for(const [wave,oldPending,nextCount] of [[1,15,16],[2,23,36]]){
  const a=JSON.parse(serialize(shift));Object.assign(a.state.battle,{wave,engaged:true,pending:oldPending,nextId:1,spawnDelay:.1,monsters:[]});
  const q=restore(JSON.stringify(a));assert(q);assert.equal(q.battle.pending,oldPending);
  const old=q.battle;let spawns=0;
  for(let i=0;i<Math.ceil((oldPending*2.25+5)/.05)&&!old.between;i++){
    const prior=old.nextId;old.tick(.05,()=>{},()=>{});spawns+=old.nextId-prior;old.monsters=[];
  }
  assert.equal(spawns,oldPending);assert.equal(old.wave,wave);assert(old.between);
  old.rest=0;old.tick(.05,()=>{},()=>{});assert.equal(old.wave,wave+1);assert.equal(old.pending+1,nextCount);
}
// Old completed wave seven keeps counting instead of becoming terminal.
const old=JSON.parse(serialize(shift));Object.assign(old.state.battle,{wave:7,engaged:false,pending:0,monsters:[],rest:.1,boarding:false});delete old.state.battle.boardingAt;
const continued=restore(JSON.stringify(old));assert(continued);
for(let i=0;i<5;i++)continued.battle.tick(.05,()=>{},()=>{});
assert.equal(continued.battle.wave,8);assert.equal(continued.battle.pending,135);
const higher=restore(serialize(continued));assert.equal(higher.battle.wave,8);assert.equal(higher.battle.pending,135);
// The concurrency guard never destroys or skips remaining wave members.
const cap=new Battle();Object.assign(cap,{wave:10,engaged:true,pending:184,nextId:200,spawnDelay:0});
cap.monsters=Array.from({length:MAX_ACTIVE_ENEMIES},(_,i)=>({id:i,x:2450,y:1450,hp:100,maxHp:100,speed:0,fort:"fort-9",passed:false}));
cap.tick(.05,()=>{},()=>{});assert.equal(cap.monsters.length,MAX_ACTIVE_ENEMIES);assert.equal(cap.pending,184);
cap.monsters.pop();cap.tick(.05,()=>{},()=>{});assert.equal(cap.monsters.length,MAX_ACTIVE_ENEMIES);assert.equal(cap.pending,183);assert.equal(cap.nextId,201);
console.log("PASS actual endless wave counts",counts.join("/"),"total",allIds.size,"opening35/rest64 after true wave clear, old remaining rest and 2.25s cadence unchanged, wave8 old save, pending preserved at live cap");
