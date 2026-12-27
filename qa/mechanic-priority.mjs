import {ownWorkplace} from "./workplace-fixture.mjs";
import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle,partCost} from "../src/game/battle.ts";
import {hire} from "../src/game/crew.ts";
import {B} from "../src/game/balance.ts";
import {STRUCTURES,STRUCTURE_IDS,structurePoint} from "../src/game/structures.ts";
import {mechanicWorkPoint} from "../src/game/mechanic.ts";
import {FORT_SITES} from "../src/game/perimeter.ts";
import {siteCard} from "../src/game/clarity.ts";
import {serialize,restore} from "../src/game/save.ts";
const dt=.05,step=m=>m.tick(dt,0,0),until=(m,p,n=1000)=>{for(let i=0;i<n&&!p();i++)step(m);assert(p(),"timed out "+JSON.stringify({workers:m.crew,stock:m.stock,structures:m.battle.structures}));};
const fresh=(workers=1)=>{const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,coins:100,served:24,queue:0,passengers:[],stock:{wood:100,scrap:100,coal:100},bag:{wood:25,scrap:25,coal:25},stoveBuild:{wood:2,scrap:1},crew:Array.from({length:workers},()=>hire("mechanic"))});m.battle=new Battle();m.battle.repair=1;m.battle.rest=1000;m.battle.integrity=m.battle.maxHP;return m;};
for(const id of STRUCTURE_IDS){
 let m=fresh();ownWorkplace(m,id);until(m,()=>m.orderAt("train","repair")?.progress>=2);const rail=m.orderAt("train","repair"),paid=rail.progress,stock={...m.stock},bag={...m.bag};
 // Real structural attack damages this building AFTER actual train work began.
 const p=structurePoint(id);m.battle.monsters=[{id:777,x:p.x,y:p.y,hp:100,maxHp:100,speed:0,passed:true,structureTarget:id,structureHandled:false,approachChecked:true}];
 until(m,()=>m.battle.getStructure(id).hp<=STRUCTURES[id].maxHp-15,300);
 m.battle.monsters[0].hp=0;step(m);
 const afterAttack=m.orderAt("train","repair").progress,afterStock={...m.stock},remaining={...(m.orderAt(id,"rebuild")?.remaining??{wood:2,scrap:1})};
 until(m,()=>m.crew[0].mechanicTask?.key==="rebuild"&&m.crew[0].mechanicTask.site===id,30);
 assert.equal(m.orderAt("train","repair").progress,afterAttack);
 m=restore(serialize(m));
 const prior=m.battle.getStructure(id).hp,expected=Math.min(STRUCTURES[id].maxHp,prior+45);
 until(m,()=>m.battle.getStructure(id).hp>prior,1000);
 assert.equal(m.battle.getStructure(id).hp,expected);
 assert.equal(m.orderAt("train","repair").progress,afterAttack);
 assert.deepEqual(m.stock,{wood:afterStock.wood-remaining.wood,scrap:afterStock.scrap-remaining.scrap,coal:afterStock.coal});
 assert.deepEqual(m.bag,bag);assert.equal(m.coins,100);
 until(m,()=>m.orderAt("train","repair")?.progress>afterAttack,1200);
 console.log("PASS actual contact",id,"preempts physical rail work, save/repair kit exact, resumes shared paid ledger");
}
// Problematic alternating deliveries: train must not consume the only
// boards before metal arrives, including when the worker began on the train.
let m=fresh();until(m,()=>m.orderAt("train","repair")?.progress>=2);
m.stock={wood:0,scrap:0,coal:6};m.battle.structures.workshop=0;
const beforeRail=m.orderAt("train","repair").progress;
assert.match(siteCard(m,"workshop").effect,/не хватает на складе.*2 дос.*1 мет/);
m.stock.wood=2;for(let i=0;i<240;i++)step(m);
assert.equal(m.battle.getStructure("workshop").hp,0);assert.equal(m.stock.wood,2);assert.equal(m.orderAt("train","repair").progress,beforeRail);
m.stock.scrap=1;until(m,()=>m.battle.getStructure("workshop").hp===45,900);
assert.deepEqual(m.stock,{wood:0,scrap:0,coal:6});assert.equal(m.orderAt("train","repair").progress,beforeRail);
m.stock={wood:2,scrap:1,coal:6};until(m,()=>m.battle.getStructure("workshop").hp===58,900);
m.stock={wood:3,scrap:2,coal:6};until(m,()=>m.orderAt("train","repair")?.progress>beforeRail,900);
console.log("PASS alternating stock delivery reserve, destroyed workshop0→45→58, exact two paid kits and no rail double charge");
// Both repair tasks independent; one shared kit cannot be billed twice.
m=fresh(2);until(m,()=>m.crew.every(w=>w.mechanicTask?.key==="repair"&&w.mechanicTask.working));
m.stock={wood:2,scrap:1,coal:6};m.battle.structures.workshop=0;ownWorkplace(m,"store");m.battle.structures.store=0;
until(m,()=>m.battle.getStructure("workshop").hp>0||m.battle.getStructure("store").hp>0,1000);
assert.equal(m.battle.getStructure("workshop").hp+m.battle.getStructure("store").hp,45);assert.deepEqual(m.stock,{wood:0,scrap:0,coal:6});
assert(m.crew.filter(w=>w.mechanicTask?.key==="rebuild").length<=1);
console.log("PASS one real kit with two workers never duplicated");
// The work point may be unsafe even if stock is present. Do not spend
// that reserve on the train. Repair immediately when threat is gone.
m=fresh();m.stock={wood:2,scrap:1,coal:6};m.battle.structures.workshop=0;
const pt=mechanicWorkPoint({site:"workshop",key:"rebuild"});
m.battle.monsters=[{id:778,x:pt.x,y:pt.y,hp:100,maxHp:100,speed:0,passed:true,structureHandled:true,approachChecked:true}];
assert.match(siteCard(m,"workshop").effect,/ждёт, пока враги отойдут/);
for(let i=0;i<100;i++)step(m);assert.equal(m.battle.getStructure("workshop").hp,0);assert.deepEqual(m.stock,{wood:2,scrap:1,coal:6});
m.battle.monsters[0].hp=0;until(m,()=>m.battle.getStructure("workshop").hp===45,1000);
assert.deepEqual(m.stock,{wood:0,scrap:0,coal:6});
console.log("PASS unsafe point preserves kit, explicit wait explanation, resumes after danger");
