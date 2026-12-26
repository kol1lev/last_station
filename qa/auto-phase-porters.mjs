import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {POINTS,SPAWN} from "../src/game/layout.ts";
import {B} from "../src/game/balance.ts";
import {restore,serialize} from "../src/game/save.ts";
import {taskDisplay} from "../src/game/hud.ts";
import {StationMetrics} from "../src/analytics.ts";
import {hire} from "../src/game/crew.ts";import {Battle,partCost} from "../src/game/battle.ts";import {tutorialGoal} from "../src/game/tutorial.ts";
const fresh=()=>Object.assign(new AlphaShift(),{phase:2,fixed:true,fuelled:true,heat:100,coins:100,served:5,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1}});
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y}),tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)m.tick(.05,0,0)};
let m=fresh();m.served=22;m.queue=2;m.passengers=[{id:1,x:1292,y:719,state:"wait"},{id:2,x:1317,y:719,state:"wait"}];
assert.equal(B.unlockTrainGuests,24);assert.match(taskDisplay(m),/22\/24/);assert(!m.pads.some(p=>p.site==="train"));assert(!m.actions("train").some(a=>a.key==="dispatch"));
assert(m.serve());assert.equal(m.served,23);assert.equal(m.phase,2);assert(!m.battle);
assert(m.serve());assert.equal(m.served,24);assert.equal(m.phase,2);assert(!m.battle);assert.equal(m.coins,112);assert.equal(m.heat,84);
assert.match(taskDisplay(m),/24\/24/);assert.match(taskDisplay(m),/Повар/);assert.match(taskDisplay(m),/Кочегар/);assert.match(taskDisplay(m),/Носильщик/);
for(const guests of [23,24,39])for(const jobs of [[],["cook"],["stoker"],["porter"],["cook","stoker"],["cook","porter"],["stoker","porter"],["cook","stoker","porter"],["cook","stoker","porter","porter"]]){
 let a=fresh();a.served=guests;a.crew=jobs.map(hire);a.stock={wood:10,scrap:20,coal:30};at(a,{x:1590,y:548});let s=restore(serialize(a));assert(s&&s.phase===2);tick(s,.05);
 const unlocked=["cook","stoker","porter"].every(job=>jobs.includes(job));
 assert.equal(s.trainUnlocked,unlocked);assert.equal(s.trainPrerequisites.ready,unlocked&&guests>=24);assert.equal(s.phase,2);assert(!s.battle);assert.equal(s.coins,100);assert.deepEqual(s.stock,{wood:10,scrap:20,coal:30});
 assert.equal(s.pads.some(p=>p.site==="train"),unlocked);assert.equal(!!s.costFor("repair"),unlocked);
 const same=restore(serialize(s));tick(same,.05);assert.equal(same.coins,s.coins);assert.deepEqual(same.stock,s.stock);
}
for(const key of ["cook","stoker","porter"]){
 if(key==="porter"){assert(!m.trainUnlocked);assert.equal(tutorialGoal(m).stage,"porter");assert.equal(tutorialGoal(m).site,"store");assert(!m.costFor("repair"));}
 const p=m.pads.find(p=>p.key===key);at(m,p);for(let i=0;i<100&&!m.crew.some(w=>w.job===key);i++)tick(m,.05);assert(m.crew.some(w=>w.job===key));assert.equal(m.phase,2);assert(!m.battle);}
assert(m.trainUnlocked);assert.equal(tutorialGoal(m).stage,"train");assert.equal(m.coins,73);
const cost=partCost(0);assert.deepEqual([cost.wood,cost.scrap,cost.coal,cost.coins],[12,11,12,0]);
m.stock={wood:10,scrap:20,coal:6};m.bag={wood:12,scrap:11,coal:12};m.bottomless=true;m.crew.forEach(w=>w.wait=1000);
let trainPad=m.pads.find(p=>p.site==="train");assert.equal(trainPad.key,"repair");at(m,trainPad);tick(m,2);let partial=m.orderAt("train","repair");assert(partial.progress>0&&partial.progress<35);assert.equal(m.phase,2);assert(!m.battle);const paid=partial.progress;
m=restore(serialize(m));assert.equal(m.orderAt("train","repair").progress,paid);at(m,{x:trainPad.x+90,y:trainPad.y});tick(m,1);assert.equal(m.orderAt("train","repair").progress,paid);at(m,trainPad);
for(let i=0;i<400&&!m.battle;i++)tick(m,.05);assert.equal(m.phase,3);assert.equal(m.battle.repair,1);assert.equal(m.battle.rest,B.openingAlarmSec);assert.equal(m.battle.wave,0);assert.deepEqual(m.bag,{wood:0,scrap:0,coal:0});assert.deepEqual(m.stock,{wood:16,scrap:25,coal:6});assert.equal(m.coins,85);assert(!m.orderAt("train","repair"));
const b=m.battle;at(m,{x:trainPad.x+90,y:trainPad.y});tick(m,.2);assert.equal(m.battle,b);assert.equal(m.coins,85);assert.equal(m.battle.repair,1);
const old=Object.assign(fresh(),{phase:3,battle:new Battle(),crew:[]});old.battle.repair=0;const legacy=restore(serialize(old));assert.equal(legacy.phase,3);assert.equal(legacy.crew.length,0);assert.equal(legacy.battle.repair,0);
// Existing v100 phase-II partial orders were legal without a porter. Preserve
// their paid material, but do not consume anything else or finish until hired.
let oldFrame=Object.assign(fresh(),{served:24,crew:[hire("cook"),hire("stoker")],stock:{wood:25,scrap:25,coal:30}});
const oldLedger={site:"train",key:"repair",label:"Ходовая рама",total:69,progress:11,remaining:{wood:13,scrap:21,coal:24,coins:0},playerApproved:true,padOnly:true};
const creditedLedger={...oldLedger,label:"Сборка: Ходовая рама",total:35,remaining:{wood:1,scrap:11,coal:12,coins:0}};
oldFrame.construction=[oldLedger];at(oldFrame,{x:POINTS.train.x,y:POINTS.train.y+1});oldFrame.crew.forEach(w=>w.wait=1000);
oldFrame=restore(serialize(oldFrame));assert.deepEqual(oldFrame.orderAt("train","repair"),creditedLedger);assert(!oldFrame.trainUnlocked);assert(!oldFrame.costFor("repair"));
const oldEvents=[],oldMeter=new StationMetrics(e=>oldEvents.push(e));oldMeter.begin(oldFrame,true);
const locked=JSON.stringify(oldFrame.stock);oldFrame.purchase("repair");tick(oldFrame,3);
assert.equal(JSON.stringify(oldFrame.stock),locked);assert.deepEqual(oldFrame.orderAt("train","repair"),creditedLedger);assert(!oldFrame.battle);oldMeter.observe(oldFrame);assert.deepEqual(oldEvents,[]);
assert.equal(oldFrame.recipeAt("train").find(r=>r.icon==="crew").current,0);assert.match(oldFrame.goal,/носильщика/);
oldFrame=restore(serialize(oldFrame));assert.deepEqual(oldFrame.orderAt("train","repair"),creditedLedger);
const portPad=oldFrame.pads.find(p=>p.key==="porter");at(oldFrame,portPad);for(let i=0;i<100&&!oldFrame.trainUnlocked;i++)tick(oldFrame,.05);
assert(oldFrame.trainUnlocked);assert.equal(oldFrame.coins,90);assert.equal(oldFrame.phase,2);assert.deepEqual(oldFrame.orderAt("train","repair"),creditedLedger);oldMeter.observe(oldFrame);oldMeter.observe(oldFrame);assert.deepEqual(oldEvents.map(e=>[e.event,e.phase,e.properties]),[["worker_hired",2,{role:"porter"}]]);
oldFrame.crew.forEach(w=>w.wait=1000);at(oldFrame,oldFrame.pads.find(p=>p.key==="repair"));for(let i=0;i<600&&!oldFrame.battle;i++)tick(oldFrame,.05);
assert.equal(oldFrame.phase,3);assert.equal(oldFrame.battle.repair,1);assert.equal(oldFrame.battle.rest,B.openingAlarmSec);
assert.deepEqual(oldFrame.stock,{wood:30,scrap:19,coal:18});assert.equal(oldFrame.coins,102);oldMeter.observe(oldFrame);oldMeter.observe(oldFrame);assert.deepEqual(oldEvents.map(e=>[e.event,e.phase,e.properties]),[["worker_hired",2,{role:"porter"}],["phase_enter",3,{from:2,to:3}]]);
console.log("PASS three actual hires unlock first train part only; 24 rescued required for phase III; second porter optional, legacy dormant ledger conserved, exact last payment when quota met starts phase III at repair1/rest35; former phase3 saves unchanged");
for(const pack of [0,2])for(let a=0;a<24;a++){
 const q=fresh();q.pack=pack;at(q,{x:POINTS.hall.x+44*Math.cos(a*Math.PI/12),y:POINTS.hall.y+44*Math.sin(a*Math.PI/12)});tick(q,2);assert.equal(q.pack,pack);assert.equal(q.coins,100);assert(!q.bottomless);assert(!q.orderAt("hall",pack===2?"bottomless":"pack"));
}
m=fresh();let p=m.pads.find(p=>p.key==="pack");assert.equal(p.site,"hall");assert.deepEqual([p.x,p.y],[1184,722]);assert(Math.hypot(p.x-POINTS.hall.x,p.y-POINTS.hall.y)>B.reach+p.radius);
m.stock={wood:9,scrap:6,coal:0};at(m,p);tick(m,.15);assert(m.orderAt("hall","pack").progress>0);tick(m,4);assert.equal(m.pack,2);assert.equal(m.coins,100);assert.deepEqual(m.stock,{wood:0,scrap:0,coal:0});tick(m,3);assert(!m.bottomless);m.purchase("bottomless");tick(m,.6);assert.equal(m.coins,100);tick(m,4);assert(m.bottomless);assert.equal(m.coins,50);
m=fresh();let raw=JSON.parse(serialize(m));Object.assign(raw.state,{x:1192,y:756,construction:[{site:"store",key:"pack",label:"Рюкзак",progress:2,total:4,remaining:{coins:2,wood:0,scrap:0},playerApproved:true}]});m=restore(JSON.stringify(raw));assert(!m.orderAt("hall","pack"));assert.equal(m.coins,102);tick(m,2);assert.equal(m.coins,102);assert.equal(m.pack,0);m=restore(serialize(m));assert.equal(m.coins,102);m.stock={wood:3,scrap:2,coal:0};at(m,m.pads.find(p=>p.key==="pack"));tick(m,.15);assert(m.orderAt("hall","pack").progress>0);for(let i=0;i<40&&!m.pack;i++)tick(m,.05);assert.equal(m.pack,1);assert.equal(m.coins,102);
console.log("PASS separate raised backpack footprint, two material tiers and deliberate 50, exact old refund, immediate real resource transfer");
m=fresh();const events=[],meter=new StationMetrics(e=>events.push(e));meter.begin(m,false);p=m.pads.find(p=>p.key==="porter");at(m,p);for(let i=0;i<100&&m.crew.length===0;i++){tick(m,.05);meter.observe(m);}assert.equal(m.coins,90);assert.equal(m.crew.length,1);tick(m,2);assert.equal(m.crew.length,1);assert.equal(m.coins,90);assert.equal(m.costFor("porter2").coins,20);m.purchase("porter2");
for(let i=0;i<100&&m.crew.length===1;i++){tick(m,.05);meter.observe(m);}assert.equal(m.crew.length,2);assert.equal(m.coins,70);assert.equal(events.filter(e=>e.event==="worker_hired"&&e.properties.role==="porter").length,2);assert(!m.actions("store").some(a=>["porter","porter2"].includes(a.key)));
at(m,SPAWN);const sum=(q,k)=>q.stock[k]+q.crew.filter(w=>w.cargo===k).reduce((n,w)=>n+w.load,0);const harvested={wood:sum(m,"wood"),scrap:sum(m,"scrap"),coal:sum(m,"coal")};let orig=m.gatherAt.bind(m);
m.gatherAt=(x,y,k,count,range,toGround)=>{let got=orig(x,y,k,count,range,toGround);if(!toGround)harvested[k]+=got;return got;};
let bothMoving=false;
for(let i=0;i<1400;i++){
 tick(m,.05);const active=m.crew.filter(w=>!w.returning&&w.porterTarget);assert.equal(new Set(active.map(w=>w.porterTarget)).size,active.length);
 if(active.length===2)bothMoving=true;
 for(const k of ["wood","coal","scrap"])assert.equal(sum(m,k),harvested[k]);
}
assert(bothMoving&&!m.lost);assert(m.crew.every(w=>w.trips>=2));assert(m.stock.wood>0&&m.stock.coal>0&&m.stock.scrap>0);
const saved=restore(serialize(m));assert(saved);assert.deepEqual(saved.crew,m.crew);assert.deepEqual(saved.stock,m.stock);console.log("PASS actual two porters separate reserved trips and conserved node harvest, physical stock deliveries",m.crew.map(w=>w.trips),m.stock);
