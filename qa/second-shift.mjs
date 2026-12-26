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
function refuel(target=79){
  for(let i=0;i<6&&!m.lost&&m.heat<target;i++){visit("coal",1.7);visit("stove",.6);}
}
function serveUntil(predicate,max=240){
 const end=m.age+max;
 visit("hall");
 while(!predicate()&&m.age<end&&!m.lost&&!m.done){
  if(m.heat<40){refuel(78);visit("hall");}
  wait(.5);
 }
}

visit("wood", 3);
visit("scrap", 1.7);
visit("stove", 1.7);
visit("coal", 4.5);
visit("stove", 4.5);
for(let i=0;i<5&&m.heat<82;i++){visit("coal",2);visit("stove",.6);}
serveUntil(()=>m.phase===2);
assert.equal(m.phase, 2);
if(m.heat<48)refuel(78);
visit("stove");
purchase("stoker");
visit("store");
purchase("porter");
assert.equal(m.crew.length, 2);
let start = { ...m.crew[0] };
wait(2);
assert.notEqual(m.crew[0].x, start.x);
serveUntil(()=>m.served>=24,400);
assert(m.served >= 24);assert(!m.trainUnlocked);
visit("canteen");purchase("cook");
assert(m.trainUnlocked);
assert(m.stock.wood >= 2);
assert(!m.done && m.phase===2);
assert(!m.actions("train").some(a=>a.key==="dispatch"));
console.log(
  "phase 2 passed; crew routes, stock, faster arrivals, depot access at",
  Math.round(m.age),
  "seconds",
);
