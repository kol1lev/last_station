import type { AlphaShift as Shift } from "./alpha.ts";
import { sites, type Place } from "./core.ts";
import {tutorialGoal} from "./tutorial.ts";
export function targetFor(m: Shift): Place {
  const tutorial=tutorialGoal(m);if(tutorial)return tutorial.site;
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
    if (!b.archerTower||!b.archers.length) return "archerTower";
    if (b.repair < 5) return "train";
    if (m.inspection) return m.inspection;
    return "hall";
  }
  // Once the two mandatory roles are hired, finish the actual resident
  // prerequisite; optional porters are never mistaken for a gate condition.
  return "hall";
}
export function stopLabel(place: Place) {
  return sites.find((s) => s.id === place)!.name;
}
