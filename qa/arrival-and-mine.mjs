import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {B} from "../src/game/balance.ts";
import {POINTS,PASSENGER_ARRIVAL} from "../src/game/layout.ts";
import {createNodes} from "../src/game/harvest.ts";
import {serialize,restore} from "../src/game/save.ts";
const dt=.05,tick=(m,t)=>{for(let i=0;i<Math.round(t/dt);i++)m.tick(dt,0,0)};
function warm(phase=3){
 const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,served:phase===1?0:14,stoveBuild:{wood:2,scrap:1}});
 if(phase===3){m.battle=new Battle();m.battle.rest=1000;}return m;
}
let m=warm();
assert(m.passengers.every(p=>p.state==="arrive"));assert(m.passengers.every(p=>p.x<POINTS.hall.x));assert.equal(m.queue,2);assert.equal(m.admission.slots,0);assert(!m.serve());
let checked=false,minGap=Infinity,approachSaved=false;
for(let i=0;i<160&&m.passengers.filter(p=>p.state==="wait").length<2;i++){
 const prev=new Map(m.passengers.map(p=>[p.id,{...p}]));tick(m,dt);
 for(const p of m.passengers){
  const q=prev.get(p.id);if(!q)continue;
  assert(Math.hypot(p.x-q.x,p.y-q.y)<=B.passengerSpeed*dt+1e-6);
  if(p.state==="arrive"){
   assert(p.arrivalStep>=q.arrivalStep);
   if(p.arrivalStep<PASSENGER_ARRIVAL.length)assert(!m.passengers.find(v=>v.id===p.id&&v.state==="wait"));
  }
 }
 const first=m.passengers.find(p=>p.id===1),second=m.passengers.find(p=>p.id===2);
 if(first&&second)minGap=Math.min(minGap,Math.hypot(first.x-second.x,first.y-second.y));
 assert.equal(m.admission.slots,m.passengers.filter(p=>p.state==="wait").length);
 if(second?.approachStep!==undefined&&!approachSaved){const raw={...second};m=restore(serialize(m));assert.deepEqual(m.passengers.find(p=>p.id===2),raw);approachSaved=true;}
 if(!checked&&m.passengers[0].arrivalStep>=2){
  const old=m.passengers.map(p=>({...p}));m=restore(serialize(m));assert(m);assert.deepEqual(m.passengers,old);checked=true;
 }
}
assert(checked&&approachSaved&&m.passengers.slice(0,2).every(p=>p.state==="wait"));assert(minGap>=24,"incoming queue overlap");
let before=m.coins;assert(m.serve());assert.equal(m.coins-before,B.passengerPay);
let second=m.passengers[1];const x0=second.x,y0=second.y;tick(m,dt);
assert.equal(second.arrivalStep,PASSENGER_ARRIVAL.length);
assert(Math.hypot(second.x-x0,second.y-y0)<=B.passengerSpeed*dt+1e-6);
assert(Math.hypot(second.x-POINTS.hall.x,second.y-POINTS.hall.y)<70);
for(const phase of [1,2,3]){
 const a=warm(phase);a.queue=0;a.passengers=[];a.clock=0;
 tick(a,a.arrivalSec-.1);assert.equal(a.queue,0);tick(a,.15);assert.equal(a.queue,1);
 assert.equal(a.passengers.length,1);const p=a.passengers[0];
 assert.equal(p.state,"arrive");assert(p.x>=PASSENGER_ARRIVAL[0].x&&p.x<PASSENGER_ARRIVAL[0].x+11);
 assert(!a.admission.ready);
}
const legacy=JSON.parse(serialize(warm()));legacy.state.queue=1;legacy.state.passengers=[{id:7,x:1370,y:580,state:"arrive"}];
let old=restore(JSON.stringify(legacy));assert(old);const guest=old.passengers[0];assert.equal(guest.arrivalStep,PASSENGER_ARRIVAL.length);
assert.deepEqual([guest.x,guest.y],[1370,580]);tick(old,dt);
assert(guest.x<1370&&guest.y>580&&guest.arrivalStep===PASSENGER_ARRIVAL.length);
const cap=warm();tick(cap,76);assert.equal(cap.queue,B.maxQueue);assert(!cap.lost&&cap.passengers.length<=25);
console.log("PASS first and later guests physically walk west-road waypoints, no early admission, smooth queue shift, phase intervals/max, active route save and legacy approach");

// Full rendered silhouette envelope, not just the centre/ground shadow.
// Sample the actual audited spur curves, ties and two rail strokes at <.5px.
const ore=createNodes().filter(n=>n.resource==="scrap");assert.equal(ore.length,26);assert.equal(new Set(ore.map(n=>n.id)).size,26);
let clearance=Infinity;
function pointClear(x,y,r){
 for(const n of ore){
   const dx=Math.max(0,n.x-36-x,x-n.x-36);
   const dy=Math.max(0,n.y-44-y,y-n.y-5);
   clearance=Math.min(clearance,Math.hypot(dx,dy)-r);
 }
}
function quad(a,b,c,r){for(let i=0;i<=400;i++){let t=i/400,u=1-t;pointClear(u*u*a[0]+2*u*t*b[0]+t*t*c[0],u*u*a[1]+2*u*t*b[1]+t*t*c[1],r)}}
quad([1850,563],[1854,600],[1859,634],10.5);quad([1859,634],[1866,655],[1908,672],10.5);
for(const dx of [-5,5]){quad([1850+dx,563],[1854+dx,600],[1859+dx,634],1.5);quad([1859+dx,634],[1866+dx,655],[1908+dx,672],1.5)}
for(let j=0;j<9;j++){const y=576+j*9,x=1851+(y-570)*.12+Math.max(0,y-635)*.62;for(let k=0;k<=50;k++)pointClear(x-8+16*k/50,y+k/50,1.3)}
assert(clearance>=4,"full ore sprites intersect railway envelope: gap "+clearance);
assert(Math.min(...ore.map(n=>Math.hypot(n.x-POINTS.scrap.x,n.y-POINTS.scrap.y)))<=52);
const oldOre=JSON.parse(serialize(warm()));let node=oldOre.state.nodes.find(n=>n.id===607);node.hp=0;node.regrow=7;
oldOre.state.drops=[{id:607,resource:"scrap",count:40,x:1881+12,y:619+9}];
const moved=restore(JSON.stringify(oldOre));const actual=moved.nodes.find(n=>n.id===607);
assert.equal(actual.hp,0);assert.equal(actual.regrow,7);
assert.deepEqual([moved.drops[0].count,moved.drops[0].x,moved.drops[0].y],[40,actual.x+12,actual.y+9]);
console.log("PASS all 26 ore IDs and prior drops/health; sampled full sprite vs rail envelope minimum gap",clearance.toFixed(2));
