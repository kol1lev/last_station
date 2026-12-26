import { fortById } from "./perimeter.ts";
import { POINTS } from "./layout.ts";
import { toolPrice, type HarvestResource } from "./harvest.ts";
import { bill, units, type MoneyCost, type Construction } from "./physical.ts";
import { CoreShift, sites, source, type Place, type Source } from "./core.ts";
import { B } from "./balance.ts";
import { hire, roles, stepWorker, type Job, type Worker } from "./crew.ts";
export { sites, source };
export type { Place, Source };
export class Shift extends CoreShift {
  phase = 1;
  stock = { wood: 0, coal: 0, scrap: 0 };
  crew: Worker[] = [];
  pack = 0;
  bottomless = false;
  sword = 0;
  construction: Construction[] = [];
  zoneSelection?: { site: Place; key: string };
  private buildClock = 0;
  private heldPad?: Place;
  private padClock = 0;
  private padLatched = false;
  get pads() {
    const out: {
      site: Place;
      key: string;
      label: string;
      x: number;
      y: number;
      radius: number;
      progress: number;
      total: number;
    }[] = [];
    for (const s of this.visible()) {
      const pending = this.construction.find((c) => c.site === s.id);
      const choices = this.actions(s.id).filter(
        (a) =>
          this.price(a.key) || ["dispatch", "board", "depart"].includes(a.key),
      );
      // Tower is the first protection recommendation; other defences stay explicitly selectable.
      const a = pending
        ? choices.find((q) => q.key === pending.key)
        : s.id === "defense"
          ? (choices.find((q) => q.key === "tower") ?? choices[0])
          : choices[0];
      if (!a && !pending) continue;
      const label = pending ? pending.label : a!.label;
      const key = pending ? pending.key : a!.key;
      const dx = fortById(s.id) ? 0 : ["hall", "defense", "train", "yardCart"].includes(s.id)
        ? -30
        : 30;
      const cost = this.price(key);
      out.push({
        site: s.id,
        key,
        label,
        x: s.x + dx,
        y: s.y + (fortById(s.id) ? 0 : 18),
        radius: 19,
        progress: pending?.progress ?? 0,
        total: pending?.total ?? (cost ? units(cost) : 0),
      });
    }
    return out;
  }
  /** Actual paid and required material counts for diegetic build markers. */
  recipeAt(id: Place): { icon: string; current: number; needed: number }[] {
    if (id === "stove" && !this.fixed)
      return [
        {
          icon: "repair",
          current: this.stoveBuild.wood + this.stoveBuild.scrap,
          needed: 3,
        },
        { icon: "wood", current: this.stoveBuild.wood, needed: 2 },
        { icon: "scrap", current: this.stoveBuild.scrap, needed: 1 },
      ];
    if (id === "stove" && this.fixed)
      return [
        {
          icon: "coal",
          current: this.fuelled && this.heat >= 96 ? 1 : 0,
          needed: 1,
        },
      ];
    if (id === "hall") return [];
    if (!this.visible().some((s) => s.id === id)) {
      if (["workshop", "store", "canteen"].includes(id))
        return [
          {
            icon: "guest",
            current: Math.min(B.firstGuests, this.served),
            needed: B.firstGuests,
          },
        ];
      if (id === "train")
        return [
          {
            icon: "guest",
            current: Math.min(B.unlockTrainGuests, this.served),
            needed: B.unlockTrainGuests,
          },
          { icon: "crew", current: Math.min(2, this.crew.length), needed: 2 },
        ];
      return [];
    }
    const pad = this.pads.find((p) => p.site === id);
    if (!pad) return [];
    const cost = this.price(pad.key);
    if (!cost) return [];
    let c = this.orderAt(id, pad.key),
      out: { icon: string; current: number; needed: number }[] = [];
    for (let k of ["wood", "scrap", "coins"] as const) {
      if (!cost[k]) continue;
      out.push({
        icon: k === "coins" ? "coin" : k,
        current: cost[k] - (c?.remaining[k] ?? cost[k]),
        needed: cost[k],
      });
    }
    return out;
  }
  private visitPad(dt: number) {
    const p = this.pads.find(
      (p) => Math.hypot(p.x - this.x, p.y - this.y) < p.radius,
    );
    if (!p) {
      this.heldPad = undefined;
      this.padClock = 0;
      this.padLatched = false;
      return;
    }
    if (this.heldPad !== p.site) {
      this.heldPad = p.site;
      this.padClock = 0;
      this.padLatched = false;
    }
    if (this.padLatched) return;
    this.padClock += dt;
    if (this.padClock >= 0.48) {
      this.purchase(p.key);
      this.padLatched = true;
    }
  }
  costFor(key: string) {
    return this.price(key);
  }

  protected price(key: string): MoneyCost | undefined {
    if (key === "axe" || key === "pick") {
      const lv = this.toolLevels[key === "axe" ? "wood" : "coal"];
      if (lv < 3) return bill(toolPrice[lv]);
    }
    if (key === "pack") return bill(8);
    if (key === "bottomless") return bill(150);
    if (key === "sword" && this.sword < 3) return bill([24,45,80][this.sword]);
    if (Object.hasOwn(roles, key)) return bill(roles[key as Job].cost);
  }
  protected pullResource(
    k: "wood" | "scrap" | "coins",
    amount: number,
  ): number {
    if (k === "coins") {
      const taken = Math.min(this.coins, amount);
      this.coins -= taken;
      return taken;
    }
    const a = Math.min(this.bag[k], amount);
    this.bag[k] -= a;
    const b = Math.min(this.stock[k], amount - a);
    this.stock[k] -= b;
    return a + b;
  }
  private supplyOrder(dt: number) {
    const site = this.near();
    if (!site) {
      this.buildClock = 0;
      return;
    }
    let c =
      this.construction.find(
        (v) => v.site === site.id && v.key === this.zoneSelection?.key,
      ) ?? this.construction.find((v) => v.site === site.id);
    if (!c) {
      this.buildClock = 0;
      return;
    }
    this.buildClock += dt;
    if (this.buildClock < B.purchaseSec) return;
    this.buildClock = 0;
    for (let k of ["wood", "scrap", "coins"] as const) {
      if (c.remaining[k] === 0) continue;
      const n = this.pullResource(
        k,
        Math.min(c.remaining[k], k === "coins" ? 3 : 1),
      );
      if (n === 0) continue;
      c.remaining[k] -= n;
      c.progress += n;
      this.fly(k === "coins" ? "coin" : k, this.x, this.y - 25, site.x, site.y);
      if (units(c.remaining) === 0) {
        this.construction = this.construction.filter((v) => v !== c);
        this.zoneSelection = undefined;
        this.performPurchase(c.key,c.site);
      }
      break;
    }
  }
  orderAt(id: Place, key: string) {
    return this.construction.find((v) => v.site === id && v.key === key);
  }

  override get capacity() {
    return this.bottomless ? Infinity : B.capacity + this.pack * 2;
  }
  override get arrivalSec() {
    return this.phase === 1 ? B.firstArrivalSec : B.rushArrivalSec;
  }
  override get drain() {
    return this.phase === 1 ? super.drain : B.rushCold;
  }
  override get title() {
    return this.phase === 1 ? super.title : "02 / ЖИВОЙ ВОКЗАЛ";
  }
  override get goal() {
    if (this.phase === 1) return super.goal;
    if (this.crew.length === 0)
      return "Вокзал ожил! Найми кочегара у печи, чтобы не гас огонь.";
    if (this.crew.length < 2)
      return this.crew.some((w) => w.job === "stoker")
        ? "Найми носильщика на складе для поставок припасов."
        : "Найми кочегара у печи для автоматической подачи угля.";
    return (
      "К отправлению: согрей " +
      this.served +
      " / " +
      B.unlockTrainGuests +
      " и иди в депо."
    );
  }
  override visible() {
    return this.phase === 1
      ? super.visible()
      : sites.filter(
          (s) =>
            s.id !== "defense" && !fortById(s.id) &&
            (s.id !== "train" || this.served >= B.unlockTrainGuests),
        );
  }
  override actions(id?: Place) {
    let a: { key: string; label: string }[] = [];
    if (id === "wood" && this.toolLevels.wood < 3)
      a.push({
        key: "axe",
        label:
          "Топоры " +
          (this.toolLevels.wood + 1) +
          " · " +
          toolPrice[this.toolLevels.wood] +
          " жет.",
      });
    if (id === "coal" && this.toolLevels.coal < 3)
      a.push({
        key: "pick",
        label:
          "Кирки " +
          (this.toolLevels.coal + 1) +
          " · " +
          toolPrice[this.toolLevels.coal] +
          " жет.",
      });

    if (id === "hall" && this.pack < 2 && !this.bottomless)
      a.push({ key: "pack", label: "Рюкзак +2 · 8 жет." });
    if (id === "hall" && this.pack >= 2 && !this.bottomless)
      a.push({ key: "bottomless", label: "Бездонный рюкзак · 150 жет." });
    if (this.phase >= 2 && id === "workshop" && this.sword < 3)
      a.push({ key: "sword", label: "Вращающийся меч · " + [24,45,80][this.sword] + " жет." });
    if (this.phase >= 2) {
      for (let j of Object.keys(roles) as Job[]) {
        let r = roles[j];
        if (r.home === id && !this.crew.some((w) => w.job === j))
          a.push({ key: j, label: r.name + " · " + r.cost + " жет." });
      }
      if (id === "store")
        a.push({ key: "deposit", label: "Сдать груз на склад" });
      if (id === "train" && this.crew.length >= 2)
        a.push({ key: "dispatch", label: "Подготовить линию" });
    }
    return a;
  }
  override purchase(key: string) {
    if (this.done || this.lost) return;
    const site = this.near(),
      a = this.actions(site?.id).find((v) => v.key === key);
    if (!site || !a) return;
    const pending = this.orderAt(site.id, key);
    if (pending) {
      this.zoneSelection = { site: site.id, key };
      return;
    }
    const cost = this.price(key);
    if (cost) {
      const c: Construction = {
        key,
        site: site.id,
        label: a.label.split(" · ")[0],
        progress: 0,
        total: units(cost),
        remaining: { ...cost },
      };
      this.construction.push(c);
      this.zoneSelection = { site: site.id, key };
      this.say("Площадка: стой рядом, чтобы вкладывать ресурсы.");
      return;
    }
    this.performPurchase(key,site.id);
  }
  protected performPurchase(key: string, _site?: Place) {
    if (key === "bottomless") { this.bottomless = true; this.say("Бездонный рюкзак · ∞"); return; }
    if (key === "sword") { this.sword++; this.say("Меч · " + this.sword); return; }
    if (key === "axe" || key === "pick") {
      const k: HarvestResource = key === "axe" ? "wood" : "coal";
      this.toolLevels[k] = Math.min(3, this.toolLevels[k] + 1);
      this.say(
        (k === "wood" ? "Топоры" : "Кирки") +
          ": " +
          this.toolLevels[k] +
          " · больше целей!",
      );
      return;
    }
    if (key === "pack") {
      this.pack++;
      this.say("Новый рюкзак · вместимость " + this.capacity);
      return;
    }
    if (key === "deposit") {
      this.say("Выгружаю припасы на склад");
      return;
    }
    if (key === "dispatch") {
      this.completeDispatch();
      return;
    }
    if (!(key in roles)) return;
    const job = key as Job;
    let r = roles[job];
    this.crew.push(hire(job));
    this.say(r.name + " выходит на смену!");
  }
  protected override extraWork(id: Place) {
    if (id === "store" && this.phase > 1) {
      const k = (["coal", "wood", "scrap"] as const).find(
        (k) => this.bag[k] > 0,
      );
      if (k) {
        this.bag[k]--;
        this.stock[k]++;
        this.fly(k, this.x, this.y - 25, POINTS.store.x, POINTS.store.y);
        this.say("На склад +1");
      }
    }
  }
  protected completeDispatch() {
    this.done = true;
    this.say("Линия открыта!");
  }
  override onService() {
    if (this.phase === 1 && this.served >= B.firstGuests) {
      this.phase = 2;
      this.clock = 0;
      this.heat = Math.min(100, this.heat + 22);
      this.say(
        "Глава II · поезд привёз брикеты (+22 тепла). Открыты вакансии!",
      );
    }
  }
  override get ending() {
    return this.lost
      ? super.ending
      : "Линия восстановлена, вокзал снова работает.";
  }
  override tick(dt: number, dx: number, dy: number) {
    super.tick(dt, dx, dy);
    if (this.lost || this.done) return;
    dt = Math.min(0.08, dt);
    this.visitPad(dt);
    this.supplyOrder(dt);
    if (this.phase === 1) return;
    for (let w of this.crew)
      stepWorker(
        w,
        dt,
        (u) => {
          if (u.job === "porter") {
            this.stock[u.cargo] += u.load;
            this.fly(u.cargo, u.x, u.y - 20, u.x + 15, u.y + 8);
          } else if (u.job === "stoker") {
            if (u.load <= 0) return;
            this.fly(
              "coal",
              u.x,
              u.y - 22,
              POINTS.stove.x,
              POINTS.stove.y - 17,
            );
            this.heat = Math.min(100, this.heat + 12.5 * u.load);
            this.fuelled = true;
          } else if (u.job === "cook") this.serve();
          else this.stock.scrap += u.load;
        },
        (u) => {
          if (u.cargo === "wood" || u.cargo === "coal") {
            // Crews use standard hand tools and draw from the same regenerating nodes.
            return this.gatherAt(u.x, u.y, u.cargo, 2, 65, false);
          }
          const n = Math.min(this.sourcePiles.scrap, 2);
          this.sourcePiles.scrap -= n;
          return n;
        },
      );
  }
}
