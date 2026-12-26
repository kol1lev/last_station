import { fortById } from "./perimeter.ts";
import { costAmount,PAYMENT_KEYS } from "./physical.ts";
import { B } from "./balance.ts";
import {structureId} from "./structures.ts";
import { sites, type Place } from "./core.ts";
import type { AlphaShift } from "./alpha.ts";
import { targetFor } from "./guidance.ts";
import {tutorialGoal} from "./tutorial.ts";
export type ResourceInfo =
  "wood" | "coal" | "scrap" | "coins" | "heat" | "guests";
export type InfoChoice =
  | { site: Place }
  | { resource: ResourceInfo }
  | { site: Place; action: string };
export type Info = {
  title: string;
  body: string;
  effect: string;
  recipeTitle?: string;
  rows?: { icon: string; current: number; needed: number }[];
};
export const materialName: Record<string, string> = {
  wood: "Доски",
  scrap: "Металл",
  coal: "Уголь",
  coin: "Монеты",
  guest: "Пассажиры",
  crew: "Рабочие",
  repair: "Ремонт",
  fire: "Тепло",
};
export const resourceInfo: Record<ResourceInfo, Info> = {
  wood: {
    title: "Доски",
    body: "Руби деревья в лесу.",
    effect: "Печь, укрепления и поезд строятся из досок.",
  },
  coal: {
    title: "Уголь",
    body: "Добывай в каменном карьере.",
    effect: "1 уголь в печь = +"+B.coalHeat+" тепла. В третьей фазе уголь также нужен поезду.",
  },
  scrap: {
    title: "Металл",
    body: "Добывай серебристую руду в шахте рядом с депо.",
    effect: "Нужен для ремонта печи, техники и поезда.",
  },
  coins: {
    title: "Монеты",
    body: "За каждого согретого пассажира дают 6 монет.",
    effect: "Покупай топоры, кирки, рабочих и постройки.",
  },
  heat: {
    title: "Тепло",
    body: "Уголь в работающей печи пополняет запас.",
    effect: `Для входа нужно ${B.passengerHeat + B.admissionReserve} тепла, за пассажира уходит ${B.passengerHeat}. Печь должна гореть.`,
  },
  guests: {
    title: "Пассажиры",
    body: "Ожидают у северного вокзала.",
    effect: "5 принятых открывают рабочие здания; 24 работяги, повар и кочегар открывают строительство поезда.",
  },
};
const defaultInfo: Partial<Record<Place, Info>> = {
  wood: {
    title: "Лес",
    body: "Остановись у дерева — герой рубит сам.",
    effect: "Доски идут в печь и постройки.",
    recipeTitle: "Улучшение (необязательно)",
  },
  coal: {
    title: "Карьер",
    body: "Остановись у валуна — герой добывает уголь.",
    effect: "Уголь → тепло в печи. Улучшенная кирка добывает и металлическую руду.",
    recipeTitle: "Улучшение (необязательно)",
  },
  scrap: {
    title: "Металлическая шахта",
    body: "Остановись возле серебристой руды — герой работает киркой.",
    effect: "Вращающиеся кирки из угольного карьера ускоряют добычу металла. Переполненный металл остаётся на земле.",
  },
  stove: {
    title: "Печь",
    body: "Доски и металл восстанавливают печь.",
    effect: "Уголь → тепло → можно принять пассажиров.",
    recipeTitle: "Ремонт",
  },
  hall: {
    title: "Вокзал",
    body: "Прими ожидающих пассажиров, когда печь работает.",
    effect: "", // Filled from the admission rule below.
  },
  workshop: {
    title: "Мастерская",
    body: "Здесь улучшают меч; механик откроется в третьей фазе.",
    effect: "Механик ремонтирует вокзал, бастионы и поезд материалами со склада.",
    recipeTitle: "Найм",
  },
  store: {
    title: "Склад",
    body: "Подойди и сдай груз: он станет общим запасом.",
    effect: "Носильщик пополняет склад досками, углём и металлом.",
    recipeTitle: "Найм",
  },
  canteen: {
    title: "Столовая",
    body: "Найми повара, чтобы помогать с очередью.",
    effect: "Повар сам обслуживает пассажиров при достаточном тепле.",
    recipeTitle: "Найм",
  },
  defense: {
    title: "Приёмный перрон",
    body: "Перрон ремонтируется механиком из материалов склада.",
    effect: "Стены и ворота строятся на площадках периметра.",
    recipeTitle: "Ремонт",
  },
  archerTower:{title:"Башня лучников",body:"Построй башню, затем найми до трёх лучников на её площадке.",effect:"Лучники физически выходят на посты и стреляют по находящимся поблизости тварям.",recipeTitle:"Стройка и найм"},
  train: {
    title: "Депо",
    body: "Собери новый поезд из пяти частей.",
    effect: "После сборки 5/5 можно сразу начать посадку; через 8 секунд возможно отправление, волны идут до отправления.",
    recipeTitle: "Сборка поезда",
  },
  siding: {
    title: "Разъезд",
    body: "Собирай доски и металл старого пути.",
    effect: "Дополнительный источник для укреплений и поезда.",
  },
  yardCart: {
    title: "Грузовой двор",
    body: "Найми самостоятельного грузчика.",
    effect: "Сначала собирает 3 доски, затем 3 металла из шахты и несёт обе стопки на склад.",
    recipeTitle: "Стройка",
  },
};
const actionEffect: Record<string, string> = {
  axe: "Первый топор за "+B.firstAxeWood+" досок; следующий за монеты. Больше целей, шире радиус, +3 места для досок.",
  pick: "Первая кирка за "+B.firstPickScrap+" металла; следующая за монеты. Работает в угольном карьере и металлической шахте, увеличивает радиус и вместимость.",
  pack: "Постой на отдельной площадке рядом с вокзалом. Вместимость каждого ресурса увеличится на 2.",
  bottomless: "Постой на отдельной площадке рядом с вокзалом. Больше нет ограничения на количество ресурсов в рюкзаке.",
  sword: "Вращающийся меч поражает несколько ледяных тварей поблизости. Следующий уровень быстрее, сильнее и дальше.",
  porter: "Носильщик сам приносит доски, металл и уголь на склад.",
  porter2:"Второй носильщик выбирает отдельный источник и самостоятельно приносит реальные материалы на склад.",
  stokerBoost: "Кочегар идёт в полтора раза быстрее и носит до "+B.stokerBoostCarry+" угля со склада или "+B.stokerBoostMineCarry+" из карьера. Топливо не пропадает.",
  stoker: "Кочегар берёт до "+B.stokerCarry+" угля со склада; без склада сам добывает до "+B.stokerMineCarry+" и поддерживает рабочее тепло. Полный прогрев требует запасов.",
  cook: "Повар автоматически обслуживает очередь при тепле.",
  cookCart: "Возит до трёх порций на тележке и принимает до трёх пассажиров за подход. На каждого требуется обычный запас тепла. Остаток еды не пропадает.",
  mechanic2:"Второй механик берёт отдельную задачу или вместе с первым собирает поезд. Ведомость материалов общая.",
  mechanic: "Ремонтирует бастионы, постройки и перрон, затем помогает собрать поезд из доступных досок, металла и угля.",
  wall: "Длинная стена повышает предел защиты на 56 и уменьшает урон от тварей.",
  gate: "Ворота повышают предел защиты на 15 и замедляют тварей.",
  archerTower:"Открывает найм трёх самостоятельных лучников.",
  archer:"Лучник идёт на свой пост и стреляет в ближайших ледяных тварей.",
  patch: "Ремонтирует перрон или локальный бастион.",
  rebuild: "Ремонт возвращает до 45 прочности отдельной постройки. Нужны две доски и металл.",
  cart: "Грузчик физически собирает 3 доски и 3 металла из настоящих ресурсов и доставляет их на склад.",
  repair: "Для сборки нужны доски, металл и уголь: вноси их на площадке депо или через механика со склада. Монеты не нужны. Последние "+B.trainCoalReserve+" угля общего склада остаются печи; свой уголь можно принести прямо к поезду.",
  dispatch: "После открытия депо собери первую часть поезда — начнётся оборона.",
  board: "Начинает посадку сразу после сборки 5/5; через 8 секунд можно отправить поезд. Волны продолжаются до отправления.",
  depart: "Отправляет пассажиров в безопасную зону.",
  deposit: "Материалы из сумки перейдут на склад.",
  beam: "Прожектор поражает тварей; затем перезаряжается.",
  inspect: "Осмотр даст 2 металла для ремонта.",
};
export function siteCard(m: AlphaShift, id: Place, action?: string): Info {
  const fort=fortById(id);
  let info:Info = fort ? {
    title:"Бастион · "+fort.name,
    body:"Купи укрепления на этой площадке. Твари атакуют именно свой участок ограды.",
    effect:"Обычная ограда без улучшений. Повреждения восстанавливает механик.",
    recipeTitle:"Стройка",
  } : { ...defaultInfo[id]! };
  if(fort && m.battle){const f=m.battle.getFort(fort.id); if(f.maxHp)info.body="Прочность участка: "+Math.ceil(f.hp)+"/"+f.maxHp+". "+info.body;}
  if(m.battle&&structureId(id)&&m.battle.structureRepairable(id) && (!action||action==="rebuild")){
    const f=m.battle.getStructure(id);
    info.body=(f.hp<=0?"Постройка разрушена.":"Постройка повреждена.")+" Прочность "+Math.ceil(f.hp)+"/"+f.maxHp+".";
    info.effect="Ремонт — до 45 прочности за 2 доски и 1 металл. Базовая работа остаётся доступной.";
    info.recipeTitle="Ремонт";info.rows=m.recipeAt(id);return info;
  }
  if (!m.visible().some((s) => s.id === id)) {
    info.body =
      id === "train"
        ? "Прими 24 работяг, найми повара и кочегара, затем собери первую часть поезда."
        : id === "defense" || id === "siding" || id === "yardCart" || id==="archerTower"
          ? "Откроется в третьей фазе после сборки первой части поезда."
          : "Откроется после приёма 5 пассажиров.";
    info.recipeTitle = "Открытие";
  } else if(id==="train"&&m.phase===2){
    info.body="Депо открыто. Собери ходовую раму поезда: после полной оплаты начнётся оборона.";
    info.effect="До завершения этой части волн нет. Подготовь ресурсы и команду заранее.";
    info.recipeTitle="Первая часть поезда";
  } else if (id === "stove") {
    if (m.fixed) {
      info.body = m.fuelled
        ? "Работает. Подкладывай уголь, когда запас падает."
        : "Исправна. Принеси уголь, чтобы запустить отопление.";
      info.effect = "1 уголь = +"+B.coalHeat+" тепла. При полном запасе печь не тратит уголь.";
      info.recipeTitle = "Топливо";
    }
  } else if (id === "hall"&&!action) {
    const a = m.admission;
    info.body = ({
      ready: "Подойди ко входу. Сейчас можно принять: " + a.slots + ".",
      repair: "Сначала почини печь, затем принеси уголь.",
      fuel: "Печь исправна, но не горит. Принеси в неё уголь.",
      cold: "Тепла не хватает. Подложи уголь в печь.",
      empty: "Пока никто не подошёл. Дождись пассажира.",
    })[a.reason];
    info.effect = `Для входа нужно ${a.minimum} тепла. За человека уходит ${a.cost}, а не ${a.minimum}.`;
    if(m.battle)info.effect+=" Прочность перрона: "+Math.ceil(m.battle.integrity)+"/"+m.battle.maxHP+". Повреждения устраняет механик из запасов склада.";
    info.recipeTitle = "Запас / минимум";
    info.rows = [{ icon: "fire", current: a.current, needed: a.minimum }];
    return info;
  } else if(id==="yardCart"&&m.battle?.cart){
    const f=m.battle.freight;
    info.body=f?(f.stage==="wood"?"Грузчик собирает доски.":f.stage==="scrap"?"Грузчик добывает металл.":"Грузчик несёт материалы на склад."):"Грузчик выходит на смену.";
    info.effect="Доставлено рейсов: "+m.battle.cartTrips+". Доски и металл поступают только по возвращении.";
  } else if(id==="workshop"){
    const mechanics=m.crew.filter(w=>w.job==="mechanic"),worker=mechanics[0];
    if(m.phase>=3){
      info.body=worker ? worker.mechanicTask
        ? worker.mechanicTask.working?"Механик сейчас ремонтирует объект.":"Механик идёт к месту ремонта."
        : "Механик ждёт работы в мастерской."
        : "Здесь можно нанять механика.";
      info.effect="Механики "+mechanics.length+"/2. Чинят постройки или вместе собирают поезд из материалов склада.";
    }
  } else if (id === "wood" || id === "coal") {
    if (m.toolLevels[id === "wood" ? "wood" : "coal"] > 0)
      info.body =
        id === "wood"
          ? "Вращающиеся топоры рубят и на ходу."
          : "Вращающиеся кирки добывают и на ходу.";
  }
  if (action && actionEffect[action]) {
    if((action==="pack"||action==="bottomless")&&id==="hall")info.body="Площадка рюкзака доступна сразу. Стой на ней, пока заполнится индикатор."
    if(action==="stokerBoost"&&id==="stove")info.body="После найма кочегара отдельная площадка улучшения доступна в третьей фазе. Стой на ней до заполнения индикатора."
    if(action==="cookCart"&&id==="canteen")info.body="Площадка улучшения повара доступна в третьей фазе после найма. Стой на ней, пока заполнится индикатор."
    info.effect = action==="repair"&&id==="train"&&m.phase===2?"Внеси доски, металл и уголь на площадке. После полной сборки начнётся оборона.":actionEffect[action];
    const p = m.orderAt(id, action),
      cost = m.costFor(action);
    if (!p && !m.actions(id).some((a) => a.key === action)) {
      info.body = "Готово! " + info.body;
      info.recipeTitle = undefined;
      info.rows = [];
      return info;
    }
    if (cost) {
      info.recipeTitle =
        !p &&
        ((action === "axe" && m.toolLevels.wood > 0) ||
          (action === "pick" && m.toolLevels.coal > 0))
          ? "Следующий уровень"
          : "Оплата";
      info.rows = PAYMENT_KEYS
        .filter((k) => costAmount(cost,k) > 0)
        .map((k) => ({
          icon: k === "coins" ? "coin" : k,
          current: costAmount(cost,k) - (p?costAmount(p.remaining,k):costAmount(cost,k)),
          needed: costAmount(cost,k),
        }));
      return info;
    }
  }
  info.rows = m.recipeAt(id).filter((r) => r.icon !== "repair");
  return info;
}
export function infoFor(m: AlphaShift, choice: InfoChoice): Info {
  return "resource" in choice
    ? resourceInfo[choice.resource]
    : siteCard(m, choice.site, "action" in choice ? choice.action : undefined);
}
export function nearInfo(m: AlphaShift): Place | undefined {
  const s = [...m.visible()].sort(
    (a, b) =>
      Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y),
  )[0];
  if (s && Math.hypot(s.x - m.x, s.y - m.y) < 110) return s.id;
  // Reserve groves and quarry pockets are part of the same economy.
  const n = m.nodes.find((n) => Math.hypot(n.x - m.x, n.y - m.y) < 78);
  return n?.resource;
}
export function hitInfo(
  m: AlphaShift,
  x: number,
  y: number,
): Place | undefined {
  const node = m.nodes
    .filter((n) => Math.abs(n.x - x) < 43 && y >= n.y - 100 && y <= n.y + 26)
    .sort(
      (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
    )[0];
  const p = m.pads.find((q) => Math.hypot(q.x - x, q.y - y) < q.radius + 8);
  if (p) return p.site;
  const site = sites
    .filter(s=>(!fortById(s.id)&&s.id!=="archerTower")||m.phase===3)
    .filter((s) => Math.abs(s.x - x) < 85 && y >= s.y - 155 && y <= s.y + 38)
    .sort(
      (a, b) =>
        Math.abs(a.x - x) * 1.8 +
        Math.abs(a.y - 40 - y) -
        (Math.abs(b.x - x) * 1.8 + Math.abs(b.y - 40 - y)),
    )[0];
  return site?.id ?? node?.resource;
}
export function nextStep(m: AlphaShift): { target: Place; text: string } {
  const guide=tutorialGoal(m);if(guide)return{target:guide.site,text:guide.title+" · "+guide.hint};
  const target = targetFor(m);
  if (!m.fixed) {
    if (target === "wood")
      return {
        target,
        text: "Лес · " + (2 - m.stoveBuild.wood) + " доски для печи",
      };
    if (target === "scrap") return { target, text: "Шахта · 1 металл для печи" };
    return {
      target,
      text: "Печь · отнеси " + (m.stoveBuild.wood < 2 ? "доски" : "металл"),
    };
  }
  if (!m.fuelled || m.heat < 34)
    return {
      target,
      text:
        target === "coal" ? "Карьер · уголь для печи" : "Печь · подложи уголь",
    };
  if (m.phase === 1)
    return {
      target,
      text: m.admission.ready
        ? "Вокзал · +6 монет за человека"
        : "Вокзал · дождись пассажира",
    };
  if (m.phase === 2)
    return {
      target,
      text:
        target === "stove"
          ? "Печь · найми кочегара"
          : target === "store"
            ? "Склад · найми носильщика"
            : "Вокзал · прими " + Math.min(m.served,B.unlockTrainGuests) + "/"+B.unlockTrainGuests+" работяг для депо",
    };
  return {
    target,
    text:
      target==="archerTower"?"Башня · "+(m.battle?.archerTower?"найми лучников":"построй вышку"):
      target === "workshop"
        ? "Мастерская · найми механика"
        : target === "train"
          ? "Депо · собери поезд"
          : "Осмотри линию",
  };
}
export function feedbackFor(notice: string): string {
  if (notice.includes("Печь починена")) return "Печь исправна! Теперь уголь";
  if(notice.includes("Огонь разгорелся"))return "Тепло +"+(notice.match(/\+(\d+)/)?.[1]??B.coalHeat);
  if (notice.includes("Пассажир в тепле")) return "+6 монет · пассажир в тепле";
  if (notice.startsWith("Ремонт печи:"))
    return "Материал принят · " + notice.split(":")[1].trim();
  if (notice.startsWith("Топоры:") || notice.startsWith("Кирки:"))
    return notice;
  if (notice.includes("выходит на смену")) return notice;
  if (
    notice.includes("восстановлен") ||
    notice.includes("· готово") ||
    notice.includes("Глава")
  )
    return notice.slice(0, 62);
  return "";
}
