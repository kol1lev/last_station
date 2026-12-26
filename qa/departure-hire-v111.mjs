import assert from "node:assert/strict";
import {AlphaShift} from "../src/game/alpha.ts";
import {Battle} from "../src/game/battle.ts";
import {HireFeedbackFeed,hireRoster} from "../src/game/hire-feedback.ts";
import {departureButtonRect} from "../src/game/world-markers.ts";
import {POINTS,SPAWN} from "../src/game/layout.ts";
import {serialize,restore} from "../src/game/save.ts";
const fresh=(phase=2)=>{const m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,coins:1000,served:24,passengers:[],queue:0,stock:{wood:500,scrap:500,coal:500},bag:{wood:500,scrap:500,coal:500},stoveBuild:{wood:2,scrap:1}});if(phase===3){m.battle=new Battle();m.battle.repair=1;m.battle.rest=1000;m.battle.integrity=m.battle.maxHP;}return m;};
const step=m=>m.tick(.05,0,0),at=(m,p)=>Object.assign(m,{x:p.x,y:p.y});
let m=fresh(),feed=new HireFeedbackFeed();feed.reset(m);assert(!feed.observe(m));const messages=[];
const tick=()=>{step(m);const event=feed.observe(m);if(event)messages.push(event.text);};
function pay(key,kind,expected){
 const before=hireRoster(m)[kind],pad=m.pads.find(p=>p.key===key);assert(pad,key);at(m,SPAWN);tick();at(m,pad);
 m.purchase(key);
 for(let i=0;i<150&&hireRoster(m)[kind]===before;i++)step(m);
 assert.equal(hireRoster(m)[kind],before+1,key);
 // A same-frame passenger notice must not erase the completed hire.
 m.say("Пассажир в тепле · +6 жетонов");
 const event=feed.observe(m);if(event)messages.push(event.text);
 at(m,SPAWN);for(let i=0;i<45;i++)tick();
 assert.equal(messages.at(-1),expected);assert.equal(messages.filter(s=>s===expected).length,hireRoster(m)[kind]);
}
pay("stoker","stoker","+Кочегар");pay("cook","cook","+Повар");pay("porter","porter","+Носильщик");pay("porter2","porter","+Носильщик");
m.phase=3;m.battle=new Battle();m.battle.repair=1;m.battle.rest=1000;m.battle.integrity=m.battle.maxHP;m.battle.archerTower=true;
pay("mechanic","mechanic","+Ремонтник");pay("mechanic2","mechanic","+Ремонтник");pay("archer","archer","+Лучник");pay("archer","archer","+Лучник");pay("archer","archer","+Лучник");pay("cart","freight","+Грузчик");
assert.deepEqual(messages,["+Кочегар","+Повар","+Носильщик","+Носильщик","+Ремонтник","+Ремонтник","+Лучник","+Лучник","+Лучник","+Грузчик"]);
m=restore(serialize(m));feed.reset(m);assert(!feed.observe(m));for(let i=0;i<45;i++)assert(!feed.observe(m));
const failed=fresh();failed.coins=0;feed.reset(failed);at(failed,failed.pads.find(p=>p.key==="stoker"));for(let i=0;i<60;i++){step(failed);assert(!feed.observe(failed));}assert.equal(hireRoster(failed).stoker,0);
console.log("PASS actual completed ten hires, same-frame other notice, second hires, failed payment and restored roster never replay");
for(const [w,h] of [[320,568],[390,844],[844,390],[1280,800]])for(const z of [.65,1,1.5,2]){
 const anchor={x:POINTS.train.x,y:410},view={left:anchor.x-w/(2*z),top:anchor.y-h/(2*z)};
 const a=departureButtonRect(anchor,view,z,w,h);
 assert(a.visible);assert.equal(a.w,174);assert.equal(a.h,w>h&&h<=490?53:56);
 assert(Math.abs(view.left+(a.x+a.w/2)/z-anchor.x)<1e-7);
 assert(Math.abs(view.top+(a.y+a.h/2)/z-anchor.y)<1e-7);
 const q=departureButtonRect(anchor,{left:view.left+12,top:view.top+7},z,w,h);
 assert(Math.abs(q.x-a.x+12*z)<1e-7);assert(Math.abs(q.y-a.y+7*z)<1e-7);
 assert(!departureButtonRect(anchor,{left:view.left+1000,top:view.top},z,w,h).visible);
}
m=fresh(3);m.battle.repair=5;m.battle.beginBoarding();at(m,POINTS.train);
assert(!m.actionsForPlayer().some(a=>a.key==="depart"));m.purchase("depart");assert.equal(m.battle.departure,-1);
m.battle.aliveTime=m.battle.boardingAt+8;at(m,SPAWN);assert(m.battle.embarkable&&!m.actionsForPlayer().some(a=>a.key==="depart"));
m.purchase("depart");assert.equal(m.battle.departure,-1);
at(m,{x:POINTS.train.x,y:POINTS.train.y+1});assert(m.actionsForPlayer().some(a=>a.key==="depart"));m.purchase("depart");assert.equal(m.battle.departure,0);
console.log("PASS fixed roof projection at four viewports; boarding gate and actual station proximity, remote action cannot depart");
