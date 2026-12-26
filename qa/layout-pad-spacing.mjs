import assert from 'node:assert/strict';
import {AlphaShift} from '../src/game/alpha.ts';
import {Battle} from '../src/game/battle.ts';
import {hire} from '../src/game/crew.ts';
import {STRUCTURE_IDS} from '../src/game/structures.ts';
import {isUpgrade} from '../src/game/upgrades.ts';
import {restore,serialize} from '../src/game/save.ts';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const shape=p=>isUpgrade(p.key)?[[p.x-p.radius*1.28*1.015,p.y],[p.x,p.y-p.radius*.7*1.015],[p.x+p.radius*1.28*1.015,p.y],[p.x,p.y+p.radius*.7*1.015]]:
  Array.from({length:128},(_,i)=>[p.x+(p.radius+.01)*Math.cos(i*Math.PI/64),p.y+(p.radius+.01)*Math.sin(i*Math.PI/64)]);
function overlaps(a,b){
 const A=shape(a),B=shape(b);
 for(const s of [A,B])for(let i=0;i<s.length;i++){
  const v=s[i],w=s[(i+1)%s.length],x=v[1]-w[1],y=w[0]-v[0];
  const aa=A.map(p=>p[0]*x+p[1]*y),bb=B.map(p=>p[0]*x+p[1]*y);
  if(Math.max(...aa)<Math.min(...bb)||Math.max(...bb)<Math.min(...aa))return false;
 }return true;
}
let configurations=0;
for(const phase of [1,2,3])for(let bits=0;bits<16;bits++)for(const ruined of [false,true]){
 const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,served:30,heat:100,coins:1000,crew:['porter','stoker','cook','mechanic'].filter((_,i)=>bits&(1<<i)).map(hire)});
 if(phase===3){m.battle=new Battle();m.battle.rest=1000;if(ruined)for(const id of STRUCTURE_IDS)m.battle.structures[id]=0;}
 const pads=m.pads;configurations++;
 for(let i=0;i<pads.length;i++)for(let j=0;j<i;j++){
  const a=pads[i],b=pads[j];if(d(a,b)>a.radius*1.31+b.radius*1.31)continue;
  assert(!overlaps(a,b),`overlap ${a.site}:${a.key} ${b.site}:${b.key}`);
 }
 for(const p of pads){Object.assign(m,{x:p.x,y:p.y});assert.equal(m.purchasePadAt()?.site,p.site);assert.equal(m.purchasePadAt()?.key,p.key);}
}
const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,served:30,heat:100,coins:100,battle:new Battle(),crew:[],x:1446,y:835});
m.battle.rest=1000;
const restored=restore(serialize(m));const pad=restored.pads.find(p=>p.key==='stoker');assert.deepEqual([pad.x,pad.y],[1426,846]);assert(!restored.purchasePadAt());for(let i=0;i<40;i++)restored.tick(.05,0,0);assert.equal(restored.coins,100);
Object.assign(restored,{x:pad.x,y:pad.y});for(let i=0;i<40;i++)restored.tick(.05,0,0);assert(restored.crew.some(w=>w.job==='stoker'));assert.equal(restored.coins,85);
console.log('PASS',configurations,'physical pad configurations, all actual centers, old stove tile no surprise spending, new tile actual hire');
