import { sites, type Place, type Source, type Site } from "./core.ts";
import { B } from "./balance.ts";
export type Job = "porter" | "stoker" | "cook" | "mechanic";
export const roles: Record<Job, { name: string; home: Place; cost: number }> = {
  porter: { name: "Носильщик", home: "store", cost: 10 },
  stoker: { name: "Кочегар", home: "stove", cost: 15 },
  cook: { name: "Повар", home: "canteen", cost: 14 },
  mechanic: { name: "Механик", home: "workshop", cost: 18 },
};
export type Worker = {
  job: Job;
  x: number;
  y: number;
  returning: boolean;
  trips: number;
  wait: number;
  cargo: Source;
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
  };
}
export function stepWorker(
  w: Worker,
  dt: number,
  deliver: (w: Worker) => void,
) {
  if (w.wait > 0) {
    w.wait -= dt;
    return;
  }
  const home = roles[w.job].home;
  const away: Place =
    w.job === "porter"
      ? (["wood", "scrap", "coal"] as const)[w.trips % 3]
      : w.job === "stoker"
        ? "coal"
        : w.job === "cook"
          ? "hall"
          : "scrap";
  const target = at(w.returning ? home : away);
  let tx = target.x + 10,
    ty = target.y + 10,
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
    if (w.job === "porter") w.cargo = away as Source;
    if (w.job === "cook") deliver(w);
  } else {
    if (w.job !== "cook") deliver(w);
    w.trips++;
  }
  w.returning = !w.returning;
}
