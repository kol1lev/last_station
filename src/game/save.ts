import {
  WORLD,
  PASSENGER_EXIT,
  PASSENGER_ARRIVAL,
  SPAWN,
  POINTS,
  oldPoints,
  v3Points,
  v4Points,
  previousPoints,
  migratePosition,
} from "./layout.ts";
import { B } from "./balance.ts";
import { AlphaShift } from "./alpha.ts";
import { FORT_SITES, blankFort, fortById, oldFortCenter, insideFort, nearestFort, centralFort, type FortId, type FortKind } from "./perimeter.ts";
import { Battle } from "./battle.ts";
import { sites, type Place } from "./core.ts";
import {STRUCTURES,STRUCTURE_IDS,structureId,type StructureId} from "./structures.ts";
import { roles, hire, type Job } from "./crew.ts";
const KEY = "sever.station.shift.v1";
const finite = (v: unknown, a = 0, b = 1e7) =>
  typeof v === "number" && Number.isFinite(v) && v >= a && v <= b;
const obj = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
function cargo(o: unknown) {
  if (!obj(o)) throw Error("cargo");
  for (let k of ["wood", "scrap", "coal"])
    if (!finite(o[k],0,Number.MAX_SAFE_INTEGER) || !Number.isSafeInteger(o[k])) throw Error("cargo");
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
    const from =
      v.layoutVersion === 5 ? 5 : v.layoutVersion === 4 ? 4 : v.layoutVersion === 3 ? 3 : v.layoutVersion === 2
        ? 2
        : v.layoutVersion === WORLD.revision
          ? WORLD.revision
          : 1;
    const legacy = from !== WORLD.revision;
    const old = from >= 4 ? v4Points : from === 3 ? v3Points : from === 2 ? previousPoints : oldPoints;

    if (
      !finite(
        v.x,
        WORLD.left,
        from === 1 ? 920 : from === 2 ? 1397 : from===3?1797:WORLD.right,
      ) ||
      !finite(
        v.y,
        WORLD.top,
        from === 1 ? 512 : from === 2 ? 857 : from===3?1117:WORLD.bottom,
      ) ||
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
    if (legacy) {
      if (from >= 2) {
        const local=from>=3 && m.phase===3 ? FORT_SITES.filter(s=>{const p=oldFortCenter(s.id,from)!;return Math.hypot(p.x-m.x,p.y-m.y)<60;}).sort((a,b)=>{const p=oldFortCenter(a.id,from)!,q=oldFortCenter(b.id,from)!;return Math.hypot(p.x-m.x,p.y-m.y)-Math.hypot(q.x-m.x,q.y-m.y);})[0] : undefined;
        if(local){const old=oldFortCenter(local.id,from)!;m.x+=local.x-old.x;m.y+=local.y-old.y;}
        else Object.assign(m, migratePosition(m.x, m.y, from));
      } else {
        m.x = SPAWN.x;
        m.y = SPAWN.y;
      }
      m.work = 0;
    }
    m.bottomless=v.bottomless===true;
    m.sword=Number.isInteger(v.sword)&&finite(v.sword,0,3)?Number(v.sword):0;
    m.bag = cargo(v.bag);
    m.stock = cargo(v.stock);
    if (!Array.isArray(v.crew) || v.crew.length > 4) throw Error("crew");
    m.stokerBoost=v.stokerBoost===true&&m.phase===3&&v.crew.some(w=>obj(w)&&w.job==="stoker");
    m.crew = v.crew.map((w) => {
      if (!obj(w) || !Object.hasOwn(roles, String(w.job))) throw Error("crew");
      let worker = hire(w.job as Job);
      copy(worker, w, ["x", "y", "trips", "wait", "returning"]);
      if (legacy)
        Object.assign(worker, migratePosition(worker.x, worker.y, from));
      if (!["coal", "scrap", "wood"].includes(String(w.cargo)))
        throw Error("cargo");
      worker.cargo = w.cargo as typeof worker.cargo;
      worker.load = finite(w.load, 0, worker.job==="stoker"?(m.stokerBoost?B.stokerBoostCarry:B.stokerCarry):2)
        ? Number(w.load)
        : worker.returning && worker.job !== "cook"
          ? 2
          : 0;
      if(worker.job==="cook"&&Number.isInteger(w.mealLoad)&&finite(w.mealLoad,0,B.cookCartCapacity))worker.mealLoad=Number(w.mealLoad);
      if(worker.job==="cook"&&typeof w.cartReady==="boolean")worker.cartReady=w.cartReady;
      if(worker.job==="stoker"&&(w.fuelSource==="store"||w.fuelSource==="coal"))worker.fuelSource=w.fuelSource;
      if(worker.job==="stoker"&&typeof w.fuelFromStock==="boolean")worker.fuelFromStock=w.fuelFromStock;
      if(worker.job==="mechanic"&&m.phase===3&&obj(w.mechanicTask)){
        const t=w.mechanicTask;
        const site=sites.find(s=>s.id===t.site)?.id;
        const valid=site && (t.key==="repair"&&site==="train"&&Number.isInteger(t.part)&&finite(t.part,0,4)
          || t.key==="patch"&&(site==="defense"||!!fortById(site))&&t.part===-1
          || t.key==="rebuild"&&structureId(site)&&t.part===-1);
        if(valid&&finite(t.clock,0,1)&&typeof t.working==="boolean")
          worker.mechanicTask={site:site as Place,key:t.key as "repair"|"patch"|"rebuild",part:Number(t.part),clock:Number(t.clock),working:t.working};
        if(worker.mechanicTask&&legacy&&from>=3&&worker.mechanicTask.key==="patch"){
          const f=fortById(worker.mechanicTask.site);
          if(f){const old=oldFortCenter(f.id,from)!;if(Math.hypot(Number(w.x)-old.x,Number(w.y)-old.y)<82){
            worker.x=Number(w.x)+f.x-old.x;worker.y=Number(w.y)+f.y-old.y;
          }}
        }
      }
      return worker;
    });
    m.cookCart=v.cookCart===true&&m.phase===3&&m.crew.some(w=>w.job==="cook");
    const cook=m.crew.find(w=>w.job==="cook");
    if(cook){
      if(m.cookCart&&cook.mealLoad===undefined){cook.mealLoad=0;cook.returning=true;}
      if(m.cookCart){cook.cartReady=cook.cartReady===true||(cook.mealLoad??0)>0;}
      else {delete cook.mealLoad;delete cook.cartReady;}
    }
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
        const site=typeof e.fort==="string"?fortById(e.fort):undefined;
        // Missing target fields in older saves are intentional: a beast will
        // select one nearby living structure along its actual next approach.
        const target = {
          ...(structureId(e.structureTarget)?{structureTarget:e.structureTarget}:{}),
          ...(typeof e.approachChecked==="boolean"?{approachChecked:e.approachChecked}:{}),
          ...(typeof e.structureHandled==="boolean"?{structureHandled:e.structureHandled}:{}),
        };
        if(legacy && from>=3 && site && e.passed!==true){
          const p=oldFortCenter(site.id,from)!;a.x+=site.x-p.x;a.y+=site.y-p.y;
          return {...a,...target,fort:site.id,passed:false};
        }else if(legacy){a.x+=POINTS.hall.x-old.hall.x;a.y+=POINTS.hall.y-old.hall.y;}
        // Enemies already past the old outer line might still be outside the
        // NEW compact defense. Route them to a real edge, without teleporting.
        if(legacy&&!insideFort(a.x,a.y))return {...a,...target,fort:nearestFort(a.x,a.y).id,passed:false};
        return site ? {...a,...target,fort:site.id,passed:e.passed===true} : {...a,...target,...(typeof e.passed==="boolean"?{passed:e.passed}: {})};
      });
      if(obj(r.forts)){
        b.walls=b.gates=b.towers=b.guards=0;
        for(const s of FORT_SITES){
          const f=r.forts[s.id];if(!obj(f))continue;
          const local=blankFort();
          for(const k of ["wall","gate","tower","guard"] as const)
            local[k]=f[k]===true && (k==="wall"||k==="gate"?k===s.kind:true);
          local.maxHp=(local.wall?95:0)+(local.gate?75:0)+(local.tower?65:0);
          local.hp=finite(f.hp,0,local.maxHp)?Number(f.hp):local.maxHp;
          b.forts[s.id]=local;
          b.walls+=+local.wall;b.gates+=+local.gate;b.guards+=+local.guard;b.towers+=+local.tower;
        }
      }else {
        const oldIntegrity=b.integrity,counts=[b.walls,b.gates,b.towers,b.guards]; b.walls=b.gates=b.towers=b.guards=0;
        for(const [i,k] of (["wall","gate","tower","guard"] as const).entries())
          for(let j=0;j<Math.min(FORT_SITES.length,counts[i]);j++)b.build(k);
        b.integrity=Math.min(b.maxHP,oldIntegrity);
      }
      if(obj(r.structures))for(const id of STRUCTURE_IDS){
        const hp=r.structures[id];if(finite(hp,0,STRUCTURES[id].maxHp))b.structures[id]=Number(hp);
      }
      b.meleeClock=finite(r.meleeClock,0,1)?Number(r.meleeClock):0;
      m.battle = b;
    }
    // Legacy saves had an all-or-nothing stove repair.
    if (m.fixed) m.stoveBuild = { wood: 2, scrap: 1 };
    else if (
      obj(v.stoveBuild) &&
      finite(v.stoveBuild.wood, 0, 2) &&
      finite(v.stoveBuild.scrap, 0, 1)
    )
      m.stoveBuild = {
        wood: Number(v.stoveBuild.wood),
        scrap: Number(v.stoveBuild.scrap),
      };
    if (
      obj(v.sourcePiles) &&
      finite(v.sourcePiles.wood, 0, 9) &&
      finite(v.sourcePiles.coal, 0, 9) &&
      finite(v.sourcePiles.scrap, 0, 9)
    )
      m.sourcePiles = {
        wood: Number(v.sourcePiles.wood),
        coal: Number(v.sourcePiles.coal),
        scrap: Number(v.sourcePiles.scrap),
      };
    m.passengers = [];
    m.resetPassengerIds();
    if (Array.isArray(v.passengers) && v.passengers.length <= 25) {
      const ids = new Set<number>();
      for (let p of v.passengers) {
        if (
          !obj(p) ||
          !finite(p.id, 0, 1e7) ||
          !finite(p.x, -100, WORLD.width + 100) ||
          !finite(p.y, -100, WORLD.height + 100) ||
          !["arrive", "wait", "leave"].includes(String(p.state)) ||
          ids.has(Number(p.id))
        )
          continue;
        if (
          p.state !== "leave" &&
          m.passengers.filter((q) => q.state !== "leave").length >= m.queue
        )
          continue;
        ids.add(Number(p.id));
        m.passengers.push({
          id: Number(p.id),
          x: Number(p.x) + (legacy ? POINTS.hall.x - old.hall.x : 0),
          y: Number(p.y) + (legacy ? POINTS.hall.y - old.hall.y : 0),
          state: p.state as "arrive" | "wait" | "leave",
          ...(p.state==="leave"?{leaveStep:Number.isInteger(p.leaveStep)&&finite(p.leaveStep,0,PASSENGER_EXIT.length)?Number(p.leaveStep):0}:{
            arrivalStep:Number.isInteger(p.arrivalStep)&&finite(p.arrivalStep,0,PASSENGER_ARRIVAL.length)?Number(p.arrivalStep):PASSENGER_ARRIVAL.length,
            ...(finite(p.arrivalDelay,0,2)?{arrivalDelay:Number(p.arrivalDelay)}:{}),
            ...(p.state==="arrive"&&Number.isInteger(p.approachStep)&&finite(p.approachStep,0,4)&&Number.isInteger(p.approachSlot)&&finite(p.approachSlot,0,B.maxQueue-1)?
              {approachStep:Number(p.approachStep),approachSlot:Number(p.approachSlot)}:{})
          }),
        });
      }
      m.resetPassengerIds();
    }
    // Existing alpha saves start with hand tools. Existing resource counts and progress are retained.
    if (
      obj(v.toolLevels) &&
      Number.isInteger(v.toolLevels.wood) &&
      Number.isInteger(v.toolLevels.coal) &&
      finite(v.toolLevels.wood, 0, 3) &&
      finite(v.toolLevels.coal, 0, 3)
    )
      m.toolLevels = {
        wood: Number(v.toolLevels.wood),
        coal: Number(v.toolLevels.coal),
      };
    if (Array.isArray(v.nodes)) {
      for (const n of m.nodes) {
        const saved = v.nodes.find((q) => obj(q) && q.id === n.id);
        if (
          !obj(saved) ||
          saved.resource !== n.resource ||
          !finite(saved.hp, 0, n.maxHp) ||
          !Number.isInteger(saved.hp) ||
          !finite(saved.regrow, 0, 10)
        )
          continue;
        n.hp = Number(saved.hp);
        n.regrow = n.hp === 0 ? Math.max(0.01, Number(saved.regrow)) : 0;
      }
    }
    if (from >= 2 && Array.isArray(v.drops)) {
      const ids = new Set<number>();
      for (const p of v.drops.slice(0, m.nodes.length)) {
        if (
          !obj(p) ||
          !Number.isSafeInteger(p.count) ||
          !finite(p.count, 1, Number.MAX_SAFE_INTEGER) ||
          !Number.isInteger(p.id)
        )
          continue;
        const node = m.nodes.find((n) => n.id === p.id);
        if (!node || node.resource !== p.resource || ids.has(node.id)) continue;
        ids.add(node.id);
        m.drops.push({
          id: node.id,
          resource: node.resource,
          x: node.x + 12,
          y: node.y + 9,
          count: Number(p.count),
        });
      }
    }
    if (Array.isArray(v.construction)) {
      let refundedHeadquarters=false;
      for (const c of v.construction.slice(0, 100)) {
        // The obsolete building disappeared. Return its legitimately prepaid
        // repair materials to shared storage once; retain platform repairs.
        if(obj(c)&&c.site==="defense"&&c.key==="rebuild"){
          const r=c.remaining;
          if(!refundedHeadquarters&&m.phase===3&&c.total===3&&obj(r)&&r.coins===0&&
             finite(r.wood,0,2)&&finite(r.scrap,0,1)&&Number.isInteger(r.wood)&&Number.isInteger(r.scrap)&&
             c.progress===3-Number(r.wood)-Number(r.scrap)){
            m.stock.wood+=2-Number(r.wood);m.stock.scrap+=1-Number(r.scrap);refundedHeadquarters=true;
          }
          continue;
        }
        if(obj(c)&&c.site==="hall"&&(c.key==="pack"||c.key==="bottomless"))c.site="store";
        if(obj(c)&&c.site==="defense"&&["wall","gate","tower","guard"].includes(String(c.key))&&m.battle){
          const k=c.key as FortKind;
          const loc=FORT_SITES.find(s=>(k==="tower"||k==="guard"||s.kind===k)&&!m.battle!.getFort(s.id)[k]&&!m.construction.some(o=>o.site===s.id&&o.key===k));
          if(loc)c.site=loc.id;
        }
        if (
          !obj(c) ||
          typeof c.key !== "string" ||
          typeof c.label !== "string" ||
          c.label.length > 100 ||
          !(m.visible().some((s) => s.id === c.site)||(c.site==="store"&&(c.key==="pack"||c.key==="bottomless"))||(m.phase===3&&c.site==="defense"&&c.key==="patch")) ||
          !obj(c.remaining) ||
          !finite(c.progress, 0, 1000) ||
          !finite(c.total, 1, 1000)
        )
          continue;
        const site = sites.find((s) => s.id === c.site)!;
        const cost = m.costFor(c.key);
        const valid =
          m.actions(site.id).some((a) => a.key === c.key) ||
          (c.key==="patch"&&m.phase===3&&(site.id==="defense"||!!(fortById(site.id)&&m.battle?.getFort(fortById(site.id)!.id).maxHp))) ||
          (c.key==="rebuild"&&m.phase===3&&structureId(site.id)) ||
          (m.phase===3&&(c.key==="tower"||c.key==="guard")&&!!fortById(site.id)&&
            !centralFort(site.id)&&Number(c.progress)>0&&!m.battle?.getFort(fortById(site.id)!.id)[c.key]) ||
          (c.key==="mechanic"&&site.id==="workshop"&&m.phase<3&&!m.crew.some(w=>w.job==="mechanic"));
        const repriced=c.key==="bottomless"&&!m.bottomless&&[80,150].includes(Number(c.total)) || c.key==="pack"&&m.pack<2&&!m.bottomless&&Number(c.total)===8;
        if (
          !valid ||
          !cost ||
          (!repriced&&Number(c.total) !== cost.wood + cost.scrap + cost.coins) ||
          m.construction.some((o) => o.site === site.id && o.key === c.key)
        )
          continue;
        let k = c.remaining;
        if (
          !finite(k.coins, 0, 1000) ||
          !finite(k.wood, 0, 1000) ||
          !finite(k.scrap, 0, 1000)
        )
          continue;
        const remaining = {
          coins: Number(k.coins),
          wood: Number(k.wood),
          scrap: Number(k.scrap),
        };
        if (
          Number(c.progress) +
            remaining.coins +
            remaining.wood +
            remaining.scrap !==
            Number(c.total) ||
          remaining.wood > cost.wood ||
          remaining.scrap > cost.scrap ||
          remaining.coins > (repriced?Number(c.total):cost.coins)
        )
          continue;
        // Authorised price cut: keep the actual paid portion, refund any
        // excess once, and still require a fresh hold on the upgrade pad.
        let paid=Number(c.progress),total=Number(c.total);
        if(repriced){
          const refund=Math.max(0,paid-cost.coins);
          m.coins+=refund;paid=Math.min(paid,cost.coins);
          total=cost.coins;remaining.coins=cost.coins-paid;
        }
        m.construction.push({
          key: c.key,
          site: site.id,
          label: c.label,
          progress: paid,
          total,
          remaining,
          ...(site.id==="defense"&&c.key==="patch"?{playerApproved:false}:typeof c.playerApproved==="boolean"?{playerApproved:c.playerApproved}:{}),
        });
      }
    }
    m.restoreUpgradeLatch(v.heldPad,v.padLatched,v.padCompleted);
    if (typeof v.runId === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(v.runId))
      m.runId = v.runId;
    m.say(
      legacy
        ? "Двор расширен. Прогресс сохранён."
        : "Продолжаем сохранённую смену.",
    );
    return m;
  } catch {
    return;
  }
}
export function readShift() {
  try {
    const t = localStorage.getItem(KEY);
    if (t && t.length < 400000) return restore(t);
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
