import assert from 'node:assert/strict';
import {AlphaShift} from '../src/game/alpha.ts';import {Battle,blueprints,partCost} from '../src/game/battle.ts';import {B} from '../src/game/balance.ts';import {POINTS} from '../src/game/layout.ts';import {hire} from '../src/game/crew.ts';
import {guidanceGoal,routeIdentity,advanceGuidedDestination,clickedPad,clickedResource,manualDestination} from '../src/game/guidance.ts';
import {tutorialGoal} from '../src/game/tutorial.ts';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),tick=(m,t=.05)=>m.tick(t,0,0),move=(m,p)=>{for(let i=0;i<2200&&distance(m,p)>3&&!m.lost;i++)m.tick(.05,p.x-m.x,p.y-m.y);assert(!m.lost)};
const fresh=phase=>{const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,served:5,coins:300,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1}});if(phase===3){m.battle=new Battle();m.battle.rest=1000;m.sword=1;m.tutorialSwordDone=true;}return m;};
let m=new AlphaShift();const tree=m.nodes.find(n=>n.id===241),hit=clickedResource(m,tree);assert.equal(hit.nodeId,241);assert(distance(hit.destination,tree)<hit.reach);assert(distance(hit.destination,POINTS.wood)>700);
const ore=m.nodes.find(n=>n.resource==='scrap'&&n.hp>0);assert.equal(clickedResource(m,ore).nodeId,ore.id);
m.drops=[{id:tree.id,resource:'wood',x:tree.x+12,y:tree.y+9,count:4}];const pile=clickedResource(m,{x:tree.x+12,y:tree.y+1});assert.equal(pile.dropId,tree.id);assert(distance(pile.destination,pile.point)<pile.reach);
const pad=m.pads.find(p=>p.key==='pack');assert.equal(clickedPad(m,{x:pad.x,y:pad.y-28}).key,'pack');Object.assign(m,{x:pad.x,y:pad.y});assert.equal(clickedPad(m,{x:pad.x,y:pad.y-28}).key,'pack');
assert(distance(manualDestination(m,'hall'),POINTS.hall)<B.reach);assert(distance(manualDestination(m,'stove'),POINTS.stove)<B.reach);
// Actual collection while walking changes to a new lesson before reaching the
// old dotted endpoint; the automatic route must clear instead of continuing.
m=fresh(1);Object.assign(m,{served:0,fuelled:false,heat:30,x:1079,y:768,drops:[{id:109,resource:'coal',x:989,y:768,count:1}],bag:{wood:0,scrap:0,coal:0}});
const g=guidanceGoal(m),identity=routeIdentity(g);assert.equal(g.stage,'coal');assert.equal(g.dropId,109);const old={...g.destination};
for(let i=0;i<60&&m.bag.coal===0;i++)m.tick(.05,old.x-m.x,old.y-m.y);assert(m.bag.coal>0);assert(distance(m,old)>10);assert.equal(guidanceGoal(m).site,'stove');assert.equal(advanceGuidedDestination(m,identity),undefined);
// Same instruction, changed living node, can re-aim without a stale point.
m=new AlphaShift();const first=guidanceGoal(m),key=routeIdentity(first);m.nodes.find(n=>n.id===first.nodeId).hp=0;const next=guidanceGoal(m);assert.notEqual(next.nodeId,first.nodeId);assert.equal(routeIdentity(next),key);assert.deepEqual(advanceGuidedDestination(m,key),next.destination);
// The original tower center is outside the actual upgrade tile. A fully
// affordable goal leads naturally to the physical pad and completes there.
m=fresh(3);m.stock={wood:100,scrap:100,coal:100};const tower=guidanceGoal(m),towerPad=m.pads.find(p=>p.key==='archerTower');assert.equal(tower.action,'archerTower');assert.deepEqual(tower.destination,{x:towerPad.x,y:towerPad.y});assert(distance(tower.destination,POINTS.hall)>100);move(m,tower.destination);for(let i=0;i<200&&!m.battle.archerTower;i++)tick(m);assert(m.battle.archerTower);
m=fresh(3);m.sword=0;m.tutorialSwordDone=false;m.heat=12;m.bag.coal=1;assert.equal(guidanceGoal(m).site,'stove');assert.equal(tutorialGoal(m).stage,'fuel');
// A missing recipe is an actual source/warehouse objective, not an empty pad.
m=fresh(2);m.served=24;m.crew=[hire('cook'),hire('stoker')];m.stock={wood:0,scrap:30,coal:35};
const porter=guidanceGoal(m),porterPad=m.pads.find(p=>p.key==='porter');assert.equal(porter.action,'porter');assert.deepEqual(porter.destination,{x:porterPad.x,y:porterPad.y});assert(!m.trainUnlocked);
m.coins=2;assert.equal(guidanceGoal(m).site,'hall');assert.equal(guidanceGoal(m).stage,'earn-porter');
m.coins=300;m.crew.push(hire('porter'));assert(m.trainUnlocked);let supply=guidanceGoal(m);assert.equal(supply.site,'wood');assert(supply.nodeId!==undefined);assert(!supply.action);m.bag.wood=m.capacityFor('wood');assert.equal(guidanceGoal(m).site,'store');m.stock.wood=24;assert.equal(guidanceGoal(m).action,'repair');assert.equal(guidanceGoal(m).site,'train');
m.stock.coal=6;m.bag.coal=0;assert.equal(guidanceGoal(m).site,'coal');assert(guidanceGoal(m).rows.some(r=>r.icon==='coal'&&r.current===0&&r.needed===partCost(0).coal));
// Train boarding/departure is never superseded by the optional sword route.
m=fresh(3);m.sword=0;m.tutorialSwordDone=false;m.battle.repair=5;m.heat=12;assert.equal(guidanceGoal(m).site,'train');assert(!guidanceGoal(m).action);tick(m,.05);assert(m.battle.boarding);m.battle.aliveTime+=8.1;assert.equal(guidanceGoal(m).action,'depart');
console.log('PASS remote node/pile and raised pad clicks, actual mid-walk stale route clear, same-step live retarget, physical tower purchase, heat priority, material and full-bag guidance, actual boarding tile');
