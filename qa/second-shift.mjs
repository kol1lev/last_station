import assert from "node:assert/strict";
import { Shift, sites } from "../src/game/model.ts";
const m = new Shift();
function wait(n) {
  for (let f = 0; f < n * 20; f++) m.tick(0.05, 0, 0);
}
function purchase(key) {
  m.purchase(key);
  let used = 0;
  while (
    m.construction.some((c) => c.key === key) &&
    used < 5 &&
    !m.done &&
    !m.lost
  ) {
    wait(0.05);
    used += 0.05;
  }
  if (key === "deposit") wait(2);
}
function visit(id, sec = 0) {
  let t = sites.find((i) => i.id === id);
  assert(m.visible().includes(t), "visible " + id);
  for (let k = 0; k < 300 && Math.hypot(m.x - t.x, m.y - t.y) > 3; k++)
    m.tick(
      0.05,
      (t.x - m.x) / Math.max(7.25, Math.hypot(t.x - m.x, t.y - m.y)),
      (t.y - m.y) / Math.max(7.25, Math.hypot(t.x - m.x, t.y - m.y)),
    );
  wait(sec);
}
visit("wood", 3);
visit("scrap", 1.7);
visit("stove", 1.7);
visit("coal", 4.5);
visit("stove", 4.5);
visit("hall", 45);
assert.equal(m.phase, 2);
visit("store");
purchase("porter");
visit("stove");
purchase("stoker");
assert.equal(m.crew.length, 2);
let start = { ...m.crew[0] };
wait(2);
assert.notEqual(m.crew[0].x, start.x);
visit("hall", 120);
assert(m.served >= 14);
assert(m.stock.wood >= 2);
visit("train");
purchase("dispatch");
console.log(
  "phase 2 passed; crew routes, stock, faster arrivals, depot access at",
  Math.round(m.age),
  "seconds",
);
