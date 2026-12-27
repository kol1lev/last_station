import {ownWorkplace} from "./workplace-fixture.mjs";
import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {hire} from "../src/game/crew.ts";
import {STRUCTURE_IDS} from "../src/game/structures.ts";
import {FORT_SITES} from "../src/game/perimeter.ts";
import {mechanicWorkPoint} from "../src/game/mechanic.ts";
import {serialize,restore} from "../src/game/save.ts";
const dt=.05,step=m=>m.tick(dt,0,0),until=(m,p,n=1200)=>{for(let i=0;i<n&&!p();i++)step(m);assert(p(),JSON.stringify({crew:m.crew,stock:m.stock,bag:m.bag,orders:m.construction,pad:m.purchasePadAt()}));};
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
const fresh=(n=1)=>{const m=Object.assign(new AlphaShift(),{phase:3,fixed:true,fuelled:true,heat:100,coins:100,served:24,passengers:[],queue:0,stock:{wood:2,scrap:1,coal:0},bag:{wood:4,scrap:4,coal:0},crew:Array.from({length:n},()=>hire("mechanic")),stoveBuild:{wood:2,scrap:1}});m.battle=new Battle();m.battle.repair=1;m.battle.rest=1000;m.battle.integrity=m.battle.maxHP;return m;};
for(const [site,key,n] of [...STRUCTURE_IDS.flatMap(id=>[1,2].map(n=>[id,"rebuild",n])),...FORT_SITES.map(s=>[s.id,"patch",2])]){
 let m=fresh(n);ownWorkplace(m,site);
 const hp=()=>key==="rebuild"?m.battle.getStructure(site).hp:m.battle.getFort(site).hp;
 if(key==="rebuild")m.battle.structures[site]=0;else{m.battle.build(FORT_SITES.find(s=>s.id===site).kind,site);m.battle.integrity=m.battle.maxHP;m.battle.getFort(site).hp=0;}
 // The real mechanic physically arrives and makes one material contribution
 // before the player walks to that exact same site and joins the ledger.
 until(m,()=>m.orderAt(site,key)?.progress===1);
 let o=m.orderAt(site,key);assert.equal(o.playerApproved,false);
 const p=m.pads.find(p=>p.site===site&&p.key===key);assert(p);
 const before={wood:m.stock.wood+m.bag.wood,scrap:m.stock.scrap+m.bag.scrap};
 at(m,p);m.purchase(key);step(m);
 assert(m.orderAt(site,key)?.playerApproved===true||hp()>0);
 m=restore(serialize(m));assert(m);
 // Restored, occupied exact pad must still be able to complete the kit.
 until(m,()=>hp()>0,80);
 assert.equal(hp(),key==="rebuild"?Math.min(m.battle.getStructure(site).maxHp,45):60);
 assert.deepEqual({wood:m.stock.wood+m.bag.wood,scrap:m.stock.scrap+m.bag.scrap},{wood:before.wood-1,scrap:before.scrap-1});
 assert.equal(m.coins,100);
}
console.log("PASS every damageable building ×1/2 mechanics and 12 fort repairs, actual mechanic payment then manual shared exact pad/reload/remaining cost");
let m=fresh(0);m.stock={wood:0,scrap:0,coal:0};let p=m.pads.find(p=>p.key==="mechanic");at(m,p);until(m,()=>m.crew.length===1,100);
m.battle.structures.workshop=0;p=m.pads.find(p=>p.site==="workshop"&&p.key==="rebuild");assert(p&&m.purchasePadAt().key==="rebuild");
// New material-only damage on the same occupied tile immediately begins
// manual transfer, without requiring a separate click or stepping away.
const b={...m.bag};until(m,()=>m.battle.getStructure("workshop").hp>0,80);assert.equal(m.battle.getStructure("workshop").hp,45);assert.deepEqual(m.bag,{wood:b.wood-2,scrap:b.scrap-1,coal:b.coal});
console.log("PASS actual hire then damage on same workshop tile, automatic zero-hold material repair without re-entry");
m=fresh(1);m.stock={wood:0,scrap:0,coal:0};m.coins=5;p=m.pads.find(p=>p.key==="mechanic2");at(m,p);
until(m,()=>m.orderAt("workshop","mechanic2")?.progress===5,120);
m.battle.structures.workshop=0;assert.equal(m.purchasePadAt().key,"rebuild");
until(m,()=>m.battle.getStructure("workshop").hp>0,80);
assert.equal(m.orderAt("workshop","mechanic2").progress,5);assert.equal(m.coins,0);assert.equal(m.crew.length,1);
until(m,()=>m.battle.getStructure("workshop").hp===58,80);
m.coins=25;for(let i=0;i<40;i++)step(m);assert.equal(m.coins,25);assert.equal(m.orderAt("workshop","mechanic2").progress,5);
m.purchase("mechanic2");until(m,()=>m.crew.length===2,160);assert.equal(m.coins,0);
console.log("PASS pending partial second hire remains, actual repair priority square available and paid; no lost coins, deliberate renewed hire only");
m=fresh(1);ownWorkplace(m,"canteen");m.battle.structures.canteen=0;let w=m.crew[0];at(w,mechanicWorkPoint({site:"canteen",key:"rebuild"}));until(m,()=>!!m.orderAt("canteen","rebuild"));
p=m.pads.find(p=>p.site==="canteen"&&p.key==="rebuild");at(m,p);
// Reproduce the historical latched-fast-path edge with a worker-created
// ledger which has not yet been approved by the keeper.
Object.assign(m,{heldPad:"canteen:rebuild",heldPadX:p.x,heldPadY:p.y,heldPadRadius:p.radius,padLatched:true,padCompleted:false});
assert.equal(m.orderAt("canteen","rebuild").playerApproved,false);step(m);assert.equal(m.orderAt("canteen","rebuild").playerApproved,true);
until(m,()=>m.battle.getStructure("canteen").hp>0,80);
assert(!m.actions("defense").length);
console.log("PASS exact same-latch worker ledger newly approved without stepping off, retired global platform repair remains mechanic-only");

// Coarse map navigation on destroyed buildings now targets the actually
// drawn repair square. The active hall/stove service route is separate.
import {manualDestination} from "../src/game/guidance.ts";
for(const id of STRUCTURE_IDS){
 const x=fresh(1);ownWorkplace(x,id);x.battle.structures[id]=0;const p=x.pads.find(q=>q.site===id&&q.key==="rebuild");
 const dest=manualDestination(x,id);
 assert.deepEqual(dest,id==="hall"?{x:1260,y:726}:id==="stove"?{x:1359,y:819}:{x:p.x,y:p.y});
}
console.log("PASS damaged building click points to actual repair tile; hall and stove service route independent");
