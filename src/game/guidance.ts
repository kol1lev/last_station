import type { AlphaShift as Shift } from "./alpha.ts";
import { B } from "./balance.ts";
import { sites, source, type Place } from "./core.ts";
import { POINTS,SERVICE_APPROACHES } from "./layout.ts";
import { harvestRadius } from "./harvest.ts";
import { isUpgrade } from "./upgrades.ts";
import { aimNear, fuelGoal, hallGoal, paymentGoal, resourceGoal, stoveGoal, tutorialGoal, type TutorialGoal, type TutorialPoint } from "./tutorial.ts";
const distance=(a:TutorialPoint,b:TutorialPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
/** The automatic train arrow has fulfilled its purpose when the frame
 * is ready. Voluntary navigation and objective text remain available. */
export function showGuideArrow(m:Shift):boolean{
  return !(m.phase===2&&m.trainFrameBuilt);
}
export type AutomaticGuide=TutorialGoal&{arrowScale?:number;quiet?:boolean};
/** Once the development crew are hired, visually point to the real depot
 * square whether or not the player carries all the necessary materials.
 * Keep the optional manual supply route and its objective text independent. */
export function automaticGuideGoal(m:Shift,fallback=guidanceGoal(m)):AutomaticGuide|undefined{
  if(!showGuideArrow(m))return;
  if(m.phase===2&&m.trainUnlocked){
    const pad=m.pads.find(p=>p.site==="train"&&p.key==="repair");
    if(!pad)return;
    const point={x:pad.x,y:pad.y},quiet=(m.orderAt("train","repair")?.progress??0)>0;
    return {stage:"train",site:"train",point,destination:point,action:pad.key,title:"Рама поезда",rows:[],hint:"Собери первую часть",reach:pad.radius,
      strength:quiet?.66:1,arrowScale:quiet?.6:1,quiet};
  }
  return fallback;
}
/** Actual objective drives HUD wording and route CTA. */
export function guidanceGoal(m:Shift):TutorialGoal{
  const lesson=tutorialGoal(m);if(lesson)return lesson;
  const siteGoal=(site:Place,title:string,hint:string,action?:string):TutorialGoal=>{
    const p=action?m.pads.find(p=>p.site===site&&p.key===action):undefined;
    const point=p?{x:p.x,y:p.y}:site==="hall"||site==="stove"?SERVICE_APPROACHES[site]:sites.find(s=>s.id===site)!;
    return{stage:"objective",site,point,destination:point,action:p?.key,title,rows:[],hint,reach:p?.radius??B.reach-6,strength:.86};
  };
  const b=m.battle;
  // Manual boarding and departure remain manual at the single physical tile.
  if(b?.embarkable)return siteGoal("train","Поезд","Отправление","depart");
  if(b?.canBoard)return siteGoal("train","Поезд","Начинается посадка");
  if(!m.fixed){const wood=m.stoveBuild.wood+m.bag.wood,metal=m.stoveBuild.scrap+m.bag.scrap;
    if(wood<2)return resourceGoal(m,"wood","objective",wood,2);
    if(metal<1)return resourceGoal(m,"scrap","objective",metal,1);
    return stoveGoal("repair","Печь",[],"Почини печь");
  }
  if(!m.fuelled||m.heat<34)return fuelGoal(m);
  if(m.phase===1||m.phase===2)return hallGoal(m,"hall","Вокзал",[],"На перрон");
  if(b){
    if(b.departure>=0)return siteGoal("train","Поезд","Отправление");
    if(b.boarding)return hallGoal(m,"objective","Вокзал",[],"Защити перрон");
    if(b.integrity<45){
      if(!m.crew.some(w=>w.job==="mechanic")){const g=paymentGoal(m,"workshop","mechanic","objective","Механик","К мастерской");if(g)return g;}
      return hallGoal(m,"objective","Вокзал",[],"Защити перрон");
    }
    if(!b.archerTower||!b.archers.length){
      const key=b.archerTower?"archer":"archerTower",title=b.archerTower?"Лучник":"Башня лучников";
      const g=paymentGoal(m,"archerTower",key,"objective",title,b.archerTower?"Найми лучника":"Построй башню");if(g)return g;
    }
    if(b.repair<5){const g=paymentGoal(m,"train","repair","objective","Поезд","Собери часть поезда");if(g)return g;}
    if(m.inspection)return siteGoal(m.inspection,stopLabel(m.inspection),"Осмотри линию");
  }
  return hallGoal(m,"objective","Вокзал",[],"На перрон");
}
export function targetFor(m:Shift):Place{return guidanceGoal(m).site;}
export function stopLabel(place:Place){return sites.find(s=>s.id===place)!.name;}
// Identity is semantic, not a transient resource-node ID or destination.
// Another live node for the same step may re-aim; a different instruction
// cancels instead of unexpectedly walking into the next paid upgrade.
export const routeIdentity=(g:TutorialGoal)=>[g.stage,g.site,g.action??"",g.title].join(":");
export function advanceGuidedDestination(m:Shift,identity:string){const goal=guidanceGoal(m);return routeIdentity(goal)===identity?{...goal.destination}:undefined;}
/** Clicked pad art, including its visible raised icon, resolves by exact
 * physical tile and nearest visual hit, never by the first matching site. */
export function isPurchasePadVisible(m:Shift,p:{site:Place;key:string;x:number;y:number;radius:number},lesson=m.phase===1?tutorialGoal(m):undefined){
  return m.phase!==1||["axe","pick","pack","bottomless"].includes(p.key)||distance(m,p)<p.radius+20||
    (lesson?.action===p.key&&lesson.site===p.site)||!!m.orderAt(p.site,p.key);
}
export function clickedPad(m:Shift,p:TutorialPoint){
  const lesson=m.phase===1?tutorialGoal(m):undefined;
  return m.pads.filter(pad=>isPurchasePadVisible(m,pad,lesson)).map(pad=>({pad,score:Math.min(distance(p,pad),isUpgrade(pad.key)?distance(p,{x:pad.x,y:pad.y-28}):Infinity)}))
    .filter(({pad,score})=>score<(isUpgrade(pad.key)?pad.radius+5:pad.radius+6))
    .sort((a,b)=>a.score-b.score||a.pad.site.localeCompare(b.pad.site))[0]?.pad;
}
/** Click on actual live tree, ore, or conserved pile. Ground sprite bounds
 * are intentionally tighter than the old generic 100px rectangle. */
export function clickedResource(m:Shift,p:TutorialPoint){
 const candidates=[
   ...m.drops.filter(d=>d.count>0&&distance(p,{x:d.x,y:d.y-8})<25).map(d=>({resource:d.resource,point:d,dropId:d.id,reach:62+m.toolLevelFor(d.resource)*9,score:distance(p,{x:d.x,y:d.y-8})*.65})),
   ...m.nodes.filter(n=>Math.abs(n.x-p.x)<(n.resource==="wood"?32:29)&&p.y>=n.y-(n.resource==="wood"&&n.hp>0?80:39)&&p.y<=n.y+17)
     .map(n=>({resource:n.resource,point:n,nodeId:n.id,reach:harvestRadius(m.toolLevelFor(n.resource)),score:distance(p,n)<20?distance(p,n)*.2:Math.hypot(n.x-p.x,n.y-(n.resource==="wood"&&n.hp>0?37:17)-p.y)})),
 ];
 const c=candidates.sort((a,b)=>a.score-b.score)[0];
 return c?{...c,destination:aimNear(m,c.point,c.reach)}:undefined;
}
/** Map chooses a real gathering node or safe service approach. An explicit
 * click on a building does not automatically purchase a different action. */
export function manualDestination(m:Shift,id:Place){
 if(source(id))return resourceGoal(m,id,"objective",0,1).destination;
 if(id==="hall"||id==="stove")return{...SERVICE_APPROACHES[id]};
 // A damaged non-service building click leads to its real actionable
 // repair square. Hall/stove ground clicks still accept people or fuel;
 // their explicit repair icon/recipe uses the exact repair square instead.
 const repair=m.pads.find(p=>p.site===id&&(p.key==="rebuild"||p.key==="patch"));
 if(repair)return{x:repair.x,y:repair.y};
 const p=m.visible().find(s=>s.id===id);return p?{x:p.x,y:p.y}:undefined;
}
