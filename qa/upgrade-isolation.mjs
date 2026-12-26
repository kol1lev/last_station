import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { Battle } from "../src/game/battle.ts";
import { WORLD,POINTS,SPAWN,EXPANSION,v3Points } from "../src/game/layout.ts";
import { FORT_SITES,PREVIOUS_FORT_SITES,oldFortCenter } from "../src/game/perimeter.ts";
import { restore,serialize } from "../src/game/save.ts";
const keys=["wood","coal","scrap"];
function fresh(){
 const m=new AlphaShift();m.phase=2;m.served=5;m.coins=500;m.fixed=m.fuelled=true;m.heat=100;return m;
}
function at(m,p){m.x=p.x;m.y=p.y;}
function tick(m,t){for(let i=0;i<t*20;i++)m.tick(.05,0,0);}
for(let pack=0;pack<=2;pack++)for(const [x,y] of [[0,0],[-30,18],[31,0],[-40,0],[0,40],[0,-40],[15,32],[-27,-27]]){
 const m=fresh();m.pack=pack;at(m,{x:POINTS.hall.x+x,y:POINTS.hall.y+y});
 const balance=m.coins,served=m.served;tick(m,8);
 assert.equal(m.coins-balance,(m.served-served)*6);assert.equal(m.pack,pack);assert.equal(m.bottomless,false);
 assert(!m.construction.some(c=>c.key==="pack"||c.key==="bottomless"));
}
for(const key of ["axe","pick","sword","pack","bottomless"]){
 const m=fresh();m.stock={wood:20,scrap:20,coal:20};if(key==="bottomless")m.pack=2;
 const p=m.pads.find(p=>p.key===key),s=POINTS[p.site],cost=m.costFor(key),coin=cost.coins>0;
 // Sum only materials included in this exact stage's price.
 const paid=v=>Object.keys(cost).filter(k=>cost[k]>0).reduce((sum,k)=>sum+(k==="coins"?v.coins:v.stock[k]+v.bag[k]),0);
 assert(Math.hypot(p.x-s.x,p.y-s.y)>=45+p.radius);
 at(m,s);m.purchase(key);tick(m,.1);assert(!m.orderAt(p.site,key));
 at(m,p);const coins=m.coins,beforeHold=paid(m);m.purchase(key);
 if(coin){tick(m,.5);assert.equal(m.coins,coins);assert.equal(paid(m),beforeHold);assert(!m.orderAt(p.site,key));tick(m,.6);}
 else {tick(m,.15);assert.equal(m.coins,coins);assert(paid(m)<beforeHold);assert.equal(m.purchaseHoldProgress,0);}
 const pending=m.orderAt(p.site,key);assert(pending&&pending.progress>0);const already=pending.progress;
 at(m,s);tick(m,2);assert.equal(m.orderAt(p.site,key).progress,already);
 const saved=restore(serialize(m));assert(saved);tick(saved,2);assert.equal(saved.orderAt(p.site,key).progress,already);
 at(saved,p);const before=paid(saved),beforeCoins=saved.coins;if(coin){tick(saved,.5);assert.equal(paid(saved),before);}else{tick(saved,.15);assert(paid(saved)<before);}
 for(let i=0;i<200&&saved.orderAt(p.site,key);i++)tick(saved,.05);
 assert(!saved.orderAt(p.site,key));assert.equal(before-paid(saved),Object.values(cost).reduce((a,b)=>a+b,0)-already);if(!coin)assert.equal(saved.coins,beforeCoins);
}
for(const quantity of [3,1000000001]){
 const m=fresh();m.bottomless=true;m.bag={wood:quantity,coal:quantity,scrap:quantity};
 at(m,POINTS.store);const initial={...m.stock};tick(m,.65);
 for(const k of keys){assert.equal(m.bag[k],0);assert.equal(m.stock[k],initial[k]+quantity);}
 assert(m.transfers.length<=24 && m.transfers.every(t=>(t.particles??1)<=5));
 assert.deepEqual(restore(serialize(m)).stock,m.stock);
}
const m=fresh();m.phase=3;m.battle=new Battle();m.battle.forts["fort-2"]={wall:false,gate:false,tower:true,guard:false,hp:40,maxHp:65};
const old=JSON.parse(serialize(m));old.state.layoutVersion=3;delete old.state.battle.fortLayoutVersion;
const prev=oldFortCenter("fort-2");old.state.x=prev.x;old.state.y=prev.y;
old.state.battle.monsters=[{id:999,x:prev.x,y:prev.y-10,hp:15,maxHp:15,speed:40,fort:"fort-2",passed:false}];
old.state.drops=[{id:114,resource:"coal",x:0,y:0,count:700}];
const moved=restore(JSON.stringify(old)),fort=PREVIOUS_FORT_SITES[2];
assert.deepEqual([moved.x,moved.y],[fort.x,fort.y]);assert.equal(moved.battle.towers,0);assert.equal(moved.coins,m.coins+12);assert.equal(moved.stock.wood,m.stock.wood+2);assert.equal(moved.stock.scrap,m.stock.scrap+3);
assert.deepEqual([moved.battle.monsters[0].x,moved.battle.monsters[0].y],[fort.x,fort.y-10]);
const n=moved.nodes.find(n=>n.id===114);assert.deepEqual([moved.drops[0].id,moved.drops[0].count,moved.drops[0].x,moved.drops[0].y],[114,700,n.x+12,n.y+9]);
assert(WORLD.width===2520&&WORLD.height===1640&&m.nodes.length>250);
assert.equal(new Set(m.nodes.map(n=>n.id)).size,m.nodes.length);
console.log("PASS isolated upgrades at every service point, pause/reload, rapid exact unload, expanded live battle migration and stable nodes");
