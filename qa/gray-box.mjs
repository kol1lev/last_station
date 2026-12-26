import assert from "node:assert/strict";
import { CoreShift as Shift, sites } from "../src/game/core.ts";
const m = new Shift();
function run(n, dx = 0, dy = 0) {
  for (let f = 0; f < n * 20; f++) m.tick(0.05, dx, dy);
}
function visit(id, seconds) {
  let p = sites.find((i) => i.id === id);
  for (let k = 0; k < 200 && Math.hypot(m.x - p.x, m.y - p.y) > 3; k++)
    m.tick(
      0.04,
      (p.x - m.x) / Math.max(5.8, Math.hypot(p.x - m.x, p.y - m.y)),
      (p.y - m.y) / Math.max(5.8, Math.hypot(p.x - m.x, p.y - m.y)),
    );
  run(seconds);
}
visit("wood", 3.2);
visit("scrap", 1.6);
visit("stove", 1.6);
assert.equal(m.fixed, true);
visit("coal", 4.5);
visit("stove", 4.5);
for(let i=0;i<5&&m.heat<82;i++){visit("coal",2);visit("stove",.6);}
assert(m.heat > 80);
visit("hall", 70);
assert.equal(m.served, 5);
assert.equal(m.done, true);
const cold = new Shift();
for (let i = 0; i < 10000 && !cold.lost; i++) cold.tick(0.05, 0, 0);
assert(cold.lost);
console.log(
  "gray-box: repair, coal, passengers, result and cold loss passed; winning game seconds:",
  Math.round(m.age),
);
