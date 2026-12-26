import { sites, type Place, type Source, type Site } from "./core.ts";
import { B } from "./balance.ts";
export type Job = "porter" | "stoker" | "cook" | "mechanic";
export const roles: Record<Job, { name: string; home: Place; cost: number }> = {
  porter: { name: "Носильщик", home: "store", cost: 10 },
  stoker: { name: "Кочегар", home: "stove", cost: 15 },
  cook: { name: "Повар", home: "canteen", cost: 14 },
  mechanic: { name: "Механик", home: "workshop", cost: 18 },
};
export type MechanicTask = {
  site: Place;
  key: "patch" | "repair" | "rebuild";
  part: number;
  clock: number;
  working: boolean;
};
export type Worker = {
  job: Job;
  x: number;
  y: number;
  returning: boolean;
  trips: number;
  wait: number;
  cargo: Source;
  load: number;
  mechanicTask?: MechanicTask;
  /** Reserved resource for this outbound porter trip, stable across saves. */
  porterTarget?:Source;
  fuelSource?:"store"|"coal";
  fuelFromStock?:boolean;
  /** Count of prepared meals physically transported on the paid trolley. */
  mealLoad?:number;
  cartReady?:boolean;
};
export const at = (id: Place): Site => sites.find((p) => p.id === id)!;
export function hire(job: Job): Worker {
  const h = at(roles[job].home);
  return {
    job,
    x: h.x + 12,
    y: h.y + 8,
    returning: false,
    trips: 0,
    wait: 1,
    cargo: "coal",
    load: 0,
  };
}
export function stepWorker(
  w: Worker,
  dt: number,
  deliver: (w: Worker) => void | boolean,
  collect?: (w: Worker,remaining:number) => number,
  porterSlot=0,
) {
  // Mechanics no longer collect raw resources. AlphaShift assigns real repair work.
  if(w.job==="mechanic")return;
  if (w.wait > 0) {
    w.wait -= dt;
    return;
  }
  const home = roles[w.job].home;
  const away: Place =
    w.job === "porter"
      ? w.porterTarget??(["wood", "scrap", "coal"] as const)[(w.trips+porterSlot) % 3]
      : w.job === "stoker"
        ? "coal"
        : w.job === "cook"
          ? "hall"
          : "hall";
  const target = at(w.returning ? home : away);
  let tx = target.x + 10 + (w.job==="porter"&&w.returning?porterSlot*24:0),
    ty = target.y + (w.job==="cook"&&!w.returning?26:10) + (w.job==="porter"&&w.returning?porterSlot*12:0),
    dx = tx - w.x,
    dy = ty - w.y,
    l = Math.hypot(dx, dy),
    step = dt * B.crewSpeed;
  if (l > step) {
    w.x += (dx / l) * step;
    w.y += (dy / l) * step;
    return;
  }
  w.x = tx;
  w.y = ty;
  w.wait = 1.15;
  if (!w.returning) {
    if (w.job === "cook") {
      // A failed admission (no waiting passenger or insufficient heat)
      // is not a completed delivery. Stay on the platform and retry.
      if(deliver(w)!==true){w.wait=.32;return;}
    }
    else {
      w.cargo = away as Source;
      if(w.job==="porter"){
        // Two actual harvest strikes per pulse until the larger pack fills.
        // If the nearby source is depleted, bring the genuine partial load
        // back instead of manufacturing resources or getting stuck forever.
        const remaining=Math.max(0,B.porterCarry-w.load);
        const got=remaining?collect?.(w,remaining)??0:0;
        w.load+=Math.min(remaining,got);
        if(w.load<B.porterCarry&&got>0){w.wait=B.porterHarvestSec;return;}
        if(w.load===0){w.wait=B.porterHarvestSec;return;}
      }else w.load=collect?.(w,2)??2;
    }
  } else {
    if (w.job !== "cook") {
      deliver(w);
      w.load = 0;
    }
    w.trips++;
    if(w.job==="porter")delete w.porterTarget;
  }
  w.returning = !w.returning;
}

export function walkWorker(w:Worker,x:number,y:number,dt:number,speed:number=B.crewSpeed){
  const dx=x-w.x,dy=y-w.y,d=Math.hypot(dx,dy),step=speed*dt;
  if(d<=step){w.x=x;w.y=y;return true;}
  w.x+=dx/d*step;w.y+=dy/d*step;return false;
}
