import assert from "node:assert/strict";
import { serialize, restore } from "../src/game/save.ts";
import { AlphaShift } from "../src/game/alpha.ts";
import { Battle } from "../src/game/battle.ts";
import { hire } from "../src/game/crew.ts";
let a = new AlphaShift();
a.phase = 3;
a.fixed = a.fuelled = true;
a.battle = new Battle();
a.crew = [hire("porter")];
for (let i = 0; i < 840; i++) a.tick(0.05, 0, 0);
assert(a.battle.monsters.length);
let b = restore(serialize(a));
assert.equal(b?.phase, 3);
assert.deepEqual(b?.battle.monsters, a.battle.monsters);
assert.equal(b.crew.length, 1);
for (let i = 0; i < 20; i++) {
  a.tick(0.05, 0, 0);
  b.tick(0.05, 0, 0);
}
assert.equal(a.battle.monsters[0].x, b.battle.monsters[0].x);
assert.equal(restore("{"), undefined);
assert.equal(restore('{"v":1,"state":{"x":"oops"}}'), undefined);
console.log(
  "save: live wave/crew round-trip, continued motion, malformed save rejected",
);
