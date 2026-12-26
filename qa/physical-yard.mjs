import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { sites } from "../src/game/core.ts";
import { serialize, restore } from "../src/game/save.ts";
const m = new AlphaShift();
function wait(n, q = m) {
  for (let i = 0; i < n * 40; i++) q.tick(0.025, 0, 0);
}
function go(site, n = 0, q = m) {
  const p = typeof site === "string" ? sites.find((s) => s.id === site) : site;
  for (
    let i = 0;
    i < 1000 && Math.hypot(p.x - q.x, p.y - q.y) > 2 && !q.lost;
    i++
  )
    q.tick(
      0.025,
      (p.x - q.x) / Math.max(3.625, Math.hypot(p.x - q.x, p.y - q.y)),
      (p.y - q.y) / Math.max(3.625, Math.hypot(p.x - q.x, p.y - q.y)),
    );
  wait(n, q);
}
go("wood", 1.3);
assert.equal(m.bag.wood, 3);
assert(m.nodes.some((n) => n.resource === "wood" && n.hp < n.maxHp));
assert(m.transfers.some((e) => e.resource === "wood"));
go("stove", 0.8);
assert.equal(m.stoveBuild.wood, 2);
assert.equal(m.stoveBuild.scrap, 0);
assert.equal(m.fixed, false);
let loaded = restore(serialize(m));
assert.equal(loaded.stoveBuild.wood, 2);
assert.equal(loaded.bag.wood, 1);
go("scrap", 0.4, loaded);
go("stove", 0.4, loaded);
assert(loaded.fixed);
assert.equal(loaded.stoveBuild.scrap, 1);
go("coal", 1, loaded);
go("stove", 1, loaded);
for(let i=0;i<5&&loaded.heat<82;i++){go("coal",1.8,loaded);go("stove",.6,loaded);}
go("hall",0,loaded);for(let i=0;i<3000&&loaded.phase===1&&!loaded.lost;i++)loaded.tick(.025,0,0);
assert.equal(loaded.phase, 2);
const p = loaded.pads.find((p) => p.site === "stove" && p.key === "stoker");
assert(p);
const coinsBefore = loaded.coins;
go(p, 0.58, loaded);
assert(loaded.construction.some((c) => c.key === "stoker"));
assert(!loaded.crew.some((c) => c.job === "stoker"));
let partial = loaded.construction.find((c) => c.key === "stoker");
assert(partial.progress > 0 && partial.progress < partial.total);
assert(loaded.coins < coinsBefore);
const paid = partial.progress;
const migrated = restore(serialize(loaded));
assert.equal(
  migrated.construction.find((c) => c.key === "stoker").progress,
  paid,
);
wait(1, migrated);
assert.equal(migrated.crew.filter((w) => w.job === "stoker").length, 1);
assert.equal(coinsBefore - migrated.coins, 15);
assert(!migrated.construction.some((c) => c.key === "stoker"));
console.log(
  "Physical yard: finite supply, partial delivery across separate trips, ground pad hold, staged payment/save and exact single hire PASS",
);
