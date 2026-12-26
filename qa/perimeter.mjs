import assert from 'node:assert/strict';
import { AlphaShift } from '../src/game/alpha.ts';
import { Battle,blueprints } from '../src/game/battle.ts';
import { isUpgrade } from '../src/game/upgrades.ts';
import { sites } from '../src/game/core.ts';
import { POINTS,WORLD } from '../src/game/layout.ts';
import { FORT_SITES } from '../src/game/perimeter.ts';
import { serialize,restore } from '../src/game/save.ts';
const fortIds=FORT_SITES.map(s=>s.id);
function fresh(phase=3){let m=new AlphaShift();m.phase=phase;m.fixed=m.fuelled=true;m.stoveBuild={wood:2,scrap:1};m.heat=100;m.served=phase===1?0:15;m.queue=0;m.passengers=[];m.clock=0;m.bag={wood:500,coal:50,scrap:500};m.stock={wood:150,scrap:150,coal:100};m.coins=10000;if(phase===3){m.battle=new Battle();m.battle.rest=1000;}return m;}
const tick=(m,sec)=>{for(let i=0;i<sec*20;i++)m.tick(.05,0,0)};
function goto(m,site){const p=typeof site==='string'?sites.find(s=>s.id===site):site;assert(p);Object.assign(m,{x:p.x,y:p.y});return p;}
function buy(m,s,key){m.heat=100;goto(m,s);assert(m.actions(s.id??s).some(a=>a.key===key),JSON.stringify({site:s,key,actions:m.actions(s.id??s)}));const p=m.costFor(key);let a=m.bag.wood+m.stock.wood,b=m.bag.scrap+m.stock.scrap,c=m.coins;
 if(isUpgrade(key)){tick(m,.1);goto(m,m.pads.find(p=>p.key===key));m.purchase(key);for(let i=0;i<100&&!m.orderAt(s.id??s,key);i++)m.tick(.05,0,0);}
 else m.purchase(key);assert(m.orderAt(s.id??s,key)||!p);
 // Observe exactly one completed purchase. With immediate resource-only
 // repeats, a fixed wait could legitimately begin the next upgrade.
 const order=m.orderAt(s.id??s,key);
 for(let i=0;i<180&&m.orderAt(s.id??s,key)===order&&order;i++)m.tick(.05,0,0);
 assert(!m.orderAt(s.id??s,key),'unfinished '+key);if(p){assert.equal(c-m.coins,p.coins);assert.equal(a-(m.bag.wood+m.stock.wood),p.wood);assert.equal(b-(m.bag.scrap+m.stock.scrap),p.scrap)}return p;}
function eqsave(m){const n=restore(serialize(m));assert(n);assert.equal(n.bottomless,m.bottomless);assert.equal(n.sword,m.sword);assert.deepEqual(n.bag,m.bag);if(m.battle){assert.deepEqual(n.battle.forts,m.battle.forts);assert.equal(n.battle.walls,m.battle.walls);assert.equal(n.battle.gates,m.battle.gates)}return n;}

assert.equal(fortIds.length,new Set(fortIds).size);
assert(fortIds.length>=12);
const sx=FORT_SITES.map(s=>s.x),sy=FORT_SITES.map(s=>s.y),bbox=[Math.min(...sx),Math.max(...sx),Math.min(...sy),Math.max(...sy)];
assert(bbox[1]-bbox[0]<.25*WORLD.width&&bbox[3]-bbox[2]<.3*WORLD.height,'compact defense should surround only station');
assert(bbox[0]<POINTS.hall.x&&bbox[1]>POINTS.hall.x&&bbox[2]<POINTS.hall.y&&bbox[3]>POINTS.hall.y);
console.log('bounding box',bbox,'world',WORLD.width,WORLD.height);
const a=fresh(),p1=FORT_SITES.find(s=>a.actions(s.id).some(q=>q.key==='wall')),p2=FORT_SITES.find(s=>a.actions(s.id).some(q=>q.key==='gate'));assert(p1&&p2);
assert(!a.actions('defense').some(q=>['wall','gate','tower','guard'].includes(q.key)),'remote defenses remain purchasable');
goto(a,'defense');a.purchase('wall');a.purchase('gate');assert(!a.construction.length);
goto(a,p1);a.y+=26;goto(a,p2);a.y+=26;
const before=JSON.stringify(a.battle.forts);goto(a,p1);const w0=a.battle.walls;buy(a,p1,'wall');assert.equal(a.battle.walls,w0+1);assert(!a.actions(p1.id).some(x=>x.key==='wall'));assert(a.actions(FORT_SITES.find(s=>s.id!==p1.id&&a.actions(s.id).some(q=>q.key==='wall')).id).some(q=>q.key==='wall'));assert.notEqual(before,JSON.stringify(a.battle.forts));
const beforeWall=a.battle.walls;goto(a,p1);a.purchase('wall');tick(a,.4);assert.equal(a.battle.walls,beforeWall);
buy(a,p2,'gate');buy(a,'archerTower','archerTower');buy(a,'archerTower','archer');eqsave(a);
console.log('LOCAL',p1.id,a.battle.forts[p1.id],p2.id,a.battle.forts[p2.id]);
let partial=fresh();goto(partial,p1);partial.purchase('wall');tick(partial,.21);let order=partial.orderAt(p1.id,'wall');assert(order&&order.progress>0);partial=eqsave(partial);assert.deepEqual(partial.orderAt(p1.id,'wall').remaining,{coins:order.remaining.coins,wood:order.remaining.wood,scrap:order.remaining.scrap});goto(partial,p2);tick(partial,.6);assert.deepEqual(partial.orderAt(p1.id,'wall').remaining,{coins:order.remaining.coins,wood:order.remaining.wood,scrap:order.remaining.scrap});goto(partial,p1);tick(partial,3);assert(partial.battle.walls>=1);
let g=fresh(2);g.pack=2;goto(g,'workshop');let cost=buy(g,'workshop','sword');assert.equal(g.sword,1);console.log('sword purchase',cost);goto(g,'hall');g.pack=0;buy(g,'hall','pack');buy(g,'hall','pack');let packCost=buy(g,'hall','bottomless');assert(g.bottomless);assert(!g.actions('hall').some(x=>x.key==='bottomless'));console.log('bag price',packCost);
for(const k of ['wood','coal','scrap'])assert(g.capacityFor(k)===Infinity,'finite cap for '+k);
g.bag={wood:1e6,coal:1e6,scrap:1e6};let n=eqsave(g);assert.deepEqual(n.bag,g.bag);for(const k of ['wood','coal','scrap']){const q=n.bag[k];goto(n,k);tick(n,3);assert(n.bag[k]>q,'collection stopped '+k)}
function combat(sword,count,dist,hp=30){const m=fresh();m.sword=sword;Object.assign(m,{x:500,y:750});Object.assign(m.battle,{rest:1000,wave:1,monsters:Array.from({length:count},(_,i)=>({id:i+10,x:m.x+Math.cos(i*Math.PI*2/count)*dist,y:m.y+Math.sin(i*Math.PI*2/count)*dist,hp,maxHp:hp,speed:0}))});return m;}
const far=combat(3,1,250),f0=far.battle.monsters[0].hp;tick(far,3);assert.equal(far.battle.monsters[0].hp,f0,'offscreen melee');
const melee=combat(0,1,20,14);let start=melee.battle.monsters[0].hp;tick(melee,1.1);assert(!melee.battle.monsters.length||melee.battle.monsters[0].hp<start);tick(melee,6);assert.equal(melee.battle.monsters.length,0);
const plain=combat(0,3,24,42),sword=combat(1,3,24,42);tick(plain,2);tick(sword,2);const left=m=>m.battle.monsters.reduce((a,b)=>a+b.hp,0);assert(left(sword)<left(plain),'orbit upgrade must improve damage');console.log('2s hp after raw and sword',left(plain),left(sword));
for(const p of FORT_SITES){assert(!a.actions(p.id).some(x=>x.key==="tower"||x.key==="guard"));if(a.actions(p.id).some(o=>o.key==="wall"||o.key==="gate"))buy(a,p,p.kind);}
console.log('PASS independent perimeter, localized purchases, partial save, swords, bag and combat');
// Attack against the perimeter itself, not decorative remote bonuses.
let wall=fresh();buy(wall,p1,'wall');let wb=wall.battle;goto(wall,'stove');let l=wb.getFort(p1.id),hp0=l.hp;let crit={id:123,x:p1.x,y:p1.y-20,hp:50,maxHp:50,speed:30,fort:p1.id,passed:false};wb.monsters=[crit];tick(wall,1.5);assert(l.hp<hp0&&l.hp>0&&!crit.passed&&crit.y<=p1.y+1);console.log('perimeter attacker stopped and damaged local wall',hp0,l.hp);wb.monsters=[];l.hp=20;const oldGlobal=wb.integrity;buy(wall,p1,'patch');assert(l.hp===80);assert.equal(wb.integrity,oldGlobal);eqsave(wall);
const distant=fresh();buy(distant,'archerTower','archerTower');buy(distant,'archerTower','archer');goto(distant,'hall');const archer=distant.battle.archers[0];
const farBeast={id:2,x:2000,y:1200,hp:100,maxHp:100,speed:0,passed:true};distant.battle.monsters=[farBeast];tick(distant,2);assert.equal(farBeast.hp,100,'remote archer hit');
const nearBeast={id:3,x:archer.x+50,y:archer.y,hp:50,maxHp:50,speed:0,passed:true};distant.battle.monsters=[nearBeast];tick(distant,2);assert(nearBeast.hp<35,'near archer ineffective');
const huge=fresh(2);huge.bottomless=true;huge.bag={wood:9999999999,coal:9999999999,scrap:9999999999};eqsave(huge);
console.log('PASS local barrier damage & repair, no remote tower hits, legacy migration, large saved bag.');
