import { isUpgrade,isArchery } from "./upgrades.ts";
import { B } from "./balance.ts";
import type { AlphaShift } from "./alpha.ts";
import {tutorialGoal} from "./tutorial.ts";
/** Normal game quantities are exact; rare huge bottomless piles are
 * compact in the HUD, with the exact integer retained in title/ARIA. */
export function compactHudQuantity(n:number){
  if(n<10000)return String(n);
  const [scale,suffix]=n>=1e9?[1e9,"млрд"]:n>=1e6?[1e6,"млн"]:[1e3,"к"];
  const value=n/scale;
  return (value>=10||suffix==="млрд"?Math.floor(value).toString():value.toFixed(1).replace(/\.0$/,"").replace(".",","))+suffix;
}
const badge = (icon: string, value: string | number, title: string) =>
  '<span class="hud-chip" title="' +
  title +
  '"><i class="icon ' +
  icon +
  '"></i><b>' +
  value +
  "</b></span>";
const phase2Requirements=(m:AlphaShift)=>{
 const r=m.trainPrerequisites;
 const role=(name:string,icon:string,ready:boolean)=>'<span class="phase-role" data-ready="'+ready+'" title="'+name+(ready?' нанят':' нужен')+'"><i class="icon '+icon+'"></i><span>'+name+'</span><b>'+Number(ready)+'/1</b></span>';
 return badge("guest",r.guests+"/"+B.unlockTrainGuests,"Работяг до обороны")+(r.crewReady?"":role("Повар","meal",r.cook)+role("Кочегар","fire",r.stoker)+role("Носильщик","crew",r.porter));
};
export function taskDisplay(m: AlphaShift): string {
  if(m.phase===2&&m.trainFrameBuilt)return '<span class="task-word">Рама готова</span>'+phase2Requirements(m);
  const tutorial=tutorialGoal(m);
  if(tutorial){
    const label=tutorial.stage==="train"?"Рама поезда":["wood","metal","coal","repair","fuel","hall"].includes(tutorial.stage)?tutorial.hint:tutorial.stage.startsWith("earn-")?"Монеты":tutorial.title;
    const teaching='<span class="tutorial-label" title="'+tutorial.title+' · '+tutorial.hint+'">'+label+'</span>'+tutorial.rows.map(r=>badge(r.icon,r.current+"/"+r.needed,tutorial.title+" · "+tutorial.hint)).join("");
    // Retain the phase objective/defence counters during an optional guide.
    return teaching+(m.battle?badge("shield",Math.ceil(m.battle.integrity),"Прочность перрона")+badge("rail",m.battle.repair+"/5","Собрано частей поезда"):m.phase===2&&!m.trainPrerequisites.ready?phase2Requirements(m):"");
  }
  if (!m.fixed)
    return (
      '<span class="task-word">Печь</span>' +
      badge("logs", m.stoveBuild.wood + "/2", "Доски для ремонта") +
      badge("metal", m.stoveBuild.scrap + "/1", "Металл для ремонта")
    );
  if(m.phase===2)return '<span class="task-word">До обороны</span>'+phase2Requirements(m);
  // The station shield is always visible in phase III, even when fuel runs out.
  if (m.battle) {
    return (
      badge("shield", Math.ceil(m.battle.integrity), "Прочность перрона: "+Math.ceil(m.battle.integrity)+" из "+m.battle.maxHP) +
      badge("rail", m.battle.repair + "/5", "Собрано частей поезда")
    );
  }
  if (!m.fuelled || m.heat < m.admission.minimum)
    return (
      '<span class="task-word">Топка</span>' +
      badge("coal", m.bag.coal, "Принеси уголь в печь") +
      badge("fire", Math.floor(m.heat) + "%", "Тепло")
    );
  return (
    '<span class="task-word">' +
    "Приём</span>" +
    badge("guest",Math.min(m.served,B.firstGuests)+"/"+B.firstGuests,"Согрето пассажиров")
  );
}
const actionIcons: Record<string, string> = {
  axe: "axe",
  pick: "pick",
  pack: "pack",
  bottomless: "pack",
  sword: "sword",
  porter: "crew",
  porter2:"crew",
  stoker: "fire",
  stokerBoost: "coal",
  cook: "meal",
  cookCart: "foodCart",
  mechanic: "wrench",
  mechanic2:"wrench",
  deposit: "pack",
  dispatch: "rail",
  wall: "wall",
  archerTower:"tower",
  archer:"bow",
  gate: "gate",
  patch: "wrench",
  rebuild: "wrench",
  beam: "fire",
  repair: "rail",
  board: "guest",
  depart: "rail",
  inspect: "check",
  cart: "crew",
};
const actionWords: Record<string, string> = {
  axe: "Топоры",
  pick: "Кирки",
  pack: "Рюкзак",
  bottomless: "Рюкзак ∞",
  sword: "Меч",
  porter: "Носильщик",
  porter2:"Носильщик 2",
  stoker: "Кочегар",
  stokerBoost: "Ускорение кочегара",
  cook: "Повар",
  cookCart: "Тележка повара",
  mechanic: "Механик",
  mechanic2:"Механик 2",
  deposit: "Склад",
  dispatch: "Линия",
  wall: "Стена",
  archerTower:"Башня лучников",
  archer:"Лучник",
  gate: "Ворота",
  patch: "Ремонт",
  rebuild: "Ремонт постройки",
  beam: "Луч",
  repair: "Сборка",
  board: "Посадка",
  depart: "Отправление",
  inspect: "Обход",
  cart: "Грузчик",
};
export function actionDisplay(
  m: AlphaShift,
  key: string,
  text: string,
  fullLabel: string,
): string {
  const position = m.purchaseSite(),
    c = position && m.orderAt(position.id, key),
    cost = m.costFor(key);
  let result =
    '<i class="icon ' +
    (actionIcons[key] ?? "check") +
    '"></i><span class="action-word">' +
    (actionWords[key] ?? "") +
    "</span>";
  if(isUpgrade(key)&&!isArchery(key)) result+='<i class="upgradeArrow" aria-hidden="true"></i>';
  if(key==="bottomless") result+="<b>∞</b>";
  if(key==="sword") result+="<b>+"+(m.sword+1)+"</b>";
  if(c&&cost){
    const groups=[];
    if(cost.wood)groups.push(badge("logs",(cost.wood-c.remaining.wood)+"/"+cost.wood,"Доски"));
    if(cost.scrap)groups.push(badge("metal",(cost.scrap-c.remaining.scrap)+"/"+cost.scrap,"Металл"));
    if(cost.coal)groups.push(badge("coal",(cost.coal-(c.remaining.coal??0))+"/"+cost.coal,"Уголь"));
    if(cost.coins)groups.push(badge("coin",(cost.coins-c.remaining.coins)+"/"+cost.coins,"Монеты"));
    return result+groups.join("");
  }
  if (cost) {
    const groups = [];
    if (cost.wood) groups.push(badge("logs", cost.wood, "Доски"));
    if (cost.scrap) groups.push(badge("metal", cost.scrap, "Металл"));
    if (cost.coal) groups.push(badge("coal",cost.coal,"Уголь"));
    if (cost.coins) groups.push(badge("coin", cost.coins, "Монеты"));
    return result + groups.join("");
  }
  if (key === "beam" && m.battle && m.battle.lampCooldown > 0)
    result += "<b>" + Math.ceil(m.battle.lampCooldown) + "с</b>";
  return result;
}
