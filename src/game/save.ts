import { AlphaShift } from "./alpha.ts";
import { Battle } from "./battle.ts";
import { roles, hire, type Job } from "./crew.ts";
const KEY = "sever.station.shift.v1";
const finite = (v: unknown, a = 0, b = 1e7) =>
  typeof v === "number" && Number.isFinite(v) && v >= a && v <= b;
const obj = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
function cargo(o: unknown) {
  if (!obj(o)) throw Error("cargo");
  for (let k of ["wood", "scrap", "coal"])
    if (!finite(o[k])) throw Error("cargo");
  return { wood: Number(o.wood), coal: Number(o.coal), scrap: Number(o.scrap) };
}
function copy<T extends object>(
  to: T,
  raw: Record<string, unknown>,
  keys: string[],
) {
  let record = to as Record<string, unknown>;
  for (let k of keys) {
    if (typeof record[k] === "boolean" && typeof raw[k] === "boolean")
      record[k] = raw[k];
    else if (typeof record[k] === "number" && finite(raw[k], -1, 1e7))
      record[k] = raw[k];
    else throw Error("numeric/boolean field");
  }
}
export function serialize(m: AlphaShift) {
  return JSON.stringify({ v: 1, state: m });
}
export function restore(text: string): AlphaShift | undefined {
  try {
    const env: unknown = JSON.parse(text);
    if (!obj(env) || env.v !== 1 || !obj(env.state)) return;
    let v = env.state,
      m = new AlphaShift();
    if (
      !finite(v.x, 43, 920) ||
      !finite(v.y, 90, 512) ||
      !finite(v.heat, 0, 100) ||
      ![1, 2, 3].includes(Number(v.phase)) ||
      v.done ||
      v.lost
    )
      return;
    copy(m, v, [
      "x",
      "y",
      "age",
      "heat",
      "coins",
      "served",
      "queue",
      "clock",
      "work",
      "fixed",
      "fuelled",
      "phase",
      "pack",
    ]);
    m.bag = cargo(v.bag);
    m.stock = cargo(v.stock);
    if (!Array.isArray(v.crew) || v.crew.length > 4) throw Error("crew");
    m.crew = v.crew.map((w) => {
      if (!obj(w) || !Object.hasOwn(roles, String(w.job))) throw Error("crew");
      let worker = hire(w.job as Job);
      copy(worker, w, ["x", "y", "trips", "wait", "returning"]);
      if (!["coal", "scrap", "wood"].includes(String(w.cargo)))
        throw Error("cargo");
      worker.cargo = w.cargo as typeof worker.cargo;
      return worker;
    });
    if (m.phase === 3) {
      if (!obj(v.battle)) return;
      let r = v.battle,
        b = new Battle();
      // Saves from earlier alpha builds did not have optional patrols.
      if (finite(r.inspectedWave, 0, 7))
        b.inspectedWave = Number(r.inspectedWave);
      copy(b, r, [
        "boarding",
        "wave",
        "rest",
        "aliveTime",
        "integrity",
        "walls",
        "gates",
        "towers",
        "guards",
        "repair",
        "cart",
        "cartPhase",
        "cartTrips",
        "departure",
        "nextId",
        "pending",
        "spawnDelay",
        "engaged",
        "lampCooldown",
        "flash",
        "lastHit",
      ]);
      if (
        !Array.isArray(r.monsters) ||
        r.monsters.length > 40 ||
        !finite(b.wave, 0, 7) ||
        !finite(b.repair, 0, 5)
      )
        return;
      b.monsters = r.monsters.map((e) => {
        if (!obj(e)) throw Error("monster");
        const a = { id: 0, x: 0, y: 0, hp: 0, maxHp: 0, speed: 0 };
        copy(a, e, Object.keys(a));
        return a;
      });
      m.battle = b;
    }
    if (typeof v.runId === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(v.runId))
      m.runId = v.runId;
    m.say("Продолжаем сохранённую смену.");
    return m;
  } catch {
    return;
  }
}
export function readShift() {
  try {
    const t = localStorage.getItem(KEY);
    if (t && t.length < 60000) return restore(t);
  } catch {}
}
export function persist(m: AlphaShift) {
  try {
    if (m.done || m.lost) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, serialize(m));
  } catch {
    /* Private mode / storage quota: game remains playable. */
  }
}
export function clearShift() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
