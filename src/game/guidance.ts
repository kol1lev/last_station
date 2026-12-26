import { FORT_SITES,centralFort } from "./perimeter.ts";
import type { AlphaShift as Shift } from "./alpha.ts";
import { sites, type Place } from "./core.ts";
export function targetFor(m: Shift): Place {
  if (!m.fixed) {
    // Guide one actual delivery at a time, so the player sees why it was needed.
    if (m.stoveBuild.wood < 2)
      return m.bag.wood >= 2 - m.stoveBuild.wood ? "stove" : "wood";
    if (m.stoveBuild.scrap < 1) return m.bag.scrap >= 1 ? "stove" : "scrap";
    return "stove";
  }
  if (!m.fuelled || m.heat < 34) return m.bag.coal > 0 ? "stove" : "coal";
  if (m.phase === 1) return "hall";
  if (m.battle) {
    let b = m.battle;
    if (b.departure >= 0 || b.canBoard || b.embarkable) return "train";
    if (b.integrity < 45) return !m.crew.some(w=>w.job==="mechanic")&&m.coins>=18?"workshop":"hall";
    if (!b.towers) return FORT_SITES.filter(s=>centralFort(s.id)).sort((a,c)=>Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(c.x-m.x,c.y-m.y))[0].id;
    if (b.repair < 5) return "train";
    if (m.inspection) return m.inspection;
    return "hall";
  }
  if (!m.crew.some((w) => w.job === "stoker") && m.coins >= 15) return "stove";
  if (m.crew.length === 0) return m.coins >= 10 ? "store" : "hall";
  if (m.crew.length < 2) return m.coins >= 10 ? "store" : "hall";
  if (m.served >= 14) return "train";
  return "hall";
}
export function stopLabel(place: Place) {
  return sites.find((s) => s.id === place)!.name;
}
