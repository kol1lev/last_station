import assert from 'node:assert/strict';
import { AlphaShift } from '../src/game/alpha.ts';
import { Battle,PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS } from '../src/game/battle.ts';
import { hire } from '../src/game/crew.ts';
import { FORT_SITES, PREVIOUS_FORT_SITES, FORT_BOUNDS, oldFortCenter } from '../src/game/perimeter.ts';
import { POINTS } from '../src/game/layout.ts';
import { serialize, restore } from '../src/game/save.ts';
import { threatIndicators } from '../src/game/threat-indicators.ts';
function fresh() {
  const m=new AlphaShift();
  Object.assign(m,{phase:3,fixed:true,fuelled:true,heat:100,served:14,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},coins:43,bottomless:true,stock:{wood:23,coal:37,scrap:12},bag:{wood:4,coal:6,scrap:2}});
  m.battle=new Battle();
  m.battle.rest=1000;
  return m;
}
assert.equal(FORT_SITES.length,12);
assert.deepEqual(FORT_BOUNDS,{left:1080,right:1470,top:530,bottom:865});
const f=PREVIOUS_FORT_SITES.find(p=>p.id==='fort-3'),east=FORT_SITES.find(p=>p.id==='fort-8');
for(const a of fresh().pads.filter(p=>p.site.startsWith('fort-')))for(const b of fresh().pads.filter(p=>p.site.startsWith('fort-')))if(a.site!==b.site)assert(Math.hypot(a.x-b.x,a.y-b.y)>=a.radius+b.radius,'overlapping compact pads');
for(const revision of [3,4,5]){
 const m=fresh(),old=oldFortCenter(f.id,revision),oe=oldFortCenter(east.id,revision);
 m.battle.build(f.kind,f.id);
 m.battle.getFort(f.id).hp=47;
 m.crew.push({...hire('mechanic'),x:old.x,y:old.y+44,mechanicTask:{site:f.id,key:'patch',part:-1,clock:.31,working:true}});
 m.construction=[{site:f.id,key:'patch',label:'Ремонт',remaining:{coins:0,wood:1,scrap:1},total:3,progress:1}];
 m.x=old.x+20;m.y=old.y+35;
 m.battle.monsters=[{id:100,x:old.x,y:old.y-30,hp:40,maxHp:50,speed:30,fort:f.id,passed:false},
 {id:102,x:oe.x+75,y:oe.y,hp:35,maxHp:50,speed:30,fort:east.id,passed:false}];
 const raw=JSON.parse(serialize(m));raw.state.layoutVersion=revision;delete raw.state.battle.fortLayoutVersion;
 // Prior layout's plot positions are the only synthetic values; all actual
 // persisted fields come from a real model instance.
 const restored=restore(JSON.stringify(raw));assert(restored);
 assert.equal(restored.battle.getFort(f.id).hp,47);
 assert.equal(restored.coins,43);
 assert.deepEqual(restored.stock,m.stock);assert.deepEqual(restored.bag,m.bag);
 assert.equal(restored.orderAt(f.id,'patch').progress,1);
 assert.deepEqual(restored.orderAt(f.id,'patch').remaining,{coins:0,wood:1,scrap:1});
 assert(Math.hypot(restored.x-f.x-20,restored.y-f.y-35)<1e-6);
 assert(Math.hypot(restored.crew[0].x-f.x,restored.crew[0].y-f.y-44)<1e-6);
 assert.equal(restored.crew[0].mechanicTask.site,f.id);
 assert.deepEqual(restored.battle.monsters.map(e=>[e.id,Math.round(e.x),Math.round(e.y),e.passed]),[[100,f.x,f.y-30,false],[102,east.x+75,east.y,false]]);
 const reloaded=restore(serialize(restored));assert.deepEqual(reloaded.battle.getFort(f.id),restored.battle.getFort(f.id));
}
const safe={left:24,top:70,right:366,bottom:700};
const arrows=threatIndicators([
 {id:1,x:-100,y:422,hp:20},{id:2,x:900,y:422,hp:20},{id:3,x:600,y:422,hp:10},
 {id:4,x:195,y:30,hp:20},{id:5,x:195,y:950,hp:20},{id:6,x:195,y:422,hp:20},
 {id:7,x:1000,y:-100,hp:0},{id:8,x:400,y:422,hp:20}
],{left:0,top:0},1,390,844,safe);
assert.equal(arrows.length,3); // y=30 and x=400 are at least partly visible
assert.equal(arrows.find(a=>a.sector===0).id,3);
assert.equal(arrows.find(a=>a.sector===0).count,2);
assert.equal(arrows.find(a=>a.sector===4).id,1);
assert.equal(arrows.find(a=>a.sector===2).id,5);
assert(arrows.every(a=>a.x>=safe.left&&a.x<=safe.right&&a.y>=safe.top&&a.y<=safe.bottom));
console.log('PASS compact local pad separation, active legacy migration, visible/dead enemy exclusion and nearest threat grouping');

// A frozen enemy at a barrier attacks only its local HP. The station takes
// damage solely after the beast has physically reached the station façade.
const battle=new Battle(),barrier=FORT_SITES[0];
battle.rest=1000;battle.wave=3;battle.build(barrier.kind,barrier.id);
const monster={id:13,x:barrier.x,y:barrier.y-50,hp:100,maxHp:100,speed:40,fort:barrier.id,passed:false};
battle.monsters=[monster];
const health=battle.integrity,local=battle.getFort(barrier.id);
for(let i=0;i<60;i++)battle.tick(.05,()=>{},()=>{});
assert.equal(battle.integrity,health);assert(local.hp<local.maxHp);assert(!monster.passed);assert.equal(battle.attackTarget(monster).kind,'fort');
assert(!battle.underAttack);
local.hp=0;
let changed=false;
for(let i=0;i<1200;i++){
 battle.tick(.05,()=>{},()=>{});
 if(battle.integrity<health){assert(monster.passed);assert(Math.hypot(monster.x-PLATFORM_ATTACK_POINT.x,monster.y-PLATFORM_ATTACK_POINT.y)<=PLATFORM_ATTACK_RADIUS+1e-6);assert.equal(battle.attackTarget(monster).kind,'platform');changed=true;break;}
}
assert(changed&&battle.underAttack);
battle.monsters=[];for(let i=0;i<10;i++)battle.tick(.05,()=>{},()=>{});assert(!battle.underAttack);
console.log('PASS local wall damage, physical approach before station damage, station warning begins/ends with actual attack');
