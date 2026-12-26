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
      towers: b?.towers,
      guards: b?.guards,
      cart: b?.cart,
      done: m.done,
      lost: m.lost,
    }),
  );
}
function refuel(target=78){
 for(let i=0;i<6&&!m.lost&&m.heat<target;i++){go("coal");wait(1.7);go("stove");wait(.6);}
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
act("fort-2", "tower");
act("fort-2", "guard");
act("fort-2", "wall");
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
  if(process.env.STATION_COOK_CART==="1"&&b.towers>=2&&!b.monsters.length){
    if(m.pack<2&&m.coins>=m.costFor("pack").coins){act("store","pack");continue;}
    if(m.toolLevels.coal===0&&m.coins>=m.costFor("pick").coins){act("coal","pick");continue;}
    if(process.env.STATION_STOKER_BOOST==="1"&&!m.stokerBoost&&m.coins>=m.costFor("stokerBoost").coins){act("stove","stokerBoost");snap("stokerBoost");continue;}
    if(!m.cookCart&&m.coins>=m.costFor("cookCart").coins){act("canteen","cookCart");snap("cookCart");continue;}
  }
  if (m.sword<3 && !b.monsters.length && m.coins >= m.costFor("sword").coins) {act("workshop","sword");continue;}
  if (b.towers < 5 && !b.monsters.length && m.canAfford(blueprints.tower)) {
    act(["fort-17","fort-7","fort-13","fort-3"].find(id=>!b.getFort(id).tower), "tower");
    continue;
  }
  if (!b.cart && !b.monsters.length && m.canAfford(blueprints.cart)) {
    act("yardCart", "cart");
    continue;
  }
  if (!b.gates && !b.monsters.length && m.canAfford(blueprints.gate)) {
    act("fort-3", "gate");
    continue;
  }
  if (b.repair < 5 && !b.monsters.length && m.canAfford(partCost(b.repair))) {
    act("train", "repair");
    continue;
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
if (!m.done || m.lost || m.battle.repair !== 5 || m.battle.wave !== 7)
  throw Error("did not win");
if (m.age < 600 || m.age > 1500)
  throw Error("Expected 10–15 minutes; got " + m.age);

if(process.env.STATION_COOK_CART==="1")assert(m.cookCart&&m.crew.find(w=>w.job==="cook")?.cartReady,"cook cart route never acquired the upgrade");

if(process.env.STATION_STOKER_BOOST==="1")assert(m.stokerBoost,"route never purchased stoker boost");
