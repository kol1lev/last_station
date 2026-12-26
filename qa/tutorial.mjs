import assert from 'node:assert/strict';
import {AlphaShift} from '../src/game/alpha.ts';import {Battle} from '../src/game/battle.ts';import {B} from '../src/game/balance.ts';import {tutorialGoal,advanceTutorial} from '../src/game/tutorial.ts';import {serialize,restore} from '../src/game/save.ts';
const dt=1/60,move=(m,p)=>{for(let i=0;i<2000&&Math.hypot(m.x-p.x,m.y-p.y)>4&&!m.lost;i++)m.tick(dt,p.x-m.x,p.y-m.y);assert(!m.lost);},wait=(m,t)=>{for(let i=0;i<Math.ceil(t/dt)&&!m.lost;i++)m.tick(dt,0,0);},until=(m,f,t=15)=>{for(let i=0;i<Math.ceil(t/dt)&&!m.lost&&!f();i++)m.tick(dt,0,0);assert(f(),`failed at ${m.age}: ${tutorialGoal(m)?.stage}`);};
// Follow actual guidance with movement and rest only, starting with no bag,
// money or repaired stove. Every transition must correspond to real action.
let m=new AlphaShift(),seen=[];
const initial=tutorialGoal(m),near=m.nodes.filter(n=>n.resource==='wood'&&n.hp>0).sort((a,b)=>Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(b.x-m.x,b.y-m.y))[0];assert.equal(initial.nodeId,near.id);assert(Math.hypot(initial.point.x-initial.destination.x,initial.point.y-initial.destination.y)<initial.reach);
for(const stage of ['wood','metal','repair','coal','fuel','hall','upgrade']){
 let g=tutorialGoal(m);assert.equal(g?.stage,stage);seen.push(stage);move(m,g.destination);
 if(stage==='upgrade'){
  assert.equal(g.title,'Рюкзак');assert.deepEqual(g.rows.map(r=>r.needed),[3,2]);
  for(let i=0;i<12&&m.pack===0;i++){
   const q=tutorialGoal(m);assert(q&&q.stage==='upgrade');move(m,q.destination);
   until(m,()=>m.pack>0||tutorialGoal(m)?.site!==q.site||tutorialGoal(m)?.action!==q.action,20);
  }
  assert.equal(m.pack,1);assert(m.tutorialDone);break;
 }
 until(m,()=>tutorialGoal(m)?.stage!==stage);
 if(stage==='wood')assert(m.bag.wood>=2);
 if(stage==='metal')assert(m.bag.scrap>=1);
 if(stage==='repair')assert(m.fixed&&m.stoveBuild.wood===2&&m.stoveBuild.scrap===1);
 if(stage==='coal')assert(m.bag.coal>=1);
 if(stage==='fuel')assert(m.fuelled);
 if(stage==='hall'){assert.equal(m.served,1);assert.equal(m.coins,B.passengerPay);}
}
assert(!tutorialGoal(m));assert(restore(serialize(m)).tutorialDone);assert.equal(m.coins,6);console.log('PASS actual unobstructed tutorial stages',seen.join('→'),'game seconds',m.age.toFixed(2));
// Leave the lesson without buying; it fades and permanently completes.
let skip=new AlphaShift();Object.assign(skip,{fixed:true,fuelled:true,served:1,coins:6,heat:90});advanceTutorial(skip);assert.equal(tutorialGoal(skip).stage,'upgrade');skip.age+=59;assert(tutorialGoal(skip).strength<1);skip.age+=2;advanceTutorial(skip);assert(skip.tutorialDone);assert(!tutorialGoal(restore(serialize(skip))));
let cold=new AlphaShift();Object.assign(cold,{fixed:true,fuelled:true,served:1,coins:6,heat:12,bag:{coal:1,wood:0,scrap:0}});advanceTutorial(cold);assert.equal(tutorialGoal(cold).stage,'fuel');
let legacy=JSON.parse(serialize(skip));delete legacy.state.tutorialDone;delete legacy.state.tutorialUpgradeAt;delete legacy.state.tutorialUpgradeBaseline;assert(restore(JSON.stringify(legacy)).tutorialDone);
// Phase two: exact real cook then stoker pads; missing coins directs toward
// the earning platform; phase III only sword and no forced gameplay action.
const phase2=()=>Object.assign(new AlphaShift(),{fixed:true,fuelled:true,phase:2,served:5,coins:30,heat:100,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1}});
let next=phase2();let guide=tutorialGoal(next);assert.equal(guide.stage,'cook');assert.deepEqual(guide.point,(({x,y})=>({x,y}))(next.pads.find(p=>p.key==='cook')));move(next,guide.destination);until(next,()=>next.crew.some(w=>w.job==='cook'));assert.equal(next.coins,16);guide=tutorialGoal(next);assert.equal(guide.stage,'stoker');move(next,guide.destination);until(next,()=>next.crew.some(w=>w.job==='stoker'));assert.equal(next.coins,1);guide=tutorialGoal(next);assert.equal(guide.stage,'earn-porter');assert.equal(guide.rows[0].needed,10);
next.coins=10;guide=tutorialGoal(next);assert.equal(guide.stage,'porter');assert.deepEqual(guide.point,(({x,y})=>({x,y}))(next.pads.find(p=>p.key==='porter')));move(next,guide.destination);until(next,()=>next.crew.some(w=>w.job==='porter'));assert.equal(next.coins,0);assert.equal(tutorialGoal(next).stage,'train');
let poor=phase2();poor.coins=3;assert.equal(tutorialGoal(poor).stage,'earn-cook');assert.equal(tutorialGoal(poor).rows[0].needed,14);
let sword=phase2();sword.phase=3;sword.battle=new Battle();sword.battle.rest=1000;guide=tutorialGoal(sword);assert.equal(guide.stage,'sword');move(sword,guide.destination);until(sword,()=>sword.sword>0);assert.equal(sword.coins,6);assert(!tutorialGoal(sword));assert(restore(serialize(sword)).tutorialSwordDone);
let old=phase2();old.phase=3;old.battle=new Battle();old.battle.wave=4;let raw=JSON.parse(serialize(old));delete raw.state.tutorialSwordDone;assert(!tutorialGoal(restore(JSON.stringify(raw))));console.log('PASS phase2 physical cook/stoker/porter, actual coin shortfall and phase3 sword/legacy');
for(const [key,site,material,amount] of [['axe','wood','wood',B.firstAxeWood],['pick','coal','scrap',B.firstPickScrap]]){
 let q=phase2();q.coins=37;q.bag[material]=2;q.stock[material]=1;const cost=q.costFor(key);assert.equal(cost[material],amount);assert.equal(cost.coins,0);let pad=q.pads.find(p=>p.key===key);Object.assign(q,{x:pad.x,y:pad.y});wait(q,2);
 const order=q.orderAt(site,key);assert(order&&order.progress===3);assert.equal(q.coins,37);assert.equal(order.remaining[material],amount-3);
 q=restore(serialize(q));assert.equal(q.orderAt(site,key).progress,3);q.stock[material]=amount-3;until(q,()=>q.toolLevels[material==='wood'?'wood':'coal']===1);assert.equal(q.coins,37);assert.equal(q.costFor(key).coins,24);
 let prior=JSON.parse(serialize(phase2()));prior.state.construction=[{key,site,label:'old',total:9,progress:4,remaining:{coins:5,wood:0,scrap:0}}];let migrated=restore(JSON.stringify(prior));assert.equal(migrated.coins,34);assert(!migrated.orderAt(site,key));assert.equal(restore(serialize(migrated)).coins,34);
 const lower=material==="wood"?5:4,preview=JSON.parse(serialize(phase2()));preview.state.construction=[{key,site,label:"preview",total:lower,progress:2,remaining:{wood:material==="wood"?lower-2:0,scrap:material==="scrap"?lower-2:0,coins:0}}];const credited=restore(JSON.stringify(preview));assert.equal(credited.orderAt(site,key).progress,2);assert.equal(credited.orderAt(site,key).remaining[material],amount-2);assert.equal(credited.orderAt(site,key).total,amount);assert.deepEqual(restore(serialize(credited)).orderAt(site,key),credited.orderAt(site,key));
}
// Early resource upgrade never skips a not-yet-completed rescue lesson.
let early=new AlphaShift();early.toolLevels.wood=1;advanceTutorial(early);assert(!early.tutorialDone);assert.equal(tutorialGoal(early).stage,'wood');
console.log('PASS first actual material purchase, save/partial, later coin price, exact old refunds, no early tutorial skip');
