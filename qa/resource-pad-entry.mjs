import {ownWorkplace} from "./workplace-fixture.mjs";
import assert from 'node:assert/strict';import {AlphaShift} from '../src/game/alpha.ts';import {Battle} from '../src/game/battle.ts';import {POINTS} from '../src/game/layout.ts';import {hire} from '../src/game/crew.ts';import {restore,serialize} from '../src/game/save.ts';import {B} from '../src/game/balance.ts';
const fresh=phase=>{const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,served:24,coins:100,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},stock:{wood:300,scrap:300,coal:300},crew:[hire('cook'),hire('stoker'),...(phase===2?[hire('porter')]:[])]});m.crew.forEach(w=>w.wait=300);if(phase===3){m.battle=new Battle();m.battle.rest=1000;}return m;};
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y}),tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)m.tick(.05,0,0)};
for(const [key,phase] of [['pack',1],['axe',2],['pick',2],['repair',2],['repair',3],['patch',3],['rebuild',3]]){
 let m=fresh(phase);if(key==='patch'){m.battle.build('wall','fort-4');m.battle.getFort('fort-4').hp-=40;}if(key==='rebuild'){ownWorkplace(m,'store');m.battle.structures.store=0;}
 const pad=m.pads.find(p=>p.key===key);assert(pad,`${key} physical tile`);at(m,{x:pad.x+60,y:pad.y});m.purchase(key);tick(m,.5);assert(!m.orderAt(pad.site,key)?.progress);const coins=m.coins;
 at(m,pad);tick(m,.05);assert(m.orderAt(pad.site,key),`${key} starts on first frame`);assert.equal(m.purchaseHoldProgress,0);tick(m,.1);assert(m.orderAt(pad.site,key).progress>0);assert.equal(m.coins,coins);
 const paid=m.orderAt(pad.site,key).progress;at(m,{x:pad.x+60,y:pad.y});tick(m,.15);assert.equal(m.orderAt(pad.site,key).progress,paid);
 m=restore(serialize(m));assert.equal(m.orderAt(pad.site,key).progress,paid);at(m,pad);tick(m,.15);assert(m.orderAt(pad.site,key).progress>paid||!m.orderAt(pad.site,key));
}
// A rapid departure/re-entry never transfers faster than the normal cadence.
let m=fresh(2),pad=m.pads.find(p=>p.key==='repair');at(m,pad);tick(m,.15);let paid=m.orderAt(pad.site,pad.key).progress;
for(let i=0;i<40;i++){at(m,{x:pad.x+60,y:pad.y});tick(m,.05);at(m,pad);tick(m,.05);}assert.equal(m.orderAt(pad.site,pad.key).progress,paid);
// Coin upgrades and mixed construction still wait for their original dwell.
for(const key of ['sword','archerTower','bottomless','mechanic']){
 const phase=key==='sword'||key==='bottomless'?2:3,m=fresh(phase);if(key==='bottomless')m.pack=2;const p=m.pads.find(p=>p.key===key);assert(p);at(m,p);const funds=m.coins;const short=key==='mechanic'?.3:.75;tick(m,short);assert(!m.orderAt(p.site,key));assert.equal(m.coins,funds);assert(m.purchaseHoldProgress>0&&m.purchaseHoldProgress<1);tick(m,.45);assert(m.orderAt(p.site,key)||m.coins<funds);
}
// New pad geometry: actual diamond corners stay outside admission and the old
// footprint. Entry along the ordinary passenger path is never a purchase.
m=fresh(3);pad=m.pads.find(p=>p.key==='pack');assert.deepEqual([pad.x,pad.y],[1184,722]);for(let a=0;a<64;a++){at(m,{x:POINTS.hall.x+44*Math.cos(a*Math.PI/32),y:POINTS.hall.y+44*Math.sin(a*Math.PI/32)});tick(m,.05);assert.notEqual(m.purchasePadAt()?.key,'pack');}for(const p of [{x:1192,y:756},{x:1260,y:765},{x:1170,y:799},{x:1233,y:813}]){at(m,p);tick(m,.2);assert.notEqual(m.purchasePadAt()?.key,'pack');}assert(!m.pack&&!m.orderAt('hall','pack'));
console.log('PASS immediate resource-only pack/axe/pick/train/patch/rebuild, exact own square, unchanged cadence without re-entry exploit, coin and mixed paid dwell, relocated backpack separated');

// Repair a destroyed workshop/warehouse in place, then retain the newly
// revealed coin hire's own fresh dwell. No step away, no extra repair kit.
for(const [site,job,key] of [["store","porter","porter2"],["workshop","mechanic","mechanic2"]]){
 let m=fresh(3);ownWorkplace(m,site);m.battle.structures[site]=0;const p=m.pads.find(p=>p.site===site&&p.key==="rebuild");assert(p);at(m,p);const price=m.costFor(key).coins,cash=m.coins,wood=m.stock.wood,scrap=m.stock.scrap;
 for(let i=0;i<100&&m.battle.structureRepairable(site);i++)tick(m,.05);assert(!m.battle.structureRepairable(site));assert.equal(m.coins,cash);assert.equal(m.stock.wood,wood-4);assert.equal(m.stock.scrap,scrap-2);
 const next=m.pads.find(q=>q.site===site&&q.x===p.x&&q.y===p.y);assert.equal(next.key,key);assert.deepEqual([next.x,next.y],[p.x,p.y]);
 m=restore(serialize(m));tick(m,.3);assert.equal(m.coins,cash);assert(!m.orderAt(site,key));m.purchase(key);for(let i=0;i<160&&m.crew.filter(w=>w.job===job).length<2;i++)tick(m,.05);assert.equal(m.crew.filter(w=>w.job===job).length,2);assert.equal(m.coins,cash-price);
}
let fort=fresh(3);fort.battle.build("wall","fort-4");fort.battle.getFort("fort-4").hp=0;const wall=fort.pads.find(p=>p.site==="fort-4"&&p.key==="patch"),max=fort.battle.getFort("fort-4").maxHp,initialWood=fort.stock.wood;at(fort,wall);for(let i=0;i<150&&fort.battle.localRepairable("fort-4");i++)tick(fort,.05);assert.equal(fort.battle.getFort("fort-4").hp,max);const spent=initialWood-fort.stock.wood;tick(fort,3);assert.equal(fort.stock.wood,initialWood-spent);assert(!fort.orderAt("fort-4","patch"));
console.log("PASS repeated same-square kits until genuinely restored, newly revealed paid hire without stepping off, fresh coin dwell after save and no extra kit at full HP");

// A historically fully paid coin upgrade is not a material-only recipe.
let prepaid=fresh(2);prepaid.pack=2;const save=JSON.parse(serialize(prepaid));save.state.construction=[{site:"hall",key:"bottomless",label:"Рюкзак",total:150,progress:150,remaining:{wood:0,scrap:0,coins:0},playerApproved:true}];
prepaid=restore(JSON.stringify(save));assert(!prepaid.bottomless&&prepaid.coins===200);const oldOrder=prepaid.orderAt("hall","bottomless");assert.equal(oldOrder.total,50);assert.equal(oldOrder.progress,50);const oldPad=prepaid.pads.find(p=>p.key==="bottomless");at(prepaid,oldPad);tick(prepaid,.6);assert(!prepaid.bottomless&&prepaid.coins===200);prepaid=restore(serialize(prepaid));tick(prepaid,.6);assert(!prepaid.bottomless);tick(prepaid,.5);assert(prepaid.bottomless&&prepaid.coins===200);
console.log("PASS fully prepaid legacy coin pad still requires fresh dwell with exact one-time refund and no second charge");
