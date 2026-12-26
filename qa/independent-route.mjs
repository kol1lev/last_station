import assert from "node:assert/strict";
// Independently designed route; no state injection, walks physically at 60 Hz.
import { AlphaShift } from "../src/game/alpha.ts";
import { partCost, blueprints } from "../src/game/battle.ts";
import { WORLD } from "../src/game/layout.ts";
import { POINTS } from "../src/game/layout.ts";
import { isUpgrade } from "../src/game/upgrades.ts";
import { sites } from "../src/game/core.ts";
import { serialize, restore } from "../src/game/save.ts";
const dt = 1 / 60,
  m = new AlphaShift();
function wait(s, which = m) {
  for (let i = 0; i < Math.ceil(s / dt) && !which.done && !which.lost; i++)
    which.tick(dt, 0, 0);
}
function go(id) {
  const raw = typeof id==="string"?sites.find((s)=>s.id===id):id;
  const p = {x:Math.max(WORLD.left,Math.min(WORLD.right,raw.x)),y:Math.max(WORLD.top,Math.min(WORLD.bottom,raw.y))};
  for (
    let i = 0;
    i < 2000 && !m.done && !m.lost && Math.hypot(p.x - m.x, p.y - m.y) > 4;
    i++
  )
    m.tick(dt, p.x - m.x, p.y - m.y);
}
function act(id, key) {
  go(id);
  const p=isUpgrade(key)&&m.pads.find(p=>p.key===key);if(p){go(p);wait(.95);}
  m.purchase(key);
  for (
    let i = 0;
    i < 300 && m.construction.some((c) => c.key === key) && !m.done && !m.lost;
    i++
  )
    m.tick(dt, 0, 0);
}
function until(f, secs = 150) {
  for (let i = 0; i < secs * 60 && !f() && !m.lost; i++) m.tick(dt, 0, 0);
}
function snap(tag) {
  let b = m.battle;
  console.log(
    tag,
    JSON.stringify({
      t: Math.round(m.age * 100) / 100,
      phase: m.phase,
      heat: Math.round(m.heat),
      served: m.served,
      coins: m.coins,
      stock: m.stock,
      crew: m.crew.length,
      repair: b?.repair,
      wave: b?.wave,
      boarding: b?.boarding,
      shield: Math.round(b?.integrity || 0),
      archers: b?.archers.length,
      archerTower: b?.archerTower,
      cart: b?.cart,
      done: m.done,
      lost: m.lost,
    }),
  );
}
function refuel(target=78){
 for(let i=0;i<6&&!m.lost&&m.heat<target;i++){go("coal");wait(1.7);go("stove");wait(.6);}
}
function fundTrain(){
 const b=m.battle;if(!b||b.repair>=5)return;
 let due=m.orderAt("train","repair")?.remaining??partCost(b.repair);
 const spare=(k)=>m.stock[k]-(k==="coal"?Math.min(6,m.stock.coal):0);
 // Collect missing materials physically, even when a single large part exceeds
 // a finite bag. Each visit can fund a genuine partial order.
 for(const k of ["coal","wood","scrap"]){
   const needed=Math.max(0,(due[k]??0)-spare(k));
   if(needed>m.bag[k]&&m.bag[k]<m.capacityFor(k)){
     go(k);const target=Math.min(needed,m.capacityFor(k));
     for(let n=0;n<25&&m.bag[k]<target&&!m.lost;n++)wait(.2);
     break;
   }
 }
 if(m.heat<40)refuel(85);
 if(m.lost||b.repair>=5)return;
 due=m.orderAt("train","repair")?.remaining??partCost(b.repair);
 if(!["wood","scrap","coal"].some(k=>(due[k]??0)>0&&m.bag[k]+spare(k)>0)){wait(.7);return;}
 const p=m.pads.find(p=>p.site==="train"&&p.key==="repair");if(!p)return;
 go(p);wait(.95);
 const before=b.repair;let stagnant=0,last=-1;
 for(let i=0;i<80&&!m.lost&&b.repair===before;i++){
   const progress=m.orderAt("train","repair")?.progress??-1;
   if(progress===last)stagnant++;else stagnant=0;last=progress;
   if(stagnant>=8)break;
   wait(.12);
 }
}
function admitUntil(predicate,max=180){
 const end=m.age+max;go("hall");
 while(!predicate()&&m.age<end&&!m.lost){if(m.heat<40){refuel();go("hall");}wait(.5);}
}
go("wood");
until(() => m.bag.wood >= 3, 10);
go("scrap");
until(() => m.bag.scrap >= 1, 10);
go("stove");
until(() => m.fixed, 10);
go("coal");
until(() => m.bag.coal >= 3, 10);
go("stove");
until(() => m.bag.coal === 0, 10);
refuel(82);admitUntil(()=>m.phase===2);
snap("phase2");
act("stove", "stoker");
act("store", "porter");
admitUntil(()=>m.coins>=14);
act("canteen", "cook");
admitUntil(()=>m.coins>=18);

admitUntil(()=>m.served>=14);
act("train", "dispatch");
snap("phase3");
const undefended = restore(serialize(m));
wait(240, undefended);
console.log(
  "undefended branch",
  undefended.battle.wave,
  undefended.battle.integrity,
  undefended.lost,
  undefended.outcome,
  Math.round(undefended.age),
);
act("archerTower","archerTower");
act("archerTower","archer");
act("fort-4","wall");
act("workshop","sword");
let last = -1;
let saveChecked = false;
while (!m.done && !m.lost && m.age < 1500) {
  let b = m.battle;
  if (b.wave !== last) {
    snap("wave" + b.wave);
    last = b.wave;
  }
  if (!saveChecked && b.monsters.length) {
    let copy = restore(serialize(m));
    let old = b.monsters;
    assert.deepEqual(copy.battle.monsters,old,"load mismatch");
    for (let i = 0; i < 60; i++) {
      copy.tick(dt, 0, 0);
      m.tick(dt, 0, 0);
    }
    assert.deepEqual(copy.battle.monsters,m.battle.monsters,"motion mismatch");
    console.log("save active wave PASS");
    saveChecked = true;
  }
  if (b.departure >= 0) {wait(1);continue;}
  if(process.env.STATION_COOK_CART==="1"&&m.cookCart&&m.heat<63){refuel(92);continue;}
  if(m.heat<43&&(!b.monsters.length||m.heat<26)){refuel(78);continue;}
  if (b.canBoard) {
    act("train", "board");
    snap("boarding");
    continue;
  }
  if (b.embarkable) {
    act("train", "depart");
    snap("departure");
    continue;
  }
  if(!b.monsters.length&&!m.crew.some(w=>w.job==="mechanic")&&m.coins>=18){act("workshop","mechanic");continue;}
  if(b.integrity<45&&!m.crew.some(w=>w.job==="mechanic")&&m.coins>=18){act("workshop","mechanic");continue;}
  // A faster cook consumes fuel much more quickly. Buy the two inexpensive
  // capacity improvements and a pick before adopting the three-meal cart;
  // this is a normal paid progression route, not an injected economy state.
  if(process.env.STATION_COOK_CART==="1"&&b.archers.length>=2&&!b.monsters.length){
    if(m.pack<2&&m.coins>=m.costFor("pack").coins){act("store","pack");continue;}
    if(m.toolLevels.coal<2&&m.coins>=m.costFor("pick").coins){act("coal","pick");continue;}
    if(!m.bottomless&&m.pack===2&&m.coins>=50){act("store","bottomless");continue;}
    if(process.env.STATION_STOKER_BOOST==="1"&&!m.stokerBoost&&m.coins>=m.costFor("stokerBoost").coins){act("stove","stokerBoost");snap("stokerBoost");continue;}
    if(!m.cookCart&&m.coins>=m.costFor("cookCart").coins){act("canteen","cookCart");snap("cookCart");continue;}
  }
  if(b.archers.length>=2&&!b.monsters.length&&m.crew.filter(w=>w.job==="mechanic").length===1&&m.coins>=30){act("workshop","mechanic2");snap("secondMechanic");continue;}
  if (m.sword<3 && !b.monsters.length && m.coins >= m.costFor("sword").coins) {act("workshop","sword");continue;}
  if(b.archers.length<3&&!b.monsters.length&&m.canAfford(blueprints.archer)){
    act("archerTower","archer");continue;
  }
  if (!b.cart && !b.monsters.length && m.canAfford(blueprints.cart)) {
    act("yardCart", "cart");
    continue;
  }
  if (!b.gates && !b.monsters.length && m.canAfford(blueprints.gate)) {
    act("fort-3", "gate");
    continue;
  }
  if (b.repair < 5 && !b.monsters.length) {
    fundTrain();continue;
  }
  if (b.monsters.length) {
    const nearest=b.monsters.slice().sort((a,c)=>Math.hypot(a.x-POINTS.hall.x,a.y-(POINTS.hall.y+30))-Math.hypot(c.x-POINTS.hall.x,c.y-(POINTS.hall.y+30)))[0];
    if(Math.hypot(nearest.x-POINTS.hall.x,nearest.y-(POINTS.hall.y+30))<155)go({x:nearest.x,y:nearest.y});else go("hall");
    wait(.7);
  } else if (
    b.repair < 5 &&
    m.bag.wood < m.capacity &&
    m.bag.scrap < m.capacity
  ) {
    go("siding");
    wait(2);
  } else if (b.repair < 5 && (m.bag.wood || m.bag.scrap)) {
    act("store", "deposit");
  }
  wait(1.6);
}
snap("result");
if (!m.done || m.lost || m.battle.repair !== 5 || !m.battle.boarding)
  throw Error("did not win");
if (m.age < 180 || m.age > 1500)
  throw Error("Expected playable complete campaign; got " + m.age);

if(process.env.STATION_COOK_CART==="1")assert(m.cookCart&&m.crew.find(w=>w.job==="cook")?.cartReady,"cook cart route never acquired the upgrade");

if(process.env.STATION_STOKER_BOOST==="1")assert(m.stokerBoost,"route never purchased stoker boost");

assert.equal(m.crew.filter(w=>w.job==="mechanic").length,2,"second mechanic not acquired");
