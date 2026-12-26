import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AlphaShift } from '../src/game/alpha.ts';
import { Battle, ENEMY_DAMAGE_FACTOR, PLATFORM_ATTACK_POINT } from '../src/game/battle.ts';
import { enemyEntryRoute, ENEMY_ENTRY_ROUTES } from '../src/game/enemy-entry.ts';
import { WORLD, POINTS } from '../src/game/layout.ts';
import { FORT_SITES, fortById } from '../src/game/perimeter.ts';
import { STRUCTURES, STRUCTURE_IDS, structurePoint } from '../src/game/structures.ts';
import { serialize, restore } from '../src/game/save.ts';
import { threatIndicators } from '../src/game/threat-indicators.ts';
const dt=.05,step=b=>b.tick(dt,()=>{},()=>{}),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),point=([x,y])=>({x,y});
const yard=readFileSync(process.env.STATION_YARD_SVG??new URL('../public/art/yard.svg',import.meta.url),'utf8');
const shells=[];
for(const a of yard.matchAll(/<path[^>]*data-biome-layer="(?:wood|coal|scrap)-(?:outer|shadow)"[^>]*>/g)){
  const d=a[0].match(/\bd="([^"]*)"/)[1];
  for(const loop of d.matchAll(/M([^Z]+)Z/g))shells.push(Array.from(loop[1].matchAll(/(-?[\d.]+),(-?[\d.]+)/g),m=>({x:+m[1],y:+m[2]})));
}
assert(shells.length>=10);
const segmentGap=(p,a,b)=>{const x=b.x-a.x,y=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/Math.max(1e-10,x*x+y*y)));return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y)};
function shellGap(p){
  let best=Infinity;
  for(const poly of shells){
    let inside=false;
    for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];best=Math.min(best,segmentGap(p,a,b));if((a.y>p.y)!=(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}
    if(inside)return 0;
  }
  return best;
}
const actualStructures=new Set(),travelTimes=[],minSpawn=[],routeGaps=[],seen=new Set();
for(let id=0;id<ENEMY_ENTRY_ROUTES.length;id++){
  let b=new Battle();Object.assign(b,{wave:3,rest:10000,nextId:id});b.spawn();
  let e=b.monsters[0],route=enemyEntryRoute(id),spawn=point(route[0]);
  assert.equal(e.id,id);assert.deepEqual({x:e.x,y:e.y},spawn);assert(!seen.has(route[0].join()));seen.add(route[0].join());
  assert(e.x>=WORLD.left+40&&e.x<=WORLD.right-40&&e.y>=WORLD.top+40&&e.y<=WORLD.bottom-40);
  assert(dist(e,PLATFORM_ATTACK_POINT)>=530);minSpawn.push(dist(e,PLATFORM_ATTACK_POINT));
  const gap=shellGap(e);assert(gap>=38,JSON.stringify([id,gap]));
  for(let j=1;j<route.length;j++){
    const a=point(route[j-1]),q=point(route[j]),n=Math.ceil(dist(a,q)/3);
    for(let k=0;k<=n;k++){const p={x:a.x+(q.x-a.x)*k/n,y:a.y+(q.y-a.y)*k/n},g=shellGap(p);assert(g>=7,JSON.stringify([id,j,p,g]));routeGaps.push(g);}
  }
  const f=fortById(e.fort);assert(f);b.build(f.kind,f.id);e.hp=e.maxHp=500;
  let arrived=false,firstDamage=undefined,reloaded=false;
  for(let i=0;i<4200;i++){
    const old={x:e.x,y:e.y},enRoute=e.entryStep!==undefined;step(b);
    assert(dist(old,e)<=e.speed*dt+1e-6,JSON.stringify([id,old,e]));
    if(enRoute){assert.equal(b.damagingMonsters.length,0);if(e.entryStep!==undefined)assert(!b.attackTarget(e));}
    if(e.entryStep!==undefined&&!reloaded&&dist(e,spawn)>12){
      const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,served:24,battle:b});
      const s=restore(serialize(m));assert(s);assert.deepEqual(s.battle.monsters,b.monsters);
      b=s.battle;e=b.monsters[0];assert.equal(b.damagingMonsters.length,0);reloaded=true;
    }
    if(b.damagingMonsters.length){
      const target=b.attackTarget(e);assert(target);firstDamage??=b.aliveTime;if(target.site)actualStructures.add(target.site);
      if(target.kind==='platform'){arrived=true;break;}
    }
  }
  assert(arrived,JSON.stringify([id,e]));assert(firstDamage>=2,JSON.stringify([id,firstDamage]));if(route.length>1)assert(reloaded);
  travelTimes.push(firstDamage);
}
assert(STRUCTURE_IDS.every(id=>actualStructures.has(id)),Array.from(actualStructures));assert(!actualStructures.has("yardCart"));
console.log('PASS 20 remote spawn locations',Math.round(Math.min(...minSpawn))+'–'+Math.round(Math.max(...minSpawn)),'from platform, actual outer resource/shadow gap >=38, all waypoint sweeps min',Math.min(...routeGaps).toFixed(2),', physical paths and live save progress, all '+STRUCTURE_IDS.length+' damageable structures, first damage',Math.min(...travelTimes).toFixed(2)+'–'+Math.max(...travelTimes).toFixed(2)+'s');
assert.equal(ENEMY_DAMAGE_FACTOR,.8);
const safe={left:24,top:70,right:366,bottom:700};
const indicators=b=>threatIndicators(b.damagingMonsters,{left:0,top:0},1,390,844,safe);
const enemy=(p,extra)=>({id:1,x:p.x,y:p.y,hp:100,maxHp:100,speed:0,...extra});
const initial=()=>Object.assign(new Battle(),{wave:3,rest:1000});
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,[a,b]);
let b=initial(),f=FORT_SITES[0];b.build(f.kind,f.id);let e=enemy({x:f.x,y:f.y-60},{fort:f.id,passed:false,approachChecked:true});b.monsters=[e];step(b);assert.equal(indicators(b).length,0);
e.y=f.y-10;const original=b.getFort(f.id).hp;assert.equal(indicators(b).length,0,'no arrow before real damage even on contact');
step(b);near(original-b.getFort(f.id).hp,dt*(4+3*.7)*.8);assert.equal(indicators(b).length,1);assert.equal(indicators(b)[0].id,1);
const visible=threatIndicators(b.damagingMonsters,{left:e.x-195,top:e.y-422},1,390,844,safe);assert.equal(visible.length,0);
b.getFort(f.id).hp=0;assert.equal(indicators(b).length,0);
b=initial();const store=structurePoint('store');e=enemy(store,{passed:true,structureTarget:'store'});b.monsters=[e];const hp=b.getStructure('store').hp;step(b);near(hp-b.getStructure('store').hp,dt*(7.4+3*.75)*.8);assert.equal(indicators(b).length,1);b.structures.store=0;assert.equal(indicators(b).length,0);
b=initial();e=enemy(PLATFORM_ATTACK_POINT,{passed:true,structureHandled:true});b.monsters=[e];const integrity=b.integrity;step(b);near(integrity-b.integrity,dt*(1.5+.18*3)*.8);assert.equal(indicators(b).length,1);assert(b.underAttack);e.hp=0;assert.equal(indicators(b).length,0);
assert.match(readFileSync(new URL('../src/game/GameScene.ts',import.meta.url),'utf8'),/threatIndicators\(b\.damagingMonsters,/);
console.log('PASS exactly 0.8 incoming damage for wall/building/platform, red arrows only after actual damage, visible/dead/destroyed target exclusion');
