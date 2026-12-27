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
import { FORT_SITES, PREVIOUS_FORT_SITES, FORT_GROUPS, FORT_REVISION, WALL_HP, GATE_HP, mergedFortId, previousFortById, blankFort, fortById, oldFortCenter, insideFort, nearestFort, type FortId, type FortKind } from "./perimeter.ts";
import { migrateFreight,freightWalkable,freightSegmentClear,hireFreight,type FreightWorker } from "./freight.ts";
import { units,costAmount,PAYMENT_KEYS } from "./physical.ts";
import { Battle, ARCHER_CAP,legacyPartCost,previousPartCost,expensivePartCost,trainParts,partCost } from "./battle.ts";
import { sites, type Place } from "./core.ts";
import {STRUCTURES,STRUCTURE_IDS,damageableStructureId,type StructureId} from "./structures.ts";
import { roles, hire, type Job } from "./crew.ts";
import { validEnemyEntryStep } from "./enemy-entry.ts";
const LEGACY_KEY = "sever.station.shift.v1";
let KEY=LEGACY_KEY;
export function scopeShift(scope:string){if(!/^[a-f0-9]{32}$/.test(scope))throw Error("Некорректный раздел сохранений");KEY=LEGACY_KEY+"."+scope;}
export function readLocalText(){return localStorage.getItem(KEY);}
export function replaceLocalText(text:string|null,backup=false){
  if(text!==null&&!restoreSession(text))throw Error("Некорректное сохранение");
  const previous=localStorage.getItem(KEY);
  if(backup&&previous&&previous!==text)localStorage.setItem(KEY+".previous",previous);
  if(text===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,text);
}
export function eraseLocalCopies(){localStorage.removeItem(KEY);localStorage.removeItem(KEY+".previous");}
export function previousLocalText(){try{return localStorage.getItem(KEY+".previous");}catch{return null;}}
export function legacyLocalText(){try{return KEY!==LEGACY_KEY?localStorage.getItem(LEGACY_KEY):null;}catch{return null;}}

const MAX_SNAPSHOT=400000, MAX_SESSION=MAX_SNAPSHOT*2+4096;
export type PhaseCheckpointKind="entry"|"legacy";
export type PhaseCheckpoint=Readonly<{
  phase:1|2|3;
  kind:PhaseCheckpointKind;
  /** The current attempt owns this immutable phase-entry snapshot. */
  runId:string;
  snapshot:string;
}>;
export type ShiftSession={shift:AlphaShift; checkpoint?:PhaseCheckpoint};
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
    else if (typeof record[k] === "number" && finite(raw[k], -1, ["wave","nextId","pending","id"].includes(k)?Number.MAX_SAFE_INTEGER:1e7))
      record[k] = raw[k];
    else throw Error("numeric/boolean field");
  }
}
export function serialize(m: AlphaShift, checkpoint?:PhaseCheckpoint) {
  return JSON.stringify({ v: 1, state: m, ...(checkpointBelongs(m,checkpoint)?{checkpoint}:{}) });
}
/** The legacy public parser still rejects a completed/lost shift by default.
 * A saved defeat is only opened by the session reader, for its retry dialog. */
export function restore(text: string, allowDefeat=false): AlphaShift | undefined {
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
    const oldForts=obj(v.battle)&&v.battle.fortLayoutVersion!==FORT_REVISION;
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
      (v.lost && (!allowDefeat || v.lost!==true))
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
        const local=from>=3 && m.phase===3 ? PREVIOUS_FORT_SITES.filter(s=>{const p=oldFortCenter(s.id,from)!;return Math.hypot(p.x-m.x,p.y-m.y)<60;}).sort((a,b)=>{const p=oldFortCenter(a.id,from)!,q=oldFortCenter(b.id,from)!;return Math.hypot(p.x-m.x,p.y-m.y)-Math.hypot(q.x-m.x,q.y-m.y);})[0] : undefined;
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
    if (!Array.isArray(v.crew) || v.crew.length > 6) throw Error("crew");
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
      if(worker.job==="porter"&&(w.porterTarget==="wood"||w.porterTarget==="scrap"||w.porterTarget==="coal"))worker.porterTarget=w.porterTarget;
      worker.load = finite(w.load, 0, worker.job==="stoker"?(m.stokerBoost?B.stokerBoostCarry:B.stokerCarry):worker.job==="porter"?B.porterCarry:2)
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
        const mapped=oldForts&&typeof t.site==="string"?mergedFortId(t.site)??t.site:t.site;
        const site=sites.find(s=>s.id===mapped)?.id;
        const valid=site && (t.key==="repair"&&site==="train"&&Number.isInteger(t.part)&&finite(t.part,0,4)
          || t.key==="patch"&&(site==="defense"||!!fortById(site))&&t.part===-1
          || t.key==="rebuild"&&damageableStructureId(site)&&t.part===-1);
        if(valid&&finite(t.clock,0,1)&&typeof t.working==="boolean")
          worker.mechanicTask={site:site as Place,key:t.key as "repair"|"patch"|"rebuild",part:Number(t.part),clock:Number(t.clock),working:t.working};
        if(worker.mechanicTask&&legacy&&from>=3&&worker.mechanicTask.key==="patch"){
          const f=previousFortById(String(t.site));
          if(f){const old=oldFortCenter(f.id,from)!;if(Math.hypot(Number(w.x)-old.x,Number(w.y)-old.y)<82){
            worker.x=Number(w.x)+f.x-old.x;worker.y=Number(w.y)+f.y-old.y;
          }}
        }
      }
      return worker;
    });
    for(const job of Object.keys(roles))if(m.crew.filter(w=>w.job===job).length>(job==="mechanic"||job==="porter"?2:1))throw Error("crew duplicate");
    // The first train part can now be finished in phase II. Old saves have
    // no flag and retain their existing, possibly dormant, exact ledger.
    m.trainFrameBuilt=v.trainFrameBuilt===true&&(m.phase===3||(m.phase===2&&m.trainPrerequisites.crewReady));
    m.cookCart=v.cookCart===true&&m.phase===3&&m.crew.some(w=>w.job==="cook");
    const cook=m.crew.find(w=>w.job==="cook");
    if(cook){
      if(m.cookCart&&cook.mealLoad===undefined){cook.mealLoad=0;cook.returning=true;}
      if(m.cookCart){
        cook.cartReady=cook.cartReady===true||(cook.mealLoad??0)>0;
        // An old partially served trolley might already be walking back.
        // Keep its remaining meals and turn toward the waiting platform;
        // a trolley physically being loaded at the canteen stays there.
        if(cook.returning&&(cook.mealLoad??0)>0&&Math.hypot(cook.x-POINTS.canteen.x-10,cook.y-POINTS.canteen.y-10)>8)cook.returning=false;
      }
      else {delete cook.mealLoad;delete cook.cartReady;}
    }
    if (m.phase === 3) {
      if (!obj(v.battle)) return;
      let r = v.battle,
        b = new Battle();
      // Saves from earlier alpha builds did not have optional patrols.
      if (finite(r.inspectedWave, 0, Number.MAX_SAFE_INTEGER))
        b.inspectedWave = Number(r.inspectedWave);
      copy(b, r, [
        "boarding",
        "wave",
        "rest",
        "aliveTime",
        "integrity",
        "walls",
        "gates",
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
      if(b.boarding){
        // Old fixed-final-wave saves used the first 8 seconds after wave
        // six as the boarding alarm. Preserve any real remaining wait; once
        // wave seven had started, the passengers were already aboard.
        const elapsed=b.wave===6&&b.between&&b.rest<=B.boardingSec?B.boardingSec-Math.max(0,b.rest):B.boardingSec;
        b.boardingAt=finite(r.boardingAt,0,b.aliveTime)?Number(r.boardingAt):Math.max(0,b.aliveTime-elapsed);
      }
      if (
        !Array.isArray(r.monsters) ||
        r.monsters.length > 40 ||
        !finite(b.wave, 0, Number.MAX_SAFE_INTEGER) || !Number.isSafeInteger(b.wave) ||
        !finite(b.repair, 0, 5)
      )
        return;
      b.monsters = r.monsters.map((e) => {
        if (!obj(e)) throw Error("monster");
        const a = { id: 0, x: 0, y: 0, hp: 0, maxHp: 0, speed: 0 };
        copy(a, e, Object.keys(a));
        const original=typeof e.fort==="string"?e.fort:undefined;
        const site=fortById(oldForts?mergedFortId(original):original);
        // Missing target fields in older saves are intentional: a beast will
        // select one nearby living structure along its actual next approach.
        const target = {
          ...(damageableStructureId(e.structureTarget)&&m.hasBuilding(e.structureTarget)?{structureTarget:e.structureTarget}:{}),
          ...(typeof e.approachChecked==="boolean"?{approachChecked:e.approachChecked}:{}),
          ...(!legacy&&validEnemyEntryStep(a.id,e.entryStep)?{entryStep:e.entryStep}:{}),
          ...(typeof e.structureHandled==="boolean"?{structureHandled:e.structureHandled}:{}),
        };
        if(legacy && from>=3 && site && e.passed!==true){
          const prior=previousFortById(original)!;const p=oldFortCenter(prior.id,from)!;a.x+=prior.x-p.x;a.y+=prior.y-p.y;
          return {...a,...target,fort:site.id,passed:false};
        }else if(legacy){a.x+=POINTS.hall.x-old.hall.x;a.y+=POINTS.hall.y-old.hall.y;}
        // Enemies already past the old outer line might still be outside the
        // NEW compact defense. Route them to a real edge, without teleporting.
        if(legacy&&!insideFort(a.x,a.y))return {...a,...target,fort:nearestFort(a.x,a.y).id,passed:false};
        return site ? {...a,...target,fort:site.id,passed:e.passed===true} : {...a,...target,...(typeof e.passed==="boolean"?{passed:e.passed}: {})};
      });
      const refund=(wood:number,scrap:number,coins:number)=>{m.stock.wood+=wood;m.stock.scrap+=scrap;m.coins+=coins;};
      if(oldForts){
        // Convert old ownership exactly once. An intact or damaged pair becomes
        // one long wall; unmatched paid walls are returned at their actual price.
        // Legacy exceptional standalone upgrades had independent costs.
        const owned:Record<string,{wall:boolean;gate:boolean;hp:number;maxHp:number}>={};
        if(obj(r.forts)){
          for(const s of PREVIOUS_FORT_SITES){
            const f=r.forts[s.id];if(!obj(f))continue;
            const wall=f.wall===true&&s.kind==="wall",gate=f.gate===true&&s.kind==="gate";
            const tower=f.tower===true,guard=f.guard===true;
            if(tower)refund(2,3,12);if(guard)refund(0,0,12);
            const maxHp=(wall?95:0)+(gate?75:0),combined=maxHp+(tower?65:0);
            const hp=finite(f.hp,0,combined)?Number(f.hp):combined;
            owned[s.id]={wall,gate,maxHp,hp:combined?maxHp*hp/combined:0};
          }
        }else{
          const n=(k:string)=>finite(r[k],0,20)?Math.floor(Number(r[k])):0;
          refund(n("towers")*2,n("towers")*3,(n("towers")+n("guards"))*12);
          for(const kind of ["wall","gate"] as const){
            const count=n(kind==="wall"?"walls":"gates");
            PREVIOUS_FORT_SITES.filter(s=>s.kind===kind).slice(0,count).forEach(s=>owned[s.id]={wall:kind==="wall",gate:kind==="gate",hp:kind==="wall"?95:75,maxHp:kind==="wall"?95:75});
          }
        }
        b.walls=b.gates=0;
        const groups=FORT_GROUPS.map(group=>{
          const s=fortById(`fort-${group[0]}`)!;
          return {s,prior:group.map(i=>owned[`fort-${i}`]).filter(f=>f&&f[s.kind])};
        });
        // The 3-to-1 groups can fund a neighboring 1-to-1 old section.
        // This keeps a completely built legacy ring continuous with exactly
        // the same number of paid wall units and no free platform healing.
        const surplus=groups.flatMap(({s,prior})=>s.kind==="wall"?prior.splice(2):[]);
        const filled=groups.filter(({s,prior})=>s.kind==="wall"&&prior.length===1);
        for(const {prior} of filled){const extra=surplus.shift();if(extra)prior.push(extra);}
        for(const {s,prior} of groups){
          if(s.kind==="gate"&&prior.length){b.forts[s.id]={...blankFort(),gate:true,maxHp:GATE_HP,hp:prior[0].hp};b.gates++;}
          if(s.kind==="wall"){
            if(prior.length===2){
              const hp=prior[0].hp+prior[1].hp;
              b.forts[s.id]={...blankFort(),wall:true,maxHp:WALL_HP,hp};b.walls++;
            }else if(prior.length===1)refund(3,0,6);
          }
        }
        refund(3*surplus.length,0,6*surplus.length);
      }else if(obj(r.forts)){
        b.walls=b.gates=0;
        for(const s of FORT_SITES){
          const f=r.forts[s.id];if(!obj(f)||f[s.kind]!==true)continue;
          const local=blankFort();local[s.kind]=true;
          local.maxHp=local.wall?WALL_HP:GATE_HP;
          local.hp=finite(f.hp,0,local.maxHp)?Number(f.hp):local.maxHp;
          b.forts[s.id]=local;b.walls+=+local.wall;b.gates+=+local.gate;
        }
      }
      // The archer roster has no mortality state. Preserve every valid hired
      // actor independently of fortress records or damaged walls.
      b.archerTower=r.archerTower===true;
      if(b.archerTower&&Array.isArray(r.archers)){
        for(const a of r.archers.slice(0,ARCHER_CAP)){
          if(!obj(a)||a.id!==b.archers.length+1||!finite(a.x,WORLD.left,WORLD.right)||!finite(a.y,WORLD.top,WORLD.bottom)||!finite(a.cooldown,0,1))continue;
          b.archers.push({id:Number(a.id),x:Number(a.x),y:Number(a.y),cooldown:Number(a.cooldown),
            ...(finite(a.aimX,0,WORLD.width)&&finite(a.aimY,0,WORLD.height)?{aimX:Number(a.aimX),aimY:Number(a.aimY)}:{})});
        }
      }
      // Never heal the platform as a side-effect of the new wall layout.
      b.integrity=Math.min(b.maxHP,b.integrity);
      if(b.cart){
        const f=r.freight;
        if(obj(f)&&finite(f.x,WORLD.left,WORLD.right)&&finite(f.y,WORLD.top,WORLD.bottom)&&
          ["wood","scrap","store"].includes(String(f.stage))&&finite(f.wood,0,3)&&Number.isInteger(f.wood)&&
          finite(f.scrap,0,3)&&Number.isInteger(f.scrap)&&finite(f.wait,0,1)){
          const point={x:Number(f.x),y:Number(f.y)};
          const route=Array.isArray(f.route)?f.route.slice(0,36).filter(p=>obj(p)&&finite(p.x,WORLD.left,WORLD.right)&&finite(p.y,WORLD.top,WORLD.bottom)).map(p=>({x:Number(p.x),y:Number(p.y)})):[];
          if(freightWalkable(point)){
            const points=[point,...route];
            const safe=route.every((p,i)=>freightWalkable(p)&&freightSegmentClear(points[i],p));
            b.freight={...point,stage:f.stage as FreightWorker["stage"],wood:Number(f.wood),scrap:Number(f.scrap),wait:Number(f.wait),route:safe?route:[],
              ...(Number.isInteger(f.targetNode)&&finite(f.targetNode,0,1e7)?{targetNode:Number(f.targetNode)}:{})};
          }else b.freight={...hireFreight(),stage:f.stage as FreightWorker["stage"],wood:Number(f.wood),scrap:Number(f.scrap)};
        }else b.freight=migrateFreight(Math.max(0,Math.min(.999,b.cartPhase)));
      }
      if(obj(r.structures))for(const id of STRUCTURE_IDS){
        const hp=r.structures[id];if(m.hasBuilding(id)&&finite(hp,0,STRUCTURES[id].maxHp))b.structures[id]=Number(hp);
      }
      b.meleeClock=finite(r.meleeClock,0,1)?Number(r.meleeClock):0;
      b.failed=allowDefeat&&v.lost===true&&r.failed===true;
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
    ){
      m.toolLevels = {
        wood: Math.min(2,Number(v.toolLevels.wood)),
        coal: Math.min(2,Number(v.toolLevels.coal)),
      };
      m.coins+=54*(Number(v.toolLevels.wood===3)+Number(v.toolLevels.coal===3));
    }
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
      const refunded=new Set<string>();
      const refundOrder=(c:Record<string,unknown>,cost:{wood:number;scrap:number;coins:number})=>{
        const key=c.site+":"+c.key,r=c.remaining,total=cost.wood+cost.scrap+cost.coins;
        if(refunded.has(key)||!obj(r)||c.total!==total||!finite(c.progress,0,total))return;
        if(!(["wood","scrap","coins"] as const).every(k=>finite(r[k],0,cost[k])&&Number.isInteger(r[k])))return;
        if(c.progress!==total-Number(r.wood)-Number(r.scrap)-Number(r.coins))return;
        refunded.add(key);m.stock.wood+=cost.wood-Number(r.wood);m.stock.scrap+=cost.scrap-Number(r.scrap);m.coins+=cost.coins-Number(r.coins);
      };
      for (const c of v.construction.slice(0, 100)) {
        // A former damageable cart or an unhired crew building can no longer
        // have a repair order. Return only its verified prepaid materials.
        if(obj(c)&&c.key==="rebuild"&&(c.site==="yardCart"||damageableStructureId(c.site)&&!m.hasBuilding(c.site))){
          if(m.phase===3&&obj(c.remaining)&&(c.remaining.coal??0)===0)
            refundOrder(c,{wood:2,scrap:1,coins:0});
          continue;
        }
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
        if(obj(c)&&(c.site==="store"||c.site==="hall")&&(c.key==="pack"||c.key==="bottomless"))c.site="hall";
        if(obj(c)){
          // Backpack capacity was bought with 4 (older 8) coins per step.
          // Keep acquired levels; return only real prepaid coins once and
          // let the player deliberately start the new material recipe.
          if(c.key==="pack"&&c.site==="hall"&&m.pack<2&&!m.bottomless&&[4,8].includes(Number(c.total))){
            if(obj(c.remaining)&&(c.remaining.coal??0)===0)refundOrder(c,{wood:0,scrap:0,coins:Number(c.total)});
            continue;
          }
          // The first tool order used to be nine coins. A partly paid
          // obsolete order returns those actual coins once; don't convert
          // currencies or auto-start a different material purchase on reload.
          if((c.key==="axe"&&c.site==="wood"&&m.toolLevels.wood===0||c.key==="pick"&&c.site==="coal"&&m.toolLevels.coal===0)&&c.total===9){
            refundOrder(c,{wood:0,scrap:0,coins:9});continue;
          }
          // If someone tested the short-lived 5/4 resource-price preview,
          // credit its exact paid material toward the final larger price.
          const oldMaterial=c.key==="axe"&&c.site==="wood"&&m.toolLevels.wood===0&&c.total===5?"wood":c.key==="pick"&&c.site==="coal"&&m.toolLevels.coal===0&&c.total===4?"scrap":undefined;
          if(oldMaterial){
            const r=c.remaining,old=oldMaterial==="wood"?5:4,total=oldMaterial==="wood"?B.firstAxeWood:B.firstPickScrap;
            if(!obj(r)||!Number.isInteger(c.progress)||!finite(c.progress,0,old)||!Number.isInteger(r[oldMaterial])||r[oldMaterial]!==old-Number(c.progress)||r.coins!==0||r[oldMaterial==="wood"?"scrap":"wood"]!==0||(r.coal??0)!==0)continue;
            c.total=total;c.remaining={wood:oldMaterial==="wood"?total-Number(c.progress):0,scrap:oldMaterial==="scrap"?total-Number(c.progress):0,coins:0};
          }
          if((c.key==="axe"&&c.site==="wood"||c.key==="pick"&&c.site==="coal")&&c.total===54){
            refundOrder(c,{wood:0,scrap:0,coins:54});continue;
          }
          if(oldForts&&m.phase===3&&(c.site==="defense"||previousFortById(String(c.site)))){
            if(c.key==="tower"){refundOrder(c,{wood:2,scrap:3,coins:12});continue;}
            if(c.key==="guard"){refundOrder(c,{wood:0,scrap:0,coins:12});continue;}
            if(c.key==="wall"){refundOrder(c,{wood:3,scrap:0,coins:6});continue;}
            if(c.site==="defense"&&c.key==="gate"){
              const loc=FORT_SITES.find(s=>s.kind==="gate"&&!m.battle!.getFort(s.id).gate&&!m.construction.some(o=>o.site===s.id&&o.key==="gate"));
              if(loc)c.site=loc.id;else {refundOrder(c,{wood:2,scrap:1,coins:8});continue;}
            }
            if(previousFortById(String(c.site))){
              const target=mergedFortId(String(c.site))!;
              if(c.key==="patch"&&(!m.battle?.localRepairable(target)||m.orderAt(target,"patch"))){
                refundOrder(c,{wood:2,scrap:1,coins:0});continue;
              }
              c.site=target;
            }
          }
        }
        // Older phase-II saves could pay the first frame before hiring a
        // porter. Conserve the exact paid ledger while the depot is locked;
        // the model will not spend or complete it until all three hires.
        const dormantFrame=obj(c)&&m.phase===2&&!m.trainUnlocked&&!m.trainFrameBuilt&&c.site==="train"&&c.key==="repair";
        if (
          !obj(c) ||
          typeof c.key !== "string" ||
          typeof c.label !== "string" ||
          c.label.length > 100 ||
          !(dormantFrame||m.visible().some((s) => s.id === c.site)||(c.site==="hall"&&(c.key==="pack"||c.key==="bottomless"))||(m.phase===3&&c.site==="defense"&&c.key==="patch")) ||
          !obj(c.remaining) ||
          !finite(c.progress, 0, 1000) ||
          !finite(c.total, 1, 1000)
        )
          continue;
        const site = sites.find((s) => s.id === c.site)!;
        const cost = dormantFrame?partCost(0):m.costFor(c.key);
        const valid =
          dormantFrame||m.actions(site.id).some((a) => a.key === c.key) ||
          (c.key==="patch"&&m.phase===3&&(site.id==="defense"||!!(fortById(site.id)&&m.battle?.getFort(fortById(site.id)!.id).maxHp))) ||
          (c.key==="rebuild"&&m.phase===3&&damageableStructureId(site.id)) ||
          (c.key==="mechanic"&&site.id==="workshop"&&m.phase<3&&!m.crew.some(w=>w.job==="mechanic"));
        // Validate the exact historical recipe and each paid material. This
        // also handles a locked phase-II first frame: preserve its ledger
        // without starting defense on reload or hiring a porter for free.
        const trainPart=m.phase===2?0:m.battle?.repair;
        if(valid&&cost&&site.id==="train"&&c.key==="repair"&&trainPart!==undefined&&trainPart<trainParts.length&&!m.orderAt("train","repair")){
          const historical=[legacyPartCost(trainPart),previousPartCost(trainPart),expensivePartCost(trainPart)]
            .find(p=>c.total===units(p));
          const r=c.remaining;
          if(historical&&cost.coal!==undefined&&finite(r.wood,0,historical.wood)&&finite(r.scrap,0,historical.scrap)&&finite(r.coins,0,historical.coins)&&(historical.coal===undefined||finite(r.coal,0,historical.coal))&&PAYMENT_KEYS.every(k=>finite(r[k]??0,0,costAmount(historical,k))&&Number.isInteger(r[k]??0))&&
             c.progress===units(historical)-PAYMENT_KEYS.reduce((n,k)=>n+Number(r[k]??0),0)){
            // Keep genuine payments up to the new material requirements and
            // return only the excess to shared storage, exactly once. A
            // completed prior stage remains completed, and the coal reserve
            // is untouched except for the legitimate returned coal itself.
            const remaining={wood:cost.wood,scrap:cost.scrap,coal:cost.coal,coins:0};
            let progress=0;
            for(const k of ["wood","scrap","coal"] as const){
              const paid=costAmount(historical,k)-Number(r[k]??0),credit=Math.min(paid,remaining[k]);
              remaining[k]-=credit;progress+=credit;
              m.stock[k]+=paid-credit;
            }
            m.coins+=historical.coins-Number(r.coins??0);
            m.construction.push({site:"train",key:"repair",label:"Сборка: "+trainParts[trainPart],total:units(cost),progress,remaining,
              ...(typeof c.playerApproved==="boolean"?{playerApproved:c.playerApproved}:{}),
              ...(c.padOnly===true?{padOnly:true}:{})});
            continue;
          }
        }
        const repriced=c.key==="bottomless"&&!m.bottomless&&[80,150].includes(Number(c.total));
        if (
          !valid ||
          !cost ||
          (!repriced&&Number(c.total) !== units(cost)) ||
          m.construction.some((o) => o.site === site.id && o.key === c.key)
        )
          continue;
        let k = c.remaining;
        if (
          !finite(k.coins, 0, 1000) ||
          !finite(k.wood, 0, 1000) ||
          !finite(k.scrap, 0, 1000) || !finite(k.coal??0,0,1000) ||
          !PAYMENT_KEYS.every(key=>Number.isInteger(k[key]??0))
        )
          continue;
        const remaining = {
          coins: Number(k.coins),
          wood: Number(k.wood),
          scrap: Number(k.scrap),
          ...(cost.coal!==undefined?{coal:Number(k.coal??0)}:{}),
        };
        if (
          Number(c.progress) + units(remaining) !== Number(c.total) ||
          Number(k.coal??0)>costAmount(cost,"coal") ||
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
          label: c.key==="cart"?"Грузчик":c.key==="repair"&&site.id==="train"&&m.battle?"Сборка: "+trainParts[m.battle.repair]:c.label,
          progress: paid,
          total,
          remaining,
          ...(site.id==="defense"&&c.key==="patch"?{playerApproved:false}:typeof c.playerApproved==="boolean"?{playerApproved:c.playerApproved}:{}),
          ...(site.id==="train"&&c.key==="repair"&&c.padOnly===true?{padOnly:true}:{}),
        });
      }
    }
    const migratedPad=oldForts?m.purchasePadAt():undefined;
    if(migratedPad&&(fortById(migratedPad.site)||migratedPad.site==="archerTower")&&!m.orderAt(migratedPad.site,migratedPad.key))
      m.restoreUpgradeLatch(migratedPad.site+":"+migratedPad.key,true,true);
    else m.restoreUpgradeLatch(v.heldPad,v.padLatched,v.padCompleted,v.padStateVersion,v.heldPadX,v.heldPadY,v.heldPadRadius);
    // A legacy player already past the first admission must not be put
    // through a new beginner route. Resume real in-progress tutorial state.
    m.tutorialDone=v.tutorialDone===true||m.phase>1||(typeof v.tutorialDone!=="boolean"&&m.served>0);
    m.tutorialUpgradeAt=finite(v.tutorialUpgradeAt,0,m.age)?Number(v.tutorialUpgradeAt):-1;
    m.tutorialUpgradeBaseline=Number.isInteger(v.tutorialUpgradeBaseline)&&finite(v.tutorialUpgradeBaseline,0,12)?Number(v.tutorialUpgradeBaseline):-1;
    m.tutorialSwordDone=v.tutorialSwordDone===true||m.sword>0||(typeof v.tutorialSwordDone!=="boolean"&&m.phase===3&&((m.battle?.wave??0)>0||(m.battle?.repair??0)>0||m.served>B.unlockTrainGuests));
    if (typeof v.runId === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(v.runId))
      m.runId = v.runId;
    m.attemptStartAge=finite(v.attemptStartAge,0,m.age)?Number(v.attemptStartAge):0;
    m.lost=allowDefeat&&v.lost===true;
    if(!m.lost)m.say(
      legacy
        ? "Двор расширен. Прогресс сохранён."
        : "Продолжаем сохранённую смену.",
    );
    return m;
  } catch {
    return;
  }
}
function checkpointBelongs(m:AlphaShift, c?:PhaseCheckpoint):c is PhaseCheckpoint {
  return !!c&&c.phase===m.phase&&c.runId===m.runId&&
    (c.kind==="entry"||c.kind==="legacy")&&typeof c.snapshot==="string"&&
    c.snapshot.length>0&&c.snapshot.length<MAX_SNAPSHOT;
}
/** Capture only a completed action/tick at the first stable frame of a phase.
 * Calling this later in the same phase never replaces the original checkpoint. */
export function capturePhaseCheckpoint(m:AlphaShift, previous?:PhaseCheckpoint, kind:PhaseCheckpointKind="entry"):PhaseCheckpoint|undefined {
  if(checkpointBelongs(m,previous))return previous;
  if(m.lost||m.done||![1,2,3].includes(m.phase))return;
  const snapshot=serialize(m);
  if(snapshot.length>=MAX_SNAPSHOT)return;
  return Object.freeze({phase:m.phase as 1|2|3,kind,runId:m.runId,snapshot});
}
function validateCheckpoint(m:AlphaShift,raw:unknown):PhaseCheckpoint|undefined {
  if(!obj(raw)||!checkpointBelongs(m,raw as unknown as PhaseCheckpoint))return;
  const c=raw as unknown as PhaseCheckpoint,entry=restore(c.snapshot);
  if(!entry||entry.phase!==m.phase||entry.age>m.age)return;
  return Object.freeze({phase:c.phase,kind:c.kind,runId:c.runId,snapshot:c.snapshot});
}
/** A replay never adds stock, heals, skips waves, or copies gear from the
 * failed attempt. Only its independent ID/analytics origin changes. */
export function repeatPhase(m:AlphaShift, checkpoint?:PhaseCheckpoint):ShiftSession|undefined {
  if(!m.lost||m.done)return;
  const c=validateCheckpoint(m,checkpoint);
  if(!c)return;
  const shift=restore(c.snapshot);
  if(!shift)return;
  shift.runId=new AlphaShift().runId;
  shift.attemptStartAge=shift.age;
  shift.say("Повтор фазы "+shift.phase+" · контрольная точка восстановлена.");
  return {shift,checkpoint:Object.freeze({...c,runId:shift.runId})};
}
/** Checkpoint and active/failed game are in one envelope: no split-key race.
 * A pre-checkpoint active save gets a conservative baseline at the exact
 * restored state, not a manufactured phase opening or refunded upgrades. */
export function restoreSession(text:string):ShiftSession|undefined {
  if(!text||text.length>=MAX_SESSION)return;
  try {
    const raw:unknown=JSON.parse(text);
    if(!obj(raw))return;
    const shift=restore(text,true);
    if(!shift)return;
    const checkpoint=validateCheckpoint(shift,raw.checkpoint)??
      (!shift.lost?capturePhaseCheckpoint(shift,undefined,shift.phase===1&&shift.age===0?"entry":"legacy"):undefined);
    return {shift,checkpoint};
  }catch{return;}
}
export function readShiftSession():ShiftSession|undefined {
  try {
    const text=localStorage.getItem(KEY);
    return text?restoreSession(text):undefined;
  }catch{return;}
}
export function readShift() {
  return readShiftSession()?.shift;
}
export function persist(m:AlphaShift,checkpoint?:PhaseCheckpoint) {
  try {
    // Victory closes the campaign; a defeat deliberately survives reload so
    // the player may choose replay or the course's full restart.
    if(m.done)localStorage.removeItem(KEY);
    else localStorage.setItem(KEY,serialize(m,checkpoint));
    if(typeof window!=="undefined")window.dispatchEvent(new Event("station:saved"));
  } catch {
    /* Private mode / storage quota: game remains playable. */
  }
}
export function clearShift() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
