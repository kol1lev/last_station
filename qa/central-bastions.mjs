import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle,ARCHER_CAP,ARCHER_RANGE,blueprints} from "../src/game/battle.ts";
import {FORT_SITES,PREVIOUS_FORT_SITES,FORT_GROUPS,FORT_REVISION,fortById,fortContact,nearestFort,WALL_HP} from "../src/game/perimeter.ts";
import {serialize,restore} from "../src/game/save.ts";
import {ARCHER_TOWER} from "../src/game/layout.ts";
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
const tick=(m,t)=>{for(let i=0;i<Math.round(t/.05);i++)m.tick(.05,0,0)};
const fresh=(phase=3)=>{const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,coins:1000,served:14,queue:0,passengers:[],stock:{wood:100,scrap:100,coal:100},stoveBuild:{wood:2,scrap:1}});if(phase===3){m.battle=new Battle();m.battle.rest=1000;}return m;};
assert.equal(FORT_SITES.length,12);
for(const side of ["north","east","south","west"]){
 const local=FORT_SITES.filter(s=>s.side===side);assert.equal(local.filter(s=>s.kind==="wall").length,2);assert.equal(local.filter(s=>s.kind==="gate").length,1);
 for(let i=1;i<local.length;i++){const a=local[i-1],b=local[i],p=a.axis==="x"?"x":"y";assert.equal(a[p]+a.span/2,b[p]-b.span/2);}
}
for(const s of FORT_SITES){const m=fresh();assert.deepEqual(m.actions(s.id).map(a=>a.key),[s.kind]);m.battle.build(s.kind,s.id);assert.equal(m.battle.getFort(s.id).maxHp,s.kind==="wall"?190:75);assert(!m.actions(s.id).some(a=>["tower","guard"].includes(a.key)));m.battle.build("tower",s.id);assert(!m.battle.getFort(s.id).tower);}
for(const phase of [1,2]){const m=fresh(phase);assert(!m.visible().some(s=>s.id==="archerTower"));assert(!m.pads.some(p=>p.site==="archerTower"));}
let m=fresh(),p=m.pads.find(p=>p.key==="archerTower");at(m,p);m.purchase("archerTower");tick(m,.55);assert.equal(m.coins,1000);assert(!m.orderAt("archerTower","archerTower"));
for(let i=0;i<100&&!m.battle.archerTower;i++)tick(m,.05);
assert(m.battle.archerTower);assert.equal(m.stock.wood,96);assert.equal(m.stock.scrap,96);assert.equal(m.coins,988);assert.equal(m.battle.archers.length,0);
tick(m,.6);assert.equal(m.battle.archers.length,0);m=restore(serialize(m));tick(m,.6);assert.equal(m.coins,988);
for(let i=0;i<ARCHER_CAP;i++){
  for(let j=0;j<120&&m.battle.archers.length===i;j++)tick(m,.05);assert.equal(m.battle.archers.length,i+1);
  if(i<ARCHER_CAP-1){const money=m.coins;tick(m,.6);assert.equal(m.coins,money);}
}
assert.equal(m.coins,952);assert(!m.actions("archerTower").some(a=>a.key==="archer"));
at(m,{x:2100,y:1400});tick(m,5);const pos=m.battle.archers.map(a=>[a.x,a.y]);assert.equal(new Set(pos.map(v=>v.join(","))).size,3);
assert.deepEqual(restore(serialize(m)).battle.archers,m.battle.archers);
const archer=m.battle.archers[0],far={id:4,x:2250,y:1450,hp:60,maxHp:60,speed:0,passed:true},near={id:5,x:archer.x+100,y:archer.y,hp:60,maxHp:60,speed:0,passed:true};m.battle.monsters=[far,near];tick(m,2);assert.equal(far.hp,60);assert(near.hp<60);
const old=JSON.parse(serialize(fresh()));delete old.state.battle.fortLayoutVersion;
old.state.battle.forts={};for(const s of PREVIOUS_FORT_SITES){const hp=s.kind==="wall"?95:75;old.state.battle.forts[s.id]={wall:s.kind==="wall",gate:s.kind==="gate",tower:s.id==="fort-2",guard:s.id==="fort-2",hp:s.id==="fort-2"?80:hp,maxHp:hp+(s.id==="fort-2"?65:0)};}
old.state.toolLevels={wood:3,coal:2};old.state.construction=[{site:"coal",key:"pick",label:"Кирки",progress:21,total:54,remaining:{coins:33,wood:0,scrap:0}},{site:"fort-7",key:"tower",label:"Башня",progress:3,total:17,remaining:{wood:0,scrap:2,coins:12}}];
let q=restore(JSON.stringify(old));assert(q);assert.equal(q.battle.walls,8);assert.equal(q.battle.gates,4);assert.equal(q.battle.maxHP,608);assert.equal(q.battle.getFort("fort-0").maxHp,WALL_HP);assert(q.battle.getFort("fort-0").hp<=WALL_HP);
assert.equal(q.coins,1000+24+54+21);assert.equal(q.stock.wood,104);assert.equal(q.stock.scrap,104);assert.equal(q.toolLevels.wood,2);assert.equal(q.toolLevels.coal,2);assert(!q.construction.length);
const r=restore(serialize(q));assert.equal(r.coins,q.coins);assert.deepEqual(r.stock,q.stock);assert.deepEqual(r.battle.forts,q.battle.forts);
console.log("PASS twelve continuous wall/gate plots, no upgrades, tower/3 hires/physical local arrows, full legacy ring and exact one-time refunds");
