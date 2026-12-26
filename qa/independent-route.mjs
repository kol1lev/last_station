// Independently designed route; no state injection, walks physically at 60 Hz.
import { AlphaShift } from "../src/game/alpha.ts";
import { partCost, blueprints } from "../src/game/battle.ts";
import { sites } from "../src/game/core.ts";
import { serialize, restore } from "../src/game/save.ts";
const dt = 1 / 60,
  m = new AlphaShift();
function wait(s, which = m) {
  for (let i = 0; i < Math.ceil(s / dt) && !which.done && !which.lost; i++)
    which.tick(dt, 0, 0);
}
function go(id) {
  const p = sites.find((s) => s.id === id);
  for (
    let i = 0;
    i < 2000 && !m.done && !m.lost && Math.hypot(p.x - m.x, p.y - m.y) > 4;
    i++
  )
    m.tick(dt, p.x - m.x, p.y - m.y);
}
function act(id, key) {
  go(id);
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
go("hall");
until(() => m.phase === 2);
snap("phase2");
act("stove", "stoker");
act("store", "porter");
go("hall");
until(() => m.coins >= 14);
act("canteen", "cook");
go("hall");
until(() => m.coins >= 18);
act("workshop", "mechanic");
go("hall");
until(() => m.served >= 14);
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
act("defense", "tower");
act("defense", "guard");
act("defense", "wall");
let last = -1;
let saveChecked = false;
while (!m.done && !m.lost && m.age < 1200) {
  let b = m.battle;
  if (b.wave !== last) {
    snap("wave" + b.wave);
    last = b.wave;
  }
  if (!saveChecked && b.monsters.length) {
    let copy = restore(serialize(m));
    let old = JSON.stringify(b.monsters);
    if (JSON.stringify(copy.battle.monsters) !== old)
      throw Error("load mismatch");
    for (let i = 0; i < 60; i++) {
      copy.tick(dt, 0, 0);
      m.tick(dt, 0, 0);
    }
    if (
      JSON.stringify(copy.battle.monsters) !== JSON.stringify(m.battle.monsters)
    )
      throw Error("motion mismatch");
    console.log("save active wave PASS");
    saveChecked = true;
  }
  if (b.departure >= 0) {
    wait(1);
    continue;
  }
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
  if (b.integrity < 85 && m.canAfford(blueprints.patch)) {
    act("defense", "patch");
    continue;
  }
  if (b.towers < 4 && m.canAfford(blueprints.tower)) {
    act("defense", "tower");
    continue;
  }
  if (!b.cart && m.canAfford(blueprints.cart)) {
    act("yardCart", "cart");
    continue;
  }
  if (!b.gates && m.canAfford(blueprints.gate)) {
    act("defense", "gate");
    continue;
  }
  if (b.repair < 5 && m.canAfford(partCost(b.repair))) {
    act("train", "repair");
    continue;
  }
  if (b.monsters.length && b.lampCooldown === 0) {
    act("defense", "beam");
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
if (m.age < 600 || m.age > 900)
  throw Error("Expected 10–15 minutes; got " + m.age);
