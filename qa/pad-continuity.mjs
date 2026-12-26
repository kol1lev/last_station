import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {POINTS} from "../src/game/layout.ts";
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
m=Object.assign(new TemporarilyUnavailable(),{phase:2,fixed:true,fuelled:true,heat:100,coins:100,served:5,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1}});
p=m.pads.find(q=>q.key==="pack");at(m,p);tick(m,1.2);assert(!m.orderAt("store","pack")&&!m.pack&&m.coins===100);
m.disabled=false;tick(m,1.8);assert.equal(m.pack,1);assert.equal(m.coins,96);
tick(m,2);assert.equal(m.pack,1);m.resetUpgradeHold();tick(m,2);assert.equal(m.pack,1);
m=restore(serialize(m));tick(m,2);assert.equal(m.pack,1);assert.equal(m.coins,96);
m.purchase("pack");tick(m,2);assert.equal(m.pack,2);assert.equal(m.coins,92);
m=fresh(2);m.crew=[hire("stoker")];p={x:POINTS.stove.x-96,y:POINTS.stove.y+8};at(m,p);tick(m,1.1);assert(!m.stokerBoost&&m.coins===100);m.phase=3;m.battle=new Battle();m.battle.rest=1000;tick(m,.5);assert.equal(m.coins,100);tick(m,2.5);assert(m.stokerBoost&&m.coins===70);
console.log("PASS exact normal tile beyond service radius, incoming coins complete held purchase, legacy stranded latch recovery, temporary actions, no repeat on hold/pause/save, newly unlocked pad");

// A first-ever or one-time upgrade cannot legitimately be completed while its
// purchase option is still present. Recover stale legacy latches safely.
let bad=fresh(2),px=bad.pads.find(p=>p.key==="pack");at(bad,px);
let raw=JSON.parse(serialize(bad));raw.state.heldPad="store:pack";raw.state.padLatched=true;delete raw.state.padCompleted;
bad=restore(JSON.stringify(raw));tick(bad,2);assert.equal(bad.pack,1);assert.equal(bad.coins,96);
console.log("PASS legacy first-ever upgrade stranded latch recovery");

// Tower build and repeated archer hire share one physical tile: no implicit
// new order after completion, after pause or after reload.
let chain=fresh(3);chain.stock={wood:30,scrap:30,coal:0};let ft=chain.pads.find(p=>p.key==="archerTower");at(chain,ft);tick(chain,4);
assert(chain.battle.archerTower&&!chain.battle.archers.length);const cash=chain.coins;
tick(chain,3);assert.equal(chain.coins,cash);chain=restore(serialize(chain));tick(chain,3);assert.equal(chain.coins,cash);assert.equal(chain.battle.archers.length,0);
chain.purchase("archer");tick(chain,3);assert.equal(chain.battle.archers.length,1);assert.equal(chain.coins,cash-12);
tick(chain,3);assert.equal(chain.battle.archers.length,1);
console.log("PASS no different-action auto-chain on one archery tile across reload; deliberate click remains allowed");
