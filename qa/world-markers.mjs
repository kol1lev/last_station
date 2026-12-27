import assert from 'node:assert/strict';
import {AlphaShift} from '../src/game/alpha.ts';
import {Battle} from '../src/game/battle.ts';
import {hire} from '../src/game/crew.ts';
import {isUpgrade} from '../src/game/upgrades.ts';
import {isPurchasePadVisible,clickedPad} from '../src/game/guidance.ts';
import {tutorialGoal,paymentGoal,hallGoal,stoveGoal} from '../src/game/tutorial.ts';
import {padFootprint,diamondFootprint,serviceFoundation,goalServiceSite,destinationServiceSite,goalPurchasePad,endpointPad,approachArrow,guideBearing,guideArrowShape,clearGuidePrices,admissionBadgeRect,ADMISSION_ANCHOR} from '../src/game/world-markers.ts';
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,[a,b]);
let m=new AlphaShift();
for(const key of ['axe','pick','pack']){
 const p=m.pads.find(q=>q.key===key);assert(p&&isPurchasePadVisible(m,p));assert.equal(clickedPad(m,{x:p.x,y:p.y-28}).key,key);
}
for(const phase of [1,2,3]){
 m=Object.assign(new AlphaShift(),{phase,fixed:true,fuelled:true,heat:100,served:30,coins:500,stock:{wood:500,scrap:500,coal:500},crew:[]});
 if(phase===3)m.battle=new Battle();
 for(const p of m.pads){
  const [l,t,r,b]=padFootprint(p);near((l.x+r.x)/2,p.x);near((t.y+b.y)/2,p.y);
  near(r.x-p.x,p.radius*(isUpgrade(p.key)?1.28:1.3));near(b.y-p.y,p.radius*(isUpgrade(p.key)?.7:.65));
  const expanded=padFootprint(p,5);near(expanded[2].x-r.x,5);near(expanded[3].y-b.y,5);assert.equal(endpointPad(m.pads,p)?.key,p.key);
  Object.assign(m,{x:p.x,y:p.y}); // payment guidance chooses the closest physical entrance.
  const goal=paymentGoal(m,p.site,p.key,'objective','test','test');
  if(goal?.action){assert.equal(goalPurchasePad(m.pads,goal)?.key,p.key);assert.deepEqual(goal.point,{x:p.x,y:p.y});}
 }
}
for(const [w,h] of [[320,568],[390,844],[844,390],[1280,800]])for(const z of [.65,1,1.5,2.2]){
 const left=ADMISSION_ANCHOR.x-w/(2*z),top=ADMISSION_ANCHOR.y-h/(2*z);
 for(const lesson of [false,true]){
  const r=admissionBadgeRect({left,top},z,w,h,lesson);assert(r.visible);
  near((r.x+r.w/2)/z+left,ADMISSION_ANCHOR.x);near((r.y+r.h)/z+top,ADMISSION_ANCHOR.y);
  const moved=admissionBadgeRect({left:left+13,top:top-9},z,w,h,lesson);
  near(moved.x-r.x,-13*z);near(moved.y-r.y,9*z);
  assert(!admissionBadgeRect({left:left+2000,top},z,w,h,lesson).visible);
 }
 for(const dir of [0,Math.PI/6,Math.PI/2,Math.PI,Math.PI*1.7])for(const length of [50,400,2000]){
  const p={x:100,y:100},target={x:p.x+length*Math.cos(dir),y:p.y+length*Math.sin(dir)};
  const b=guideBearing(p,target),pts=guideArrowShape(p,b,z);
  const f=pts.map(q=>((q.x-p.x)*b.ux+(q.y-p.y)*b.uy)*z);
  const s=pts.map(q=>((q.x-p.x)*b.nx+(q.y-p.y)*b.ny)*z);
  near(f[0],18);near(Math.max(...f)-Math.min(...f),36);near(Math.max(...s)-Math.min(...s),28);
 }
}
// The entire arrow, not just its center, must avoid the pack price strip.
const prices=[{x:1144,y:735,width:80,height:20}];
assert(!clearGuidePrices({x:1217,y:739},1.875,prices));
assert(!clearGuidePrices({x:1230,y:745},1.875,prices));
assert(clearGuidePrices({x:1240,y:780},1.875,prices));
console.log('PASS clear arrow footprint around actual price strip');
console.log('PASS shared exact pad outlines/visible early upgrades, fixed world admission anchors through camera/orientation and one normalized 36×28 screen-pixel arrow for all bearings/distances');

// Exact stone tops are the same projected polygons generated into yard.svg,
// not the navigation approach or the former small selected work diamond.
assert.deepEqual(diamondFootprint(serviceFoundation("hall")),[{x:1153,y:675},{x:1260,y:635},{x:1367,y:675},{x:1260,y:715}]);
assert.deepEqual(diamondFootprint(serviceFoundation("stove")),[{x:1297,y:781},{x:1367,y:751},{x:1437,y:781},{x:1367,y:811}]);
for(const goal of [hallGoal(m,"hall","Перрон",[],"Стой рядом"),hallGoal(m,"earn-cook","Повар",[],"Монеты"),stoveGoal("repair","Печь",[],"Ремонт"),stoveGoal("fuel","Печь",[],"Уголь")]){
 const site=goalServiceSite(goal);assert(site);
 const p=goal.destination;assert.deepEqual(p,site==="hall"?{x:1260,y:726}:{x:1359,y:819});
 assert.equal(destinationServiceSite(p),site);assert.notDeepEqual({x:serviceFoundation(site).x,y:serviceFoundation(site).y},p);
 assert.deepEqual({x:serviceFoundation(site).x,y:serviceFoundation(site).y},site==="hall"?{x:1260,y:675}:{x:1367,y:781});
}
console.log("PASS actual service foundation geometry and separate unchanged navigation approach");

// Follow the actual *drawn tip* for 8 headings and 4 camera zooms. Service
// approach points deliberately differ from the center of the highlighted tile.
for(const z of [.65,1,1.875,2.2])for(const scale of [1,.6])for(const diamond of [false,true]){
 const target={x:600,y:500,w:diamond?70:30,h:diamond?35:10};
 for(let angle=0;angle<Math.PI*2;angle+=Math.PI/4){
  const dx=Math.cos(angle),dy=Math.sin(angle),goal={point:{x:600,y:diamond?540:497},reach:diamond?26:52};
  let faded=false,last;
  for(let dist=320;dist>=0;dist-=1){
   const actor={x:target.x-dx*dist,y:target.y-dy*dist},a=approachArrow(actor,goal,target,diamond,z,scale);
   if(!a){faded=true;continue;}assert(!faded,'no reappearance on approach');
   const pts=guideArrowShape(a.center,a.bearing,z/scale),tip=pts[0],tail={x:(pts[3].x+pts[4].x)/2,y:(pts[3].y+pts[4].y)/2};
   const ray=guideBearing(tail,tip);near((target.x-tip.x)*ray.uy-(target.y-tip.y)*ray.ux,0);
   assert((target.x-tip.x)*ray.ux+(target.y-tip.y)*ray.uy>0,'tip never reverses/passes target');
   const x=(tip.x-target.x)/target.w,y=(tip.y-target.y)/target.h;
   assert(diamond?Math.abs(x)+Math.abs(y)>1:Math.hypot(x,y)>1,'tip stays outside highlight');
   if(last){assert(Math.hypot(a.center.x-last.center.x,a.center.y-last.center.y)<1.001,'no slot jump');assert(a.fade<=last.fade+1e-8);}
   last=a;
  }
  assert(last&&faded);assert(!approachArrow(goal.point,goal,target,diamond,z,scale));
 }
}
console.log('PASS true tip intersects ring center, smooth approach, no overshoot or reversal, arrival ring only');
