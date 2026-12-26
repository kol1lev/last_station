// Independently authored complete resource and upgrade scenario (no state injection).
import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { sites } from "../src/game/core.ts";
import { serialize, restore } from "../src/game/save.ts";
const dt = 1 / 60;
function wait(t, m) {
  for (let i = 0; i < Math.ceil(t / dt) && !m.lost && !m.done; i++)
    m.tick(dt, 0, 0);
}
function go(site, m) {
  let p = typeof site === "string" ? sites.find((s) => s.id === site) : site;
  assert(p);
  for (
    let i = 0;
    i < 2000 && !m.lost && !m.done && Math.hypot(p.x - m.x, p.y - m.y) > 3;
    i++
  )
    m.tick(dt, p.x - m.x, p.y - m.y);
}
function until(f, m, max = 100) {
  for (let i = 0; i < max / dt && !f() && !m.lost && !m.done; i++)
    m.tick(dt, 0, 0);
  assert(f(), "wait timeout");
}
const maxHits = (rows, res) => {
  const sets = new Map();
  for (let x of rows.filter((r) => r.resource === res)) {
    let k = x.age,
      s = sets.get(k) || new Set();
    s.add(x.node);
    sets.set(k, s);
  }
  return Math.max(0, ...Array.from(sets.values()).map((x) => x.size));
};
const snap = (tag, m) =>
  console.log(
    tag,
    JSON.stringify({
      age: +m.age.toFixed(2),
      xy: [Math.round(m.x), Math.round(m.y)],
      phase: m.phase,
      bag: m.bag,
      heat: +m.heat.toFixed(1),
      coins: m.coins,
      served: m.served,
      queue: m.queue,
      admission: m.admission,
      tools: m.toolLevels,
      stove: m.stoveBuild,
      orders: m.construction.map((c) => [c.key, c.progress, c.total]),
      lost: m.lost,
      done: m.done,
    }),
  );
let free = new AlphaShift();
go(
  free.pads.find((p) => p.key === "axe"),
  free,
);
wait(1.1, free);
assert(free.toolLevels.wood === 0 && free.coins === 0);
snap("unaffordable tool stays unavailable", free);
let m = new AlphaShift();
go("hall", m);
wait(1.5, m);
assert.equal(m.admission.reason, "repair");
assert.equal(m.coins, 0);
assert.equal(m.served, 0);
snap("admission denied before stove", m);
const forestInitial = m.nodes
  .filter((n) => n.resource === "wood")
  .map((n) => n.hp);
go("wood", m);
until(() => m.bag.wood >= 3, m, 5);
assert.equal(m.bag.coal, 0);
assert.equal(maxHits(m.strikes, "wood"), 1);
assert(
  m.nodes.some((n, i) => n.resource === "wood" && n.hp < forestInitial[i]),
);
snap("baseline forest actual strikes", m);
go("stove", m);
wait(0.8, m);
assert.equal(m.stoveBuild.wood, 2);
assert(!m.fixed);
go("scrap", m);
until(() => m.bag.scrap >= 1, m, 5);
go("stove", m);
until(() => m.fixed, m, 5);
go("hall", m);
wait(1.5, m);
assert.equal(m.admission.reason, "fuel");
assert.equal(m.coins, 0);
assert.equal(m.served, 0);
snap("admission denied without fuel", m);
go("coal", m);
until(() => m.bag.coal >= 3, m, 5);
assert.equal(maxHits(m.strikes, "coal"), 1);
assert(m.nodes.some((n) => n.resource === "coal" && n.hp < n.maxHp));
snap("baseline quarry actual hits", m);
go("stove", m);
until(() => m.fuelled && m.bag.coal === 0, m, 8);
for(let i=0;i<5&&m.heat<82;i++){go("coal",m);wait(1.8,m);go("stove",m);wait(.6,m);}
go("hall", m);
until(() => m.served >= 1, m, 20);
snap("first passenger served", m);
assert.equal(m.coins, 6);
until(() => m.phase === 2, m, 100);
assert.equal(m.served, 5);
assert.equal(m.coins, 30);
snap("phase II unlocked", m);
// Buy the first tool from actual harvested material, using multiple trips
// if the starter bag cannot hold its whole recipe. No injected stock/coins.
function refuel(){for(let i=0;i<6&&m.heat<78;i++){go("coal",m);wait(1.7,m);go("stove",m);wait(.6,m);}}
function payTool(key,resource){
 const have=()=>key==="axe"?m.toolLevels.wood:m.toolLevels.coal;
 const pad=()=>m.pads.find(p=>p.key===key);
 for(let i=0;i<6&&!have();i++){
   if(m.heat<55)refuel();
   const due=m.orderAt(pad().site,key)?.remaining[resource]??m.costFor(key)[resource];
   const goal=Math.min(due,m.capacityFor(resource));
   go(resource,m);
   for(let j=0;j<10&&m.bag[resource]<goal&&!m.lost;j++){
     wait(2,m);
     if(m.bag[resource]>=goal)break;
     const candidates=[...m.nodes.filter(n=>n.resource===resource&&n.hp>0),...m.drops.filter(d=>d.resource===resource&&d.count>0)];
     candidates.sort((a,b)=>Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(b.x-m.x,b.y-m.y));
     if(candidates.length)go(candidates[0],m);
   }
   assert(m.bag[resource]>=goal,`actual harvest goal ${resource}: ${m.bag[resource]}/${goal}`);
   go(pad(),m);for(let j=0;j<150&&!have()&&m.bag[resource]>0;j++)wait(1/60,m);
 }
 assert.equal(have(),1);
}
let mark=m.age;
payTool("axe","wood");
assert.equal(m.coins,30);
go("wood",m);wait(1.5, m);
let aw = m.strikes.filter((s) => s.age >= mark);
assert(maxHits(aw, "wood") >= 2, "axe never hits two actual trees at once");
assert.equal(m.toolLevels.coal, 0);
snap("paid axe hits multiple trees", m);
mark = m.age;
payTool("pick","scrap");
assert.equal(m.coins,30);
go("coal",m);wait(1.5, m);
let cw = m.strikes.filter((s) => s.age >= mark);
assert(maxHits(cw, "coal") >= 2, "pick never hits two actual rocks at once");
snap("paid pick hits multiple rocks", m);
let loaded = restore(serialize(m));
assert(loaded);
assert.deepEqual(loaded.toolLevels, m.toolLevels);
assert.deepEqual(
  loaded.nodes.map((n) => [n.id, n.hp, n.regrow]),
  m.nodes.map((n) => [n.id, n.hp, n.regrow]),
);
assert.equal(loaded.coins, m.coins);
assert.deepEqual(loaded.bag, m.bag);
snap("tool and depleted-node save roundtrip", loaded);
console.log(
  "PASS distinct-node yields, cost, correct resource, stove fuel, admission and save (accelerated natural model actions)",
);
// An isolated node must reach a stump and cannot be attacked during its cooldown.
const renewal = new AlphaShift();
const tree = renewal.nodes.find((n) => n.resource === "wood");
for (let i = 0; i < tree.maxHp; i++)
  assert.equal(renewal.gatherAt(tree.x, tree.y, "wood", 1, 4), 1);
assert.equal(tree.hp, 0);
assert.equal(renewal.gatherAt(tree.x, tree.y, "wood", 1, 4), 0);
wait(9, renewal);
assert.equal(tree.hp, 0);
wait(1.2, renewal);
assert.equal(tree.hp, tree.maxHp);
console.log(
  "PASS depletion, no extraction during cooldown, and deterministic regrowth",
);
