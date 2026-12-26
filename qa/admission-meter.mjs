import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { Battle } from "../src/game/battle.ts";
import { B } from "../src/game/balance.ts";
import { siteCard } from "../src/game/clarity.ts";
import { restore, serialize } from "../src/game/save.ts";

const min = B.passengerHeat + B.admissionReserve, cost = B.passengerHeat;
for (const phase of [1, 2, 3]) {
  const m = new AlphaShift();
  m.phase = phase;
  if (phase === 3) m.battle = new Battle();
  assert.equal(m.admission.reason, "repair");
  assert.equal(m.serve(), false);
  m.fixed = true;
  assert.equal(m.admission.reason, "fuel");
  assert.equal(m.serve(), false);
  m.fuelled = true;m.heat=100;
  assert.equal(m.admission.slots,0);assert.equal(m.admission.waiting,0);assert(!m.serve(),"arrival not yet at queue");
  for(let i=0;i<180&&m.passengers.filter(p=>p.state==="wait").length<2;i++)m.tick(.05,0,0);
  assert.equal(m.passengers.filter(p=>p.state==="wait").length,2);assert.equal(m.admission.waiting,2);
  for (const [delta, slots] of [[-0.01, 0], [0, 1], [cost-0.01,1], [cost, 2], [50,2]]) {
    m.heat = min + delta;
    const a = m.admission;
    assert.deepEqual([a.minimum, a.cost, a.slots, a.current], [min, cost, slots, Math.floor(m.heat)]);
    assert.equal(a.reason, slots ? "ready" : "cold");assert.equal(a.waiting,2);
    const info = siteCard(m, "hall");
    assert.deepEqual(info.rows, [{icon:"fire",current:a.current,needed:min}]);
    assert(info.effect.includes(String(cost)));
  }
  m.heat = min + cost;
  assert.equal(m.admission.slots, 2);
  assert(m.serve());
  assert.deepEqual([m.heat, m.admission.slots, m.coins], [min,1,B.passengerPay]);assert.equal(m.admission.waiting,1);
  assert.deepEqual(restore(serialize(m)).admission, m.admission);
  assert(m.serve());
  assert.deepEqual([m.heat, m.admission.slots], [B.admissionReserve,0]);
  assert.equal(m.serve(), false);
  m.heat = 100;
  assert.equal(m.admission.reason, "empty");assert.equal(m.admission.waiting,0);
}
console.log("PASS heat/threshold, fuel/repair, at boundaries, sequential admission and save in phases 1–3");

// Waiting counts are physical passengers already at the platform, not
// reservations, people walking in, passengers who have left, or heat slots.
const queue=new AlphaShift();queue.fixed=true;queue.fuelled=true;queue.heat=min-.1;queue.queue=B.maxQueue;
queue.passengers=Array.from({length:B.maxQueue},(_,i)=>({id:i+1,x:1300,y:720,state:"wait"}));
queue.passengers.push({id:100,x:1260,y:780,state:"arrive"},{id:101,x:1380,y:680,state:"leave"});
assert.equal(queue.admission.waiting,15);assert.equal(queue.admission.slots,0);assert.equal(queue.admission.reason,"cold");
queue.heat=min;assert.equal(queue.admission.waiting,15);assert.equal(queue.admission.slots,1);
console.log("PASS actual queue 0, 2, 15 independent of arrival, accepted passenger and thermal capacity");
