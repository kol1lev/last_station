import { writeFileSync, mkdirSync } from "node:fs";
import { serialize } from "../src/game/save.ts";
import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { POINTS, WORLD } from "../src/game/layout.ts";
import { isUpgrade } from "../src/game/upgrades.ts";
import { sites } from "../src/game/core.ts";
import { partCost } from "../src/game/battle.ts";
import { StationMetrics } from "../src/analytics.ts";
const m = new AlphaShift(),
  events = [],
  meter = new StationMetrics((e) => events.push(e));
meter.begin(m, false);
function tick(dt, dx, dy) {
  m.tick(dt, dx, dy);
  meter.observe(m);
}
function wait(n) {
  for (let f = 0; f < n * 20; f++) tick(0.05, 0, 0);
}
function purchase(key) {
  if(isUpgrade(key)){const p=m.pads.find(p=>p.key===key); if(p){visit(p);wait(.95);}}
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
  let raw = typeof id==="string"?sites.find((i)=>i.id===id):id;
  const t=typeof id==="string"?raw:{x:Math.max(WORLD.left,Math.min(WORLD.right,raw.x)),y:Math.max(WORLD.top,Math.min(WORLD.bottom,raw.y))};
  if(typeof id==="string")assert(m.visible().includes(t), "visible " + id);
  for (
    let k = 0;
    k < 500 && Math.hypot(m.x - t.x, m.y - t.y) > 4 && !m.done && !m.lost;
    k++
  )
    tick(
      0.05,
      (t.x - m.x) / Math.max(7.25, Math.hypot(t.x - m.x, t.y - m.y)),
      (t.y - m.y) / Math.max(7.25, Math.hypot(t.x - m.x, t.y - m.y)),
    );
  wait(sec);
}
function refuel(target=79){
  for(let i=0;i<6&&!m.lost&&m.heat<target;i++){visit("coal",1.7);visit("stove",.6);}
}
function fundTrain(){
 const b=m.battle;if(!b||b.repair>=5)return;
 let due=m.orderAt("train","repair")?.remaining??partCost(b.repair);
 const spare=(k)=>m.stock[k]-(k==="coal"?Math.min(6,m.stock.coal):0);
 // Collect missing materials physically, even when a single large part exceeds
 // a finite bag. Each visit can fund a genuine partial order.
 for(const k of ["coal","wood","scrap"]){
   const needed=Math.max(0,(due[k]??0)-spare(k));
   if(needed>m.bag[k]&&m.bag[k]<m.capacityFor(k)){
     visit(k);const target=Math.min(needed,m.capacityFor(k));
     for(let n=0;n<25&&m.bag[k]<target&&!m.lost;n++)wait(.2);
     break;
   }
 }
 if(m.heat<40)refuel(85);
 if(m.lost||b.repair>=5)return;
 due=m.orderAt("train","repair")?.remaining??partCost(b.repair);
 if(!["wood","scrap","coal"].some(k=>(due[k]??0)>0&&m.bag[k]+spare(k)>0)){wait(.7);return;}
 const p=m.pads.find(p=>p.site==="train"&&p.key==="repair");if(!p)return;
 visit(p);wait(.95);
 const before=b.repair;let stagnant=0,last=-1;
 for(let i=0;i<80&&!m.lost&&b.repair===before;i++){
   const progress=m.orderAt("train","repair")?.progress??-1;
   if(progress===last)stagnant++;else stagnant=0;last=progress;
   if(stagnant>=8)break;
   wait(.12);
 }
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
serveUntil(()=>m.coins>=14);
visit("canteen");
purchase("cook");
serveUntil(()=>m.served>=14&&m.coins>=18);
assert.equal(m.crew.length,3);
visit("train");
purchase("dispatch");
assert.equal(m.phase, 3);
const shots = new Set();
function capture(name) {
  let dir = process.env.STATION_FIXTURES;
  if (!dir || shots.has(name)) return;
  shots.add(name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + "/" + name + ".json", serialize(m));
}
const phase3time = Math.round(m.age);
visit("archerTower");
purchase("archerTower");
visit("archerTower");
purchase("archer");
visit("fort-4");
purchase("wall");
visit("workshop");
purchase("sword");
assert(m.battle.archerTower&&m.battle.archers.length);
let built = [];
for (let j = 0; j < 2200 && !m.done && !m.lost; j++) {
  const b = m.battle;
  if (b.wave >= 2 && b.monsters.length >= 3) capture("defense");
  if (b.boarding && b.departure<0) capture("boarding");
  if (b.departure >= 0) {wait(1);continue;}
  if(m.heat<55&&(!b.monsters.length||m.heat<35)){refuel(88);continue;}
  // The larger map and real flowing queue require a sensible fuel reserve.
  // All three improvements below are paid from actual passenger earnings.
  if(b.archers.length>=2&&!b.monsters.length){
    if(m.pack<2&&m.coins>=m.costFor("pack").coins){purchase("pack");continue;}
    if(m.toolLevels.coal<2&&m.coins>=m.costFor("pick").coins){purchase("pick");continue;}
    if(!m.bottomless&&m.pack===2&&m.coins>=50){purchase("bottomless");continue;}
    if(!m.stokerBoost&&m.coins>=m.costFor("stokerBoost").coins){purchase("stokerBoost");continue;}
  }
  if(!b.monsters.length&&!m.crew.some(w=>w.job==="mechanic")&&m.coins>=18){visit("workshop");purchase("mechanic");}
  // Platform maintenance is exclusively the hired mechanic's physical job.
  if (b.integrity < 45 && !m.crew.some(w=>w.job==="mechanic") && m.coins>=18) {
    visit("workshop");purchase("mechanic");
  }
  if(b.archers.length<3&&!b.monsters.length&&m.coins>=12){
    visit("archerTower");purchase("archer");
  }
  if(b.archers.length>=2&&!b.monsters.length&&m.crew.filter(w=>w.job==="mechanic").length===1&&m.coins>=30){visit("workshop");purchase("mechanic2");}
  if (m.sword<3&&!b.monsters.length&&m.coins>=m.costFor("sword").coins){purchase("sword");}
  if (!b.cart && !b.monsters.length && m.stock.wood >= 3 && m.stock.scrap >= 2 && m.coins >= 14) {
    visit("yardCart");
    purchase("cart");
  }
  if (b.gates < 1 && !b.monsters.length && m.stock.wood >= 2 && m.coins >= 8) {
    visit("fort-3");
    purchase("gate");
  }
  if (b.repair < 5 && !b.monsters.length) {
    const preceding=b.repair;fundTrain();if(b.repair!==preceding)built.push([Math.round(m.age),b.repair]);
  }
  if (m.inspection && !b.monsters.length) {
    visit(m.inspection);
    purchase("inspect");
  }
  if (b.canBoard) {
    visit("train");
    purchase("board");
  }
  if (b.embarkable) {
    visit("train");
    capture("ready");
    purchase("depart");
    continue;
  }
  if (b.monsters.length) {
    const target=b.monsters.slice().sort((a,c)=>Math.hypot(a.x-POINTS.hall.x,a.y-(POINTS.hall.y+30))-Math.hypot(c.x-POINTS.hall.x,c.y-(POINTS.hall.y+30)))[0];
    if(Math.hypot(target.x-POINTS.hall.x,target.y-(POINTS.hall.y+30))<155)visit({x:target.x,y:target.y});
    else visit("hall");
    wait(.7);

  } else if (b.repair < 5 && m.bag.wood + m.bag.scrap < 2 * m.capacity) {
    visit("siding", 1.5);
  } else if (b.repair < 5) {
    visit("store");
    purchase("deposit");
  }
  wait(1);
}
console.log(
  JSON.stringify({
    phase3time,
    elapsed: Math.round(m.age),
    status: m.outcome,
    won: m.battle?.won,
    wave: m.battle?.wave,
    integrity: Math.ceil(m.battle?.integrity || 0),
    crew: m.crew.length,
    served: m.served,
    built,
    cartTrips: m.battle?.cartTrips,
  }),
);
assert(m.done && !m.lost && m.battle.won);
assert(m.battle.wave >= 1 && m.battle.repair === 5 && m.battle.boarding);
assert(m.age >= phase3time && m.age <= 1500, "full perimeter alpha length: " + m.age);

assert.equal(events.filter((e) => e.event === "wave_cleared").length, m.battle.clearedWaves);
assert.equal(m.crew.filter(w=>w.job==="mechanic").length,2);
assert.equal(events.filter((e) => e.event === "worker_hired").length, 5);
assert.equal(events.filter((e) => e.event === "phase_enter").length, 2);
assert.equal(events.filter((e) => e.event === "run_start").length, 1);
assert.equal(events.filter((e) => e.event === "run_end").length, 1);
assert.equal(events.at(-1).properties.reason, "evacuated");
assert.equal(new Set(events.map((e) => e.event)).size, 8);
console.log(
  "Full route produced all 8 event types, actual cleared-wave count, five hires and one completed attempt.",
);
