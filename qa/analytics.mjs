import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { StationMetrics } from "../src/analytics.ts";
import { serialize, restore } from "../src/game/save.ts";
import { hire } from "../src/game/crew.ts";
import { Battle } from "../src/game/battle.ts";
const rows = [],
  meter = new StationMetrics((e) => rows.push(e)),
  s = new AlphaShift();
meter.begin(s, false);
s.fixed = s.fuelled = true;
meter.observe(s);
s.served = 1;
meter.observe(s);
s.phase = 2;
s.crew.push(hire("porter"));
meter.observe(s);
meter.observe(s);
let r = restore(serialize(s));
assert.equal(r.runId, s.runId);
meter.begin(r, true);
meter.observe(r);
r.phase = 3;
r.battle = new Battle();
r.battle.wave = 1;
meter.observe(r);
r.battle.departure = 0;
meter.observe(r);
r.done = true;
meter.observe(r);
meter.observe(r);
meter.finish(r, "restart");
assert.deepEqual(
  rows.map((x) => x.event),
  [
    "run_start",
    "stove_repaired",
    "first_guest",
    "phase_enter",
    "worker_hired",
    "phase_enter",
    "wave_cleared",
    "train_departed",
    "run_end",
  ],
);
assert.equal(rows[8].properties.reason, "evacuated");
assert.equal(new Set(rows.map((e) => e.run_id)).size, 1);
const fresh = new AlphaShift();
assert.notEqual(s.runId, fresh.runId);
meter.begin(fresh, false);
meter.finish(fresh, "restart");
assert.equal(rows.at(-1).properties.reason, "restart");
new StationMetrics().observe(fresh);
console.log(
  "analytics: eight locally observed event types, restart, resume and duplicate suppression passed; no external transport",
);
