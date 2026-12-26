import assert from "node:assert/strict";
import { AlphaShift } from "../src/game/alpha.ts";
import { CoreShift } from "../src/game/core.ts";
import { POINTS,v4Points } from "../src/game/layout.ts";
import { B } from "../src/game/balance.ts";
import { hire } from "../src/game/crew.ts";
import { serialize,restore } from "../src/game/save.ts";
const tick=(m,t)=>{for(let i=0;i<Math.ceil(t*20);i++)m.tick(.05,0,0)};
const at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
const ore=()=>new AlphaShift().nodes.filter(n=>n.resource==="scrap");
assert.equal(ore().length,26);
assert(ore().every(n=>n.id>=600&&Math.hypot(n.x-POINTS.scrap.x,n.y-POINTS.scrap.y)<200));
let m=new AlphaShift();
at(m,v4Points.scrap);tick(m,3);assert.equal(m.bag.scrap,0);
at(m,POINTS.scrap);tick(m,1);assert(m.bag.scrap>0);
m.bag.scrap=m.capacityFor("scrap");const oldDrops=m.drops.reduce((sum,d)=>sum+(d.resource==="scrap"?d.count:0),0);tick(m,2);
assert(m.drops.reduce((sum,d)=>sum+(d.resource==="scrap"?d.count:0),0)>oldDrops);
m.toolLevels.coal=2;assert.equal(m.capacityFor("scrap"),m.capacityFor("coal"));
assert.equal(restore(serialize(m)).drops.filter(d=>d.resource==="scrap").length,m.drops.filter(d=>d.resource==="scrap").length);
const old=JSON.parse(serialize(new AlphaShift()));old.state.layoutVersion=4;
const coal=old.state.nodes.find(n=>n.id===473);coal.hp=0;coal.regrow=7;
old.state.drops=[{id:473,resource:"coal",x:1850,y:640,count:73}];
const moved=restore(JSON.stringify(old));assert(moved);
const same=moved.nodes.find(n=>n.id===473);assert.deepEqual([same.resource,same.hp,same.regrow],["coal",0,7]);
assert.deepEqual([moved.drops[0].resource,moved.drops[0].count,moved.drops[0].x,moved.drops[0].y],["coal",73,same.x+12,same.y+9]);
let porter=new AlphaShift();porter.phase=2;porter.fixed=porter.fuelled=true;porter.heat=95;const w=hire("porter");w.trips=1;w.wait=0;at(w,{x:POINTS.scrap.x+10,y:POINTS.scrap.y+10});porter.crew=[w];const hp=porter.nodes.filter(n=>n.resource==="scrap").reduce((a,n)=>a+n.hp,0);
tick(porter,.05);assert(w.load>0&&w.cargo==="scrap");for(let i=0;i<30&&!w.returning;i++)tick(porter,.05);assert(w.returning&&w.load<=4);
assert.equal(hp-porter.nodes.filter(n=>n.resource==="scrap").reduce((a,n)=>a+n.hp,0),w.load);
const f=new CoreShift();f.fixed=f.fuelled=true;f.heat=30;f.bag.coal=100;at(f,POINTS.stove);tick(f,1);
assert.equal(100-f.bag.coal,11);assert(f.heat>95);
const oldEquivalent=Math.ceil((100-30)/18);assert.equal(oldEquivalent,4);
const stock=new AlphaShift();stock.phase=2;stock.fixed=stock.fuelled=true;stock.heat=100;stock.stock.coal=8;const s=hire("stoker");s.fuelSource="store";s.wait=0;at(s,{x:POINTS.store.x+10,y:POINTS.store.y+10});stock.crew=[s];tick(stock,.05);assert.equal(s.load,6);assert.equal(stock.stock.coal,2);const loaded=restore(serialize(stock));assert.equal(loaded.crew[0].load,6);
at(loaded.crew[0],{x:POINTS.stove.x+10,y:POINTS.stove.y+10});loaded.crew[0].wait=0;tick(loaded,.5);assert.equal(loaded.crew[0].load,6,"no coal burnt at almost-full heat");loaded.heat=78;tick(loaded,1);assert.equal(loaded.crew[0].load,3);assert(loaded.heat>94);
for(const phase of [1,2])for(const paid of [0,17,50,51,80,120,149]){
 const a=new AlphaShift();a.phase=phase;a.pack=2;a.coins=10;a.heat=95;
 const save=JSON.parse(serialize(a));save.state.layoutVersion=4;
 save.state.construction=[{site:"store",key:"bottomless",label:"Рюкзак",progress:paid,total:150,remaining:{wood:0,scrap:0,coins:150-paid}}];
 let b=restore(JSON.stringify(save));assert(b);const order=b.orderAt("hall","bottomless");
 assert.deepEqual([b.coins,order.progress,order.total,order.remaining.coins,b.bottomless],[10+Math.max(0,paid-50),Math.min(50,paid),50,50-Math.min(50,paid),false]);
 const money=b.coins;b=restore(serialize(b));assert.equal(b.coins,money);
 if(paid>=50){
   const p=b.pads.find(p=>p.key==="bottomless");at(b,p);tick(b,.5);assert(!b.bottomless);tick(b,.6);assert(b.bottomless);assert.equal(b.coins,money);
 }
}
console.log("PASS actual metal ore/porter, coal ID migration, 11 vs 4 coal cold refill, stock-first stoker and no waste, repriced 50-coin backpack refunds and hold");
