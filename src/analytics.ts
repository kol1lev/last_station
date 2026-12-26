import type { AlphaShift } from "./game/alpha.ts";
export const VERSION = "0.7.91-alpha";
export type EventName =
  | "run_start"
  | "stove_repaired"
  | "first_guest"
  | "phase_enter"
  | "worker_hired"
  | "wave_cleared"
  | "train_departed"
  | "run_end";
export type StationEvent = {
  event: EventName;
  run_id: string;
  version: string;
  game_seconds: number;
  phase: number;
  properties: Record<string, string | number>;
};
type Snapshot = {
  fixed: boolean;
  served: number;
  phase: number;
  jobs: string[];
  waves: number;
  departed: boolean;
  ended: boolean;
};
const snap = (m: AlphaShift): Snapshot => ({
  fixed: m.fixed,
  served: m.served,
  phase: m.phase,
  jobs: m.crew.map((w) => w.job),
  waves: m.battle ? m.battle.wave - Number(!m.battle.between) : 0,
  departed: (m.battle?.departure ?? -1) >= 0,
  ended: m.done || m.lost,
});
/** Does not load an SDK. All destinations are passed explicitly by the host. */
export class StationMetrics {
  private prev?: Snapshot;
  private endSent = false;
  private readonly sink?: (e: StationEvent) => void;
  constructor(sink?: (e: StationEvent) => void) {
    this.sink = sink;
  }
  private emit(
    m: AlphaShift,
    event: EventName,
    properties: StationEvent["properties"] = {},
  ) {
    this.sink?.({
      event,
      run_id: m.runId,
      version: VERSION,
      game_seconds: Math.floor(m.age),
      phase: m.phase,
      properties,
    });
  }
  begin(m: AlphaShift, resumed: boolean) {
    this.endSent = false;
    if (!this.sink) return;
    this.prev = snap(m);
    if (!resumed) this.emit(m, "run_start");
  }
  observe(m: AlphaShift) {
    if (!this.sink || !this.prev) return;
    let p = this.prev,
      n = snap(m);
    if (n.fixed && !p.fixed) this.emit(m, "stove_repaired");
    if (n.served > 0 && p.served === 0) this.emit(m, "first_guest");
    if (n.phase !== p.phase)
      this.emit(m, "phase_enter", { from: p.phase, to: n.phase });
    for (const job of new Set(n.jobs)) {
      const before=p.jobs.filter(j=>j===job).length,after=n.jobs.filter(j=>j===job).length;
      for(let i=before;i<after;i++)this.emit(m,"worker_hired",{role:job});
    }
    for (let wave = p.waves + 1; wave <= n.waves; wave++)
      this.emit(m, "wave_cleared", { wave });
    if (n.departed && !p.departed)
      this.emit(m, "train_departed", { waves: n.waves, guests: m.served });
    if (n.ended && !p.ended)
      this.finish(
        m,
        m.done ? "evacuated" : m.battle?.failed ? "station_lost" : "cold",
      );
    this.prev = n;
  }
  finish(
    m: AlphaShift,
    reason: "evacuated" | "station_lost" | "cold" | "restart",
  ) {
    if (this.endSent) return;
    this.emit(m, "run_end", { reason, served: m.served });
    this.endSent = true;
  }
}
export function metricsForPage() {
  if (new URLSearchParams(location.search).get("metrics") !== "local")
    return new StationMetrics();
  // Debug only: memory ring, no storage, cookies, pixels or external transport.
  const rows: StationEvent[] = [];
  Object.defineProperty(window, "stationEvents", {
    configurable: true,
    get: () => rows.map((e) => ({ ...e, properties: { ...e.properties } })),
  });
  return new StationMetrics((e) => {
    rows.push(e);
    if (rows.length > 256) rows.shift();
  });
}
