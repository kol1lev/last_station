import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { sites } from "../src/game/core.ts";
import { WORLD, SPAWN, POINTS, previousPoints, RESOURCE_POCKETS } from "../src/game/layout.ts";
import {
  nextStep,
  siteCard,
  infoFor,
  resourceInfo,
} from "../src/game/clarity.ts";
import { serialize, restore } from "../src/game/save.ts";
const m = new AlphaShift(),
  dt = 1 / 60;
const go = (id, q = m) => {
  const target = typeof id === "string" ? sites.find((s) => s.id === id) : id;
  for (
    let i = 0;
    i < 2000 && !q.lost && Math.hypot(q.x - target.x, q.y - target.y) > 3;
    i++
  )
    q.tick(dt, target.x - q.x, target.y - q.y);
  assert(!q.lost);
};
const until = (predicate, q = m, secs = 20) => {
  for (let i = 0; i < secs / dt && !predicate() && !q.lost; i++)
    q.tick(dt, 0, 0);
  assert(predicate());
};
assert.equal(WORLD.width, 2520);
assert.equal(WORLD.height, 1640);
assert(m.nodes.length > 250);
assert.deepEqual([m.x, m.y], [SPAWN.x, SPAWN.y]);
assert(POINTS.stove.x > POINTS.hall.x + 100);
assert(
  Math.hypot(POINTS.stove.x - POINTS.scrap.x, POINTS.stove.y - POINTS.scrap.y) >
    140,
);
assert.equal(nextStep(m).target, "wood");
go("wood");
until(() => m.bag.wood >= 2);
assert.equal(nextStep(m).target, "stove");
go("stove");
until(() => m.stoveBuild.wood === 2);
assert.equal(nextStep(m).target, "scrap");
assert(
  siteCard(m, "stove").rows.some(
    (r) => r.icon === "wood" && r.current === 2 && r.needed === 2,
  ),
);
go("scrap");
until(() => m.bag.scrap >= 1);
assert.equal(nextStep(m).target, "stove");
go("stove");
until(() => m.fixed);
assert.equal(nextStep(m).target, "coal");
go("coal");
until(() => m.bag.coal === 3);
assert.equal(nextStep(m).target, "stove");
go("stove");
until(() => m.fuelled && m.bag.coal === 0);
assert.equal(nextStep(m).target, "hall");
go("hall");
until(() => m.served === 1);
assert.equal(m.coins, 6);
for (const site of sites) {
  const card = siteCard(m, site.id);
  assert(card.title && card.body && card.effect);
}
for (const k of Object.keys(resourceInfo)) {
  const card = infoFor(m, { resource: k });
  assert(card.title && card.effect);
}
const outer = new AlphaShift();
go(RESOURCE_POCKETS.wood[0], outer);
until(() => outer.bag.wood >= 3, outer);
assert(outer.strikes.some((s) => s.node >= 25 && s.node < 100));
go(RESOURCE_POCKETS.coal[0], outer);
until(() => outer.bag.coal >= 3, outer);
assert(outer.strikes.some((s) => s.node >= 125));
console.log(
  "PASS staged wood→stove→metal→stove→coal→stove→hall, effects and peripheral gameplay",
);
const previous = JSON.parse(serialize(m));
previous.state.layoutVersion = 2;
previous.state.x = 1248;
previous.state.y = 759;
previous.state.drops = [
  { id: 7, resource: "wood", x: 710, y: 602, count: 5 },
  { id: 112, resource: "coal", x: 487, y: 454, count: 7 },
];
previous.state.nodes = previous.state.nodes.filter(
  (n) => n.id < 25 || (n.id >= 100 && n.id < 125),
);
const restored = restore(JSON.stringify(previous));
assert(restored);
assert.deepEqual(restored.bag, m.bag);
assert.equal(restored.coins, m.coins);
assert.equal(restored.served, m.served);
assert.deepEqual(
  restored.drops.map((y) => [y.id, y.resource, y.count]),
  [
    [7, "wood", 5],
    [112, "coal", 7],
  ],
);
assert.equal(restored.nodes.length, m.nodes.length);
assert(restored.x > 1248 && restored.y > 759);
for (let p of restored.drops) {
  let n = restored.nodes.find((n) => n.id === p.id);
  assert.equal(p.x, n.x + 12);
  assert.equal(p.y, n.y + 9);
}
assert.deepEqual(restore(serialize(restored)).drops, restored.drops);
console.log(
  "PASS v0.4 expanded bounds and every original pile preserved by stable node id",
);
