import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { sites } from "../src/game/core.ts";
import { SPAWN } from "../src/game/layout.ts";
import { B } from "../src/game/balance.ts";
import { serialize, restore } from "../src/game/save.ts";
const dt = 1 / 60,
  m = new AlphaShift();
const wait = (t, q = m) => {
  for (let i = 0; i < Math.ceil(t / dt) && !q.lost && !q.done; i++)
    q.tick(dt, 0, 0);
};
const go = (site, q = m) => {
  let p = typeof site === "string" ? sites.find((s) => s.id === site) : site;
  assert(p);
  for (
    let i = 0;
    i < 4000 && !q.lost && !q.done && Math.hypot(p.x - q.x, p.y - q.y) > 3;
    i++
  )
    q.tick(dt, p.x - q.x, p.y - q.y);
  assert(!q.lost, "lost before reaching " + JSON.stringify(p));
  return p;
};
const until = (f, q = m, max = 20) => {
  for (let i = 0; i < max / dt && !f() && !q.lost && !q.done; i++)
    q.tick(dt, 0, 0);
  assert(f(), "timeout at " + q.x + "," + q.y);
};
const source = (k, q = m) => q.nodes.filter((n) => n.resource === k);
const drops = (k, q = m) => q.drops.filter((d) => d.resource === k);
const sum = (k, q = m) => drops(k, q).reduce((a, d) => a + d.count, 0);
const cap = (k, q = m) => q.capacityFor(k);
const snap = (label, q = m) =>
  console.log(
    label,
    JSON.stringify({
      age: +q.age.toFixed(2),
      xy: [Math.round(q.x), Math.round(q.y)],
      phase: q.phase,
      bag: q.bag,
      coins: q.coins,
      stoveBuild: q.stoveBuild,
      heat: +q.heat.toFixed(1),
      fixed: q.fixed,
      served: q.served,
      dropWood: sum("wood", q),
      dropCoal: sum("coal", q),
      ids: q.drops.map((d) => [d.id, d.resource, d.count]),
      nodes: [source("wood", q).length, source("coal", q).length],
    }),
  );
assert(B.width > 960 && B.height > 540, "world did not expand");
const at = (id) => sites.find((s) => s.id === id);
console.log(
  "world",
  B.width,
  B.height,
  "spawn",
  [m.x, m.y],
  "sites",
  sites.map((s) => [s.id, s.x, s.y]),
);
assert(
  Math.abs(m.x - B.width / 2) < B.width * 0.09 &&
    Math.abs(m.y - B.height / 2) < B.height * 0.09,
  "spawn far from center",
);
assert(
  at("hall").y < m.y &&
    at("wood").y > m.y &&
    at("coal").x < m.x &&
    at("scrap").x > m.x,
  "compass mismatch",
);
assert(
  Math.hypot(at("stove").x - at("hall").x, at("stove").y - at("hall").y) < 200,
  "stove not near hall",
);
assert(source("wood").length > 7 && source("coal").length > 7);
const recipes = m.recipeAt("stove");
console.log("initial stove recipe", recipes);
assert(recipes.some((r) => r.current === 0 && r.needed > 0));
assert(new Set(recipes.map((r) => r.icon)).size >= 2);
go("wood");
until(() => m.bag.wood === cap("wood"), m, 16);
snap("full wood capacity");
const woodStart = sum("wood"),
  hpStart = source("wood").reduce((a, n) => a + n.hp, 0);
wait(3.3);
assert.equal(m.bag.wood, cap("wood"));
assert(sum("wood") > woodStart, "full inventory prevented actual drops");
assert(
  source("wood").reduce((a, n) => a + n.hp, 0) < hpStart ||
    m.strikes.some((s) => s.resource === "wood"),
);
snap("wood ground drops while full");
const before = JSON.stringify(
  m.drops.map((d) => [d.id, d.resource, d.x, d.y, d.count]),
);
let copied = restore(serialize(m));
assert(copied);
assert.equal(
  JSON.stringify(
    copied.drops.map((d) => [d.id, d.resource, d.x, d.y, d.count]),
  ),
  before,
);
assert.deepEqual(copied.bag, m.bag);
assert.equal(new Set(copied.drops.map((d) => d.id)).size, copied.drops.length);
wait(1.5, copied);
assert.equal(
  new Set(copied.drops.map((d) => d.id)).size,
  copied.drops.length,
  "duplicate drop id after reload",
);
snap("continued chopping after roundtrip", copied);
const ids = new Map(drops("wood").map((d) => [d.id, d.count]));
go("stove");
wait(1.25);
assert(m.bag.wood < cap("wood"), "stove did not accept wood");
snap("bag freed by actual repair");
const savedAway = restore(serialize(m));
assert(savedAway);
const availBefore = cap("wood", m) - m.bag.wood;
assert(availBefore > 0);
assert(
  drops("wood").some((d) => ids.has(d.id)),
  "ground drops vanished when leaving",
);
const keptIds = new Map(drops("wood").map((d) => [d.id, d.count]));
const target = drops("wood").find((d) => ids.has(d.id));
assert(target);
go(target);
wait(0.8);
const lookup = new Map(drops("wood").map((d) => [d.id, d.count]));
const pickedOld = [...keptIds].reduce(
  (total, [id, n]) => total + Math.max(0, n - (lookup.get(id) || 0)),
  0,
);
assert(
  m.bag.wood >= cap("wood") - availBefore + 1,
  "bag did not pick from forest",
);
assert(pickedOld > 0, "old drops not picked after freeing bag");
snap("previous ground drops picked once");
assert.equal(new Set(m.drops.map((d) => d.id)).size, m.drops.length);
for (let tries = 0; !m.fixed && tries < 8; tries++) {
  const recipe = m.recipeAt("stove");
  if (
    recipe.some(
      (r) => ["logs", "wood"].includes(r.icon) && r.current < r.needed,
    ) &&
    m.bag.wood === 0
  ) {
    go("wood");
    until(() => m.bag.wood === cap("wood"), m, 15);
  }
  if (!m.bag.scrap) {
    go("scrap");
    until(() => m.bag.scrap >= 1, m, 8);
  }
  go("stove");
  wait(1.8);
}
assert(m.fixed, "stove could not be repaired");
go("coal");
until(() => m.bag.coal === cap("coal"), m, 20);
const c0 = sum("coal");
wait(3.0);
assert.equal(m.bag.coal, cap("coal"));
assert(sum("coal") > c0);
snap("coal ground drops while full");
const oldCoal = new Map(drops("coal").map((d) => [d.id, d.count]));
go("stove");
wait(1.8);
assert(m.fuelled && m.bag.coal < cap("coal"));
assert(drops("coal").some((d) => oldCoal.has(d.id)));
go(drops("coal").find((d) => oldCoal.has(d.id)));
wait(0.8);
assert(
  [...oldCoal].some(
    ([id, n]) => n > (drops("coal").find((d) => d.id === id)?.count || 0),
  ),
  "old coal not picked",
);
snap("old coal picked after genuine fuel expenditure");
let r = restore(serialize(m));
assert(r);
assert.deepEqual(r.toolLevels, m.toolLevels);
assert.deepEqual(r.stoveBuild, m.stoveBuild);
assert.deepEqual(r.bag, m.bag);
assert(new Set(r.drops.map((d) => d.id)).size === r.drops.length);
const fresh = new AlphaShift();
assert(
  fresh.drops.length === 0 && fresh.bag.wood === 0 && fresh.bag.coal === 0,
);
console.log(
  "PASS expanded layout, exact recipe, full-bag strikes, persistent ground drops, pickup and save/reset (model only)",
);
// Exactly one unit is generated for each strike, including with a full backpack.
const conserved = new AlphaShift();
go("wood", conserved);
until(
  () => conserved.bag.wood === conserved.capacityFor("wood"),
  conserved,
  10,
);
wait(1.1, conserved);
assert.equal(
  conserved.bag.wood + sum("wood", conserved),
  conserved.strikes.filter((s) => s.resource === "wood").length,
);
assert(sum("wood", conserved) > 0);
const round = restore(serialize(conserved));
assert.deepEqual(round.drops, conserved.drops);
assert.equal(
  round.bag.wood + sum("wood", round),
  conserved.bag.wood + sum("wood", conserved),
);
const old = JSON.parse(serialize(m));
delete old.state.layoutVersion;
delete old.state.drops;
old.state.x = 350;
old.state.y = 320;
const migrated = restore(JSON.stringify(old));
assert(migrated);
assert.deepEqual([migrated.x, migrated.y], [SPAWN.x, SPAWN.y]);
assert.deepEqual(migrated.bag, m.bag);
assert.equal(migrated.coins, m.coins);
assert.equal(migrated.fixed, m.fixed);
assert.equal(migrated.nodes.length, m.nodes.length);
assert.equal(migrated.drops.length, 0);
console.log(
  "PASS exact resource conservation before regrowth and legacy coordinate migration",
);

const long = new AlphaShift();
go("wood", long);
until(() => long.bag.wood === long.capacityFor("wood"), long, 10);
const beforeLong = sum("wood", long);
wait(90, long);
assert(long.bag.wood === long.capacityFor("wood"));
assert(sum("wood", long) > beforeLong);
assert(long.drops.length <= long.nodes.length);
assert(new Set(long.drops.map((p) => p.id)).size === long.drops.length);
assert.deepEqual(restore(serialize(long)).drops, long.drops);
console.log("PASS long-session pile aggregation without deletion");
