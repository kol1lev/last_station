import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle,WAVES,WAVE_ENEMY_COUNTS} from "../src/game/battle.ts";
import {serialize,restore} from "../src/game/save.ts";
assert.equal(WAVES,7);
assert.deepEqual(WAVE_ENEMY_COUNTS,[4,6,9,13,17,22,28]);
assert(WAVE_ENEMY_COUNTS.every((n,i)=>i===0||n>WAVE_ENEMY_COUNTS[i-1]));
const b=new Battle(),counts=[],allIds=new Set();
let rewards=0;
for(let wave=1;wave<=WAVES;wave++){
  // Unit test the real scheduler/spawn path, not a second wave formula.
  // Isolate spawn cadence from combat by removing each observed foe after
  // checking its real identity and HP; the full campaign test covers combat.
  b.rest=0;if(wave===WAVES)b.boarding=true;
  const times=[],ids=[];
  for(let frame=0;frame<2400;frame++){
    b.tick(.05,(_message,n)=>{if(n)rewards++;},()=>{});
    for(const e of b.monsters){
      assert(!allIds.has(e.id));allIds.add(e.id);ids.push(e.id);times.push(b.aliveTime);
      assert.equal(e.hp,e.maxHp);assert.equal(e.maxHp,16+wave*4);
      assert(e.speed>=36+wave*2);
    }
    b.monsters=[];
    if(b.wave===wave&&b.between)break;
  }
  assert.equal(ids.length,WAVE_ENEMY_COUNTS[wave-1]);assert.equal(rewards,wave);
  for(let i=1;i<times.length;i++)assert(Math.abs(times[i]-times[i-1]-2.25)<.055);
  assert.equal(b.pending,0);counts.push(ids.length);
}
assert.equal(allIds.size,99);assert(b.clear);
const shift=new AlphaShift();Object.assign(shift,{phase:3,fixed:true,fuelled:true,heat:90,served:14,queue:0,passengers:[]});
shift.battle=new Battle();Object.assign(shift.battle,{wave:4,engaged:true,pending:2,nextId:20,spawnDelay:.3});
shift.battle.monsters=[{id:19,x:1300,y:700,hp:8,maxHp:32,speed:0,fort:"fort-4",passed:true}];
let loaded=restore(serialize(shift));assert(loaded);
assert.equal(loaded.battle.pending,2);assert.equal(loaded.battle.nextId,20);assert.deepEqual(loaded.battle.monsters,shift.battle.monsters);
const r=loaded.battle;let oldSpawns=0;for(let i=0;i<250&&!r.between;i++){const before=r.nextId;r.tick(.05,()=>{},()=>{});oldSpawns+=r.nextId-before;r.monsters=[];}
assert.equal(oldSpawns,2);assert.equal(r.wave,4);assert(r.between);
r.rest=0;r.tick(.05,()=>{},()=>{});assert.equal(r.wave,5);assert.equal(r.pending+1,17);
const live=restore(serialize(loaded));assert.equal(live.battle.pending,r.pending);assert.equal(live.battle.nextId,r.nextId);
console.log("PASS actual strictly growing wave counts",counts.join("/"),"total",allIds.size,"unchanged 2.25s cadence, legacy active pending and new active save");
