import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {POINTS} from "../src/game/layout.ts";
import {UPGRADE_PADS} from "../src/game/upgrades.ts";
import {hire} from "../src/game/crew.ts";
import {serialize,restore} from "../src/game/save.ts";
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y}),tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)m.tick(.05,0,0)};
function fresh(phase=2){const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,coins:100,served:phase===1?0:14,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},crew:[]});if(phase===3){m.battle=new Battle();m.battle.rest=1000;}return m;}
for(const [key,phase,site] of [["stoker",2,"stove"],["porter",2,"store"],["cook",2,"canteen"],["mechanic",3,"workshop"]]){
 let m=fresh(phase),p=m.pads.find(x=>x.key===key);assert(p);
 // A visible square extends past the service radius. Its own site must win.
 at(m,{x:p.x+17.5,y:p.y});
 assert.equal(m.purchasePadAt().site,site);assert.equal(m.purchaseSite().id,site);
 const price=m.costFor(key).coins;m.coins=5;tick(m,1.1);
 const order=m.orderAt(site,key);assert(order&&order.progress===5&&m.coins===0);
 tick(m,1);assert.equal(order.progress,5);m.coins=price-5;tick(m,2.5);
 assert(m.crew.some(w=>w.job===key)&&m.coins===0&&!m.orderAt(site,key));
}
let m=fresh(2),p=m.pads.find(q=>q.key==="stoker");at(m,{x:p.x+17.5,y:p.y});
 // A saved pre-fix latch could have been created without an order.
 const old=JSON.parse(serialize(m));old.state.heldPad="stove:stoker";old.state.padLatched=true;delete old.state.padCompleted;
 m=restore(JSON.stringify(old));tick(m,2);assert(m.crew.some(w=>w.job==="stoker")&&m.coins===85);
class TemporarilyUnavailable extends AlphaShift{
 disabled=true;
 actionsForPlayer(){return this.disabled?[]:super.actionsForPlayer();}
}
m=Object.assign(new TemporarilyUnavailable(),{phase:2,fixed:true,fuelled:true,heat:100,coins:100,served:5,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},stock:{wood:9,scrap:6,coal:0}});
p=m.pads.find(q=>q.key==="pack");at(m,p);tick(m,1.2);assert(!m.orderAt("hall","pack")&&!m.pack&&m.coins===100);
m.disabled=false;tick(m,.15);assert(m.orderAt("hall","pack").progress>0);
for(let i=0;i<80&&m.pack===0;i++)tick(m,.05);assert.equal(m.pack,1);assert.equal(m.coins,100);
tick(m,.3);const half=m.orderAt("hall","pack").progress;assert(half>0);m.resetUpgradeHold();m=restore(serialize(m));assert.equal(m.orderAt("hall","pack").progress,half);
for(let i=0;i<80&&m.pack===1;i++)tick(m,.05);assert.equal(m.pack,2);assert.equal(m.coins,100);tick(m,5);assert(!m.bottomless);assert.equal(m.coins,100);
m=fresh(2);m.crew=[hire("stoker")];p={x:POINTS.stove.x+UPGRADE_PADS.stokerBoost.dx,y:POINTS.stove.y+UPGRADE_PADS.stokerBoost.dy};at(m,p);tick(m,1.1);assert(!m.stokerBoost&&m.coins===100);m.phase=3;m.battle=new Battle();m.battle.rest=1000;tick(m,.5);assert.equal(m.coins,100);tick(m,2.5);assert(m.stokerBoost&&m.coins===70);
console.log("PASS exact normal tile beyond service radius, incoming coins complete held purchase, legacy stranded latch recovery, temporary actions, fresh repeat hold/pause/save, newly unlocked pad");

// A first-ever or one-time upgrade cannot legitimately be completed while its
// purchase option is still present. Recover stale legacy latches safely.
let bad=fresh(2);bad.stock={wood:3,scrap:2,coal:0};let px=bad.pads.find(p=>p.key==="pack");at(bad,px);
let raw=JSON.parse(serialize(bad));raw.state.heldPad="hall:pack";raw.state.padLatched=true;delete raw.state.padCompleted;
bad=restore(JSON.stringify(raw));tick(bad,2);assert.equal(bad.pack,1);assert.equal(bad.coins,100);
console.log("PASS legacy first-ever upgrade stranded latch recovery");

// The tower and all three paid archer hires share the same square; every
// purchase starts a new full .9-second hold, without stepping away.
let chain=fresh(3);chain.stock={wood:30,scrap:30,coal:0};let ft=chain.pads.find(p=>p.key==="archerTower");at(chain,ft);
for(let i=0;i<100&&!chain.battle.archerTower;i++)tick(chain,.05);
assert(chain.battle.archerTower&&!chain.battle.archers.length);const cash=chain.coins;
tick(chain,.6);assert.equal(chain.coins,cash);chain=restore(serialize(chain));tick(chain,.6);assert.equal(chain.coins,cash);assert.equal(chain.battle.archers.length,0);
for(let i=0;i<100&&chain.battle.archers.length===0;i++)tick(chain,.05);
assert.equal(chain.battle.archers.length,1);assert.equal(chain.coins,cash-12);
tick(chain,.6);assert.equal(chain.coins,cash-12);tick(chain,5);assert.equal(chain.battle.archers.length,3);assert.equal(chain.coins,cash-36);
console.log("PASS continuous tower-to-first archer and all three timed purchases, no duplicate payment");

for(const [key,site,max,initial] of [["axe","wood",2,200],["pick","coal",2,200],["sword","workshop",3,250],["pack","hall",2,200]]){
 const a=fresh(2);a.coins=initial;a.stock.wood=20;a.stock.scrap=20;const p=a.pads.find(p=>p.key===key);at(a,p);
 const level=()=>key==="axe"?a.toolLevels.wood:key==="pick"?a.toolLevels.coal:key==="pack"?a.pack:a.sword;
 if(key==="sword"){tick(a,.75);assert.equal(level(),0);assert(!a.orderAt(site,key));}else{tick(a,.15);assert(a.orderAt(site,key)?.progress>0);}
 assert.equal(a.coins,initial);
 for(let i=0;i<160&&!level();i++)tick(a,.05);
 assert.equal(level(),1);const cash=a.coins;
 tick(a,key==="pack"?.3:.7);assert.equal(level(),1);assert.equal(a.coins,cash);if(key==="pack")assert(a.orderAt(site,key)?.progress>0);
 tick(a,9);assert.equal(level(),max);assert(!a.bottomless);assert.equal(a.pads.filter(p=>p.site===site&&p.key===key).length,0);
}
let low=fresh(2);low.coins=0;low.stock.wood=low.costFor("axe").wood;let a=low.pads.find(p=>p.key==="axe");at(low,a);for(let i=0;i<120&&!(low.toolLevels.wood===1&&low.orderAt("wood","axe"));i++)tick(low,.05);assert.equal(low.toolLevels.wood,1);assert(low.orderAt("wood","axe"));assert.equal(low.coins,0);assert.equal(low.stock.wood,0);
low.coins=24;tick(low,3);assert.equal(low.toolLevels.wood,2);assert.equal(low.coins,0);
// No manual dispatch: hiring all three opens the exact first-frame pad,
// but paying for it starts phase III only when the rescue quota is met.
let train=fresh(2);train.crew=[hire("porter"),hire("stoker"),hire("cook")];train.crew.forEach(w=>w.wait=300);train.stock={wood:300,scrap:300,coal:300};train.coins=500;
const oldTrainTile={x:POINTS.train.x-30,y:POINTS.train.y+18};
at(train,oldTrainTile);tick(train,2);assert.equal(train.phase,2);assert.equal(train.purchasePadAt(),undefined);assert(train.pads.some(p=>p.site==="train"));assert(!train.orderAt("train","repair"));
train.served=23;train.queue=1;train.passengers=[{id:1,x:1292,y:719,state:"wait"}];assert(train.serve());assert.equal(train.phase,2);assert(train.trainUnlocked&&!train.battle);
let tp=train.pads.find(p=>p.key==="repair");assert.deepEqual([tp.x,tp.y,tp.radius],[POINTS.train.x,POINTS.train.y+1,19]);
assert.equal(train.pads.filter(p=>p.site==="train").length,1);
at(train,{x:tp.x+17,y:tp.y});
const initialCash=train.coins;tick(train,.15);assert(train.orderAt("train","repair").progress>0);assert(!train.battle);
const prepaid=train.orderAt("train","repair").progress;at(train,oldTrainTile);tick(train,1);assert.equal(train.orderAt("train","repair").progress,prepaid);
// A saved paid order at the former plus marker retains every resource, but
// does not invisibly consume more until the player stands at the new square.
let movedSave=JSON.parse(serialize(train));movedSave.state.heldPad="train:repair";movedSave.state.padLatched=true;movedSave.state.padCompleted=false;
Object.assign(movedSave.state,{heldPadX:oldTrainTile.x,heldPadY:oldTrainTile.y,heldPadRadius:19});
train=restore(JSON.stringify(movedSave));assert(train);tick(train,2);assert.equal(train.purchasePadAt(),undefined);assert.equal(train.orderAt("train","repair").progress,prepaid);
at(train,tp);tick(train,.15);assert(train.orderAt("train","repair").progress>prepaid);for(let i=0;i<400&&!train.battle;i++)tick(train,.05);assert.equal(train.battle.repair,1);assert.equal(train.battle.rest,35);train.battle.rest=1000;train.crew.find(w=>w.job==="stoker").wait=0;for(let i=0;i<2200&&train.battle.repair<5;i++)tick(train,.05);
assert.equal(train.battle.repair,5);assert.equal(train.coins,initialCash+12);assert(train.battle.boarding&&!train.battle.embarkable);assert(!train.actions("train").some(a=>a.key==="board"));
const boardingAt=train.battle.boardingAt;train.battle.wave=6;train.battle.rest=1000;at(train,{x:tp.x+90,y:tp.y});tick(train,.1);at(train,tp);tick(train,3);assert(!train.battle.embarkable&&train.battle.boarding);assert.equal(train.battle.boardingAt,boardingAt);
train.battle.wave=7;train.battle.engaged=false;train.purchase("depart");assert.equal(train.battle.departure,-1);tick(train,5.1);assert(train.battle.embarkable);assert.deepEqual(train.pads.filter(p=>p.site==="train").map(p=>[p.key,p.x,p.y]),[["depart",tp.x,tp.y]]);assert.equal(train.battle.departure,-1);train.purchase("depart");assert.equal(train.battle.departure,0);
// Recover the old overwritten first-repair latch without moving.
let oldTrain=fresh(3);oldTrain.stock={wood:300,scrap:300,coal:300};oldTrain.coins=500;tp=oldTrain.pads.find(p=>p.key==="repair");at(oldTrain,tp);
raw=JSON.parse(serialize(oldTrain));delete raw.state.padStateVersion;raw.state.heldPad="train:repair";raw.state.padLatched=raw.state.padCompleted=true;
oldTrain=restore(JSON.stringify(raw));tick(oldTrain,.75);assert.equal(oldTrain.battle.repair,0);tick(oldTrain,110);assert.equal(oldTrain.battle.repair,5);
console.log("PASS timed same-key levels, later funds, phase-3 first train assembly, five parts on same exact edge, leaving stops auto payment, save recovery, automatic boarding, manual-only departure");
