import type { AlphaShift } from "./alpha.ts";
import { B } from "./balance.ts";
import { POINTS,SERVICE_APPROACHES } from "./layout.ts";
import { harvestRadius, type HarvestResource } from "./harvest.ts";
import type { Place } from "./core.ts";
import { roles } from "./crew.ts";
export type TutorialStage="wood"|"metal"|"repair"|"coal"|"fuel"|"hall"|"upgrade"|"cook"|"stoker"|"porter"|"earn-cook"|"earn-stoker"|"earn-porter"|"sword"|"earn-sword"|"train"|"objective";
export type TutorialPoint={x:number;y:number};
export type TutorialGoal={stage:TutorialStage;site:Place;point:TutorialPoint;destination:TutorialPoint;nodeId?:number;dropId?:number;action?:string;title:string;rows:{icon:string;current:number;needed:number}[];hint:string;reach:number;strength:number};
const UPGRADE_SECONDS=60;
const clamp01=(n:number)=>Math.max(0,Math.min(1,n));
const distance=(m:TutorialPoint,p:TutorialPoint)=>Math.hypot(m.x-p.x,m.y-p.y);
const HALL_APPROACH=SERVICE_APPROACHES.hall;
const STOVE_APPROACH=SERVICE_APPROACHES.stove;
export function aimNear(m:TutorialPoint,p:TutorialPoint,reach:number):TutorialPoint{
  const d=distance(m,p);if(d<reach-8)return{x:m.x,y:m.y};
  const stand=Math.min(32,reach*.65,d);
  return{x:p.x+(m.x-p.x)/Math.max(1,d)*stand,y:p.y+(m.y-p.y)/Math.max(1,d)*stand};
}
const row=(icon:string,current:number,needed:number)=>({icon,current:Math.max(0,icon==="fire"||icon==="coin"?current:Math.min(current,needed)),needed});
/** Select a real, currently harvestable target or conserved loose resource.
 * No centre-point approximation, dead trees or fictitious pickups. */
export function resourceGoal(m:AlphaShift,resource:HarvestResource,stage:TutorialStage,have:number,need:number):TutorialGoal{
  const icon=resource==="wood"?"logs":resource==="scrap"?"metal":"coal";
  let point:TutorialPoint=POINTS[resource],nodeId:number|undefined,dropId:number|undefined,best=Infinity,reach=harvestRadius(m.toolLevelFor(resource));
  for(const n of m.nodes){
    if(n.resource!==resource||n.hp<=0)continue;
    const d=distance(m,n);if(d<best-1e-8||(Math.abs(d-best)<1e-8&&n.id<(nodeId??Infinity))){best=d;point={x:n.x,y:n.y};nodeId=n.id;dropId=undefined;}
  }
  for(const p of m.drops){
    if(p.resource!==resource||p.count<=0)continue;
    const d=distance(m,p);if(d<best-1e-8){best=d;point={x:p.x,y:p.y};nodeId=undefined;dropId=p.id;reach=62+m.toolLevelFor(resource)*9;}
  }
  let recovering=false;
  if(!Number.isFinite(best)){
    const n=m.nodes.filter(n=>n.resource===resource).sort((a,b)=>distance(m,a)-distance(m,b)||a.id-b.id)[0];
    if(n){point={x:n.x,y:n.y};nodeId=n.id;recovering=true;}
  }
  const title=resource==="wood"?"Доски":resource==="scrap"?"Металл":"Уголь";
  const far=resource==="wood"?"К дереву":resource==="scrap"?"К руде":"К углю";
  return {stage,site:resource,point,destination:aimNear(m,point,reach),nodeId,dropId,title,rows:[row(icon,have,need)],hint:recovering?"Жди восстановления":dropId!==undefined?"Подбери":distance(m,point)<reach-3?"Стой рядом":far,reach,strength:1};
}
export function hallGoal(m:AlphaShift,stage:TutorialStage,title:string,rows:TutorialGoal["rows"],hint:string):TutorialGoal{
  return {stage,site:"hall",point:HALL_APPROACH,destination:HALL_APPROACH,title,rows,hint,reach:26,strength:1};
}
export function stoveGoal(stage:TutorialStage,title:string,rows:TutorialGoal["rows"],hint:string):TutorialGoal{
  return {stage,site:"stove",point:STOVE_APPROACH,destination:STOVE_APPROACH,title,rows,hint,reach:26,strength:1};
}
export function fuelGoal(m:AlphaShift):TutorialGoal{
  // At least one real coal starts the furnace; replenish a useful reserve
  // without inventing a cost or demanding more than the current bag can hold.
  const need=Math.max(1,Math.min(m.capacityFor("coal"),Math.ceil((34-m.heat)/B.coalHeat)));
  if(m.bag.coal>0)return stoveGoal("fuel","Печь",[row("coal",m.bag.coal,need)],"Подложи уголь");
  return resourceGoal(m,"coal","coal",m.bag.coal,need);
}
export function paymentGoal(m:AlphaShift,site:Place,key:string,stage:TutorialStage,title:string,hint:string):TutorialGoal|undefined{
  const pad=m.pads.filter(p=>p.site===site&&p.key===key).sort((a,b)=>distance(m,a)-distance(m,b))[0],cost=m.costFor(key);
  if(!pad||!cost)return;
  const remaining=m.orderAt(site,key)?.remaining??cost;
  const available=(k:"wood"|"scrap"|"coal"|"coins")=>k==="coins"?m.coins:m.bag[k]+(k==="coal"?Math.max(0,m.stock.coal-B.trainCoalReserve):m.stock[k]);
  const keys=[["wood","logs"],["scrap","metal"],["coal","coal"],["coins","coin"]] as const;
  const rows=keys.filter(([k])=>(cost[k]??0)>0).map(([k,icon])=>row(icon,(cost[k]??0)-(remaining[k]??0)+available(k),cost[k]??0));
  const missing=keys.find(([k])=>(remaining[k]??0)>available(k));
  if(missing){
    const [k]=missing;
    if(k==="coins")return hallGoal(m,stage,title,rows,"Монеты с работяг");
    if(m.bag[k]>=m.capacityFor(k)){
      // Before the warehouse opens, use the paid tile itself to free the
      // relevant pocket. This is genuine partial payment, never an overflow.
      if(!m.visible().some(s=>s.id==="store")){
        const point={x:pad.x,y:pad.y};return{stage,site,point,destination:point,action:key,title,rows,hint:"Внеси материалы",reach:pad.radius,strength:1};
      }
      const point=POINTS.store;return{stage,site:"store",point,destination:point,title,rows,hint:"Разгрузи рюкзак",reach:B.reach-5,strength:1};
    }
    const goal=resourceGoal(m,k,stage,available(k),remaining[k]??0);
    return {...goal,title,rows};
  }
  const point={x:pad.x,y:pad.y};return {stage,site,point,destination:point,action:key,title,rows,hint,reach:pad.radius,strength:1};
}
const upgradeCount=(m:AlphaShift)=>m.pack+Number(m.bottomless)+m.toolLevels.wood+m.toolLevels.coal+m.sword;
function availableUpgrade(m:AlphaShift){
  return m.pads.filter(p=>["pack","axe","pick","sword"].includes(p.key)).map(p=>({p,cost:m.costFor(p.key),order:m.orderAt(p.site,p.key)})).filter(x=>x.cost&&(x.p.key==="pack"||m.canAfford(x.order?.remaining??x.cost))).sort((a,b)=>Number(b.p.key==="pack")-Number(a.p.key==="pack")||distance(m,a.p)-distance(m,b.p))[0];
}
/** The tutorial is progress-derived; only its completed first-phase hint and
 * first-guest grace time are persisted. Never enters or advances gameplay. */
export function advanceTutorial(m:AlphaShift){
  if(m.sword>0)m.tutorialSwordDone=true;
  if(m.tutorialDone)return;
  if(m.phase>1){m.tutorialDone=true;return;}
  if(m.served>0){
    if(m.tutorialUpgradeAt<0)m.tutorialUpgradeAt=m.age;
    if(m.tutorialUpgradeBaseline<0)m.tutorialUpgradeBaseline=upgradeCount(m);
    if(upgradeCount(m)>m.tutorialUpgradeBaseline||m.age-m.tutorialUpgradeAt>=UPGRADE_SECONDS||!availableUpgrade(m))m.tutorialDone=true;
  }
}
function hireGoal(m:AlphaShift,job:"cook"|"stoker"|"porter"):TutorialGoal|undefined{
  const role=roles[job],pad=m.pads.find(p=>p.site===role.home&&p.key===job);
  if(!pad)return;
  const paid=role.cost-(m.orderAt(role.home,job)?.remaining.coins??role.cost);
  const progress=row("coin",m.coins+paid,role.cost),title=role.name;
  if(m.coins+paid<role.cost)return hallGoal(m,job==="cook"?"earn-cook":job==="stoker"?"earn-stoker":"earn-porter",title,[progress],"Монеты");
  const point={x:pad.x,y:pad.y};
  return{stage:job,site:role.home,point,destination:point,action:job,title,rows:[progress],hint:job==="cook"?"К столовой":job==="stoker"?"К печи":"К складу",reach:pad.radius,strength:1};
}
export function tutorialGoal(m:AlphaShift):TutorialGoal|undefined{
  if(m.done||m.lost)return;
  if(m.phase===3){
    if(m.tutorialSwordDone||m.sword>0||!m.battle||m.battle.departure>=0||m.battle.canBoard||m.battle.embarkable||m.battle.boarding||m.battle.integrity<45)return;
    if(!m.fuelled||m.heat<18)return fuelGoal(m);
    const pad=m.pads.find(p=>p.site==="workshop"&&p.key==="sword"),cost=m.costFor("sword");
    if(!pad||!cost)return;
    const paid=cost.coins-(m.orderAt("workshop","sword")?.remaining.coins??cost.coins),progress=row("coin",m.coins+paid,cost.coins);
    if(m.coins+paid<cost.coins){if(!m.fuelled||m.heat<18)return fuelGoal(m);return hallGoal(m,"earn-sword","Меч",[progress],"Монеты");}
    const point={x:pad.x,y:pad.y};return{stage:"sword",site:"workshop",point,destination:point,action:"sword",title:"Меч",rows:[progress],hint:"К мастерской",reach:pad.radius,strength:1};
  }
  if(m.phase===2){
    const job=!m.trainPrerequisites.cook?"cook":!m.trainPrerequisites.stoker?"stoker":!m.trainPrerequisites.porter?"porter":undefined;
    // Keep the rescue and earning route viable; if the stove is almost cold,
    // first show the real coal/fuel objective, then resume the missing hire or build.
    if(!m.fuelled||m.heat<18)return fuelGoal(m);
    if(job)return hireGoal(m,job);
    if(m.canBuildTrainFrame)return paymentGoal(m,"train","repair","train","Рама поезда","Собери первую часть");
    if(m.trainFrameBuilt)return hallGoal(m,"hall","Рама готова",[row("guest",m.served,B.unlockTrainGuests)],"Согрей работяг");
    return;
  }
  if(m.tutorialDone)return;
  if(!m.fixed){
    const wood=m.stoveBuild.wood+m.bag.wood,metal=m.stoveBuild.scrap+m.bag.scrap;
    if(wood<2)return resourceGoal(m,"wood","wood",wood,2);
    if(metal<1)return resourceGoal(m,"scrap","metal",metal,1);
    return stoveGoal("repair","Печь",[row("logs",m.stoveBuild.wood,2),row("metal",m.stoveBuild.scrap,1)],"Почини печь");
  }
  if(m.served===0){
    if(!m.fuelled||m.heat<34)return fuelGoal(m);
    return hallGoal(m,"hall","Вокзал",[row("fire",m.admission.current,m.admission.minimum),row("guest",m.served,1)],"На перрон");
  }
  if(!m.fuelled||m.heat<18)return fuelGoal(m);
  const u=availableUpgrade(m);if(!u)return;
  const elapsed=m.tutorialUpgradeAt<0?0:Math.max(0,m.age-m.tutorialUpgradeAt);
  const title=u.p.key==="pack"?"Рюкзак":u.p.key==="axe"?"Топор":u.p.key==="pick"?"Кирка":"Меч";
  const goal=paymentGoal(m,u.p.site,u.p.key,"upgrade",title,u.cost?.coins?"Стой на плитке":"Внеси материалы");
  return goal?{...goal,strength:clamp01((UPGRADE_SECONDS-elapsed)/2)}:undefined;
}
