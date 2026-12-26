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
  assert.equal(m.admission.slots,0);assert(!m.serve(),"arrival not yet at queue");
  for(let i=0;i<180&&m.passengers.filter(p=>p.state==="wait").length<2;i++)m.tick(.05,0,0);
  assert.equal(m.passengers.filter(p=>p.state==="wait").length,2);
  for (const [delta, slots] of [[-0.01, 0], [0, 1], [cost-0.01,1], [cost, 2], [50,2]]) {
    m.heat = min + delta;
    const a = m.admission;
    assert.deepEqual([a.minimum, a.cost, a.slots, a.current], [min, cost, slots, Math.floor(m.heat)]);
    assert.equal(a.reason, slots ? "ready" : "cold");
    const info = siteCard(m, "hall");
    assert.deepEqual(info.rows, [{icon:"fire",current:a.current,needed:min}]);
    assert(info.effect.includes(String(cost)));
  }
  m.heat = min + cost;
  assert.equal(m.admission.slots, 2);
  assert(m.serve());
  assert.deepEqual([m.heat, m.admission.slots, m.coins], [min,1,B.passengerPay]);
  assert.deepEqual(restore(serialize(m)).admission, m.admission);
  assert(m.serve());
  assert.deepEqual([m.heat, m.admission.slots], [B.admissionReserve,0]);
  assert.equal(m.serve(), false);
  m.heat = 100;
  assert.equal(m.admission.reason, "empty");
}
console.log("PASS heat/threshold, fuel/repair, at boundaries, sequential admission and save in phases 1–3");
