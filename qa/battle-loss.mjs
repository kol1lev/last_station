import assert from "node:assert/strict";
import { Battle } from "../src/game/battle.ts";
const b = new Battle();
for (let i = 0; i < 20000 && !b.failed; i++)
  b.tick(
    0.05,
    () => {},
    () => {},
  );
assert(b.failed && !b.won);
console.log(
  "undefended station falls in wave",
  b.wave,
  "at",
  Math.round(b.aliveTime),
  "seconds",
);
const base = new Battle();
base.build("wall");
base.build("gate");
assert(base.maxHP === 171);
base.integrity = 50;
base.build("patch");
assert(base.integrity === 90);
console.log("defences and repair adjust integrity");
