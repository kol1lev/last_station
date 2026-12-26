import {
  createNodes,
  harvestRadius,
  harvestInterval,
  regrowNodes,
  type GatherNode,
  type Strike,
  type HarvestResource,
} from "./harvest.ts";
import { B } from "./balance.ts";
import {
  walkPassenger,
  type Passenger,
  type Transfer,
  type Resource,
} from "./physical.ts";
export type Source = "coal" | "wood" | "scrap";
export type Place =
  | Source
  | "stove"
  | "hall"
  | "workshop"
  | "store"
  | "canteen"
  | "defense"
  | "train"
  | "siding"
  | "yardCart";
export type Site = { id: Place; name: string; x: number; y: number };
export const sites: Site[] = [
  { id: "coal", name: "Карьер", x: 184, y: 205 },
  { id: "wood", name: "Лес", x: 354, y: 456 },
  { id: "scrap", name: "Металл", x: 755, y: 393 },
  { id: "stove", name: "Печь", x: 433, y: 283 },
  { id: "hall", name: "Вокзал", x: 588, y: 210 },
  { id: "workshop", name: "Мастерская", x: 181, y: 355 },
  { id: "store", name: "Склад", x: 584, y: 461 },
  { id: "canteen", name: "Столовая", x: 776, y: 243 },
  { id: "defense", name: "Бастионы", x: 877, y: 461 },
  { id: "train", name: "Депо", x: 801, y: 129 },
  { id: "siding", name: "Разъезд", x: 87, y: 132 },
  { id: "yardCart", name: "Дрезина", x: 320, y: 129 },
];
export const source = (id: Place): id is Source =>
  id === "wood" || id === "coal" || id === "scrap";
export class CoreShift {
  x = 350;
  y = 320;
  age = 0;
  heat = 85;
  coins = 0;
  served = 0;
  queue = 2;
  clock = 0;
  work = 0;
  last = "";
  bag = { coal: 0, wood: 0, scrap: 0 };
  fixed = false;
  stoveBuild = { wood: 0, scrap: 0 };
  // Wood and coal are supplied by independently depleted trees and rocks. The old piles remain for scrap only.
  sourcePiles = { wood: 9, coal: 9, scrap: 9 };
  nodes: GatherNode[] = createNodes();
  toolLevels: Record<HarvestResource, number> = { wood: 0, coal: 0 };
  strikes: Strike[] = [];
  private strikeSeq = 0;
  private miningClock = 0;
  capacityFor(k: Source) {
    return this.capacity + (k === "scrap" ? 0 : this.toolLevels[k] * 3);
  }
  get admission() {
    const readyPassengers = this.passengers.filter(
      (p) => p.state === "wait",
    ).length;
    const reason = !this.fixed
      ? "repair"
      : !this.fuelled || this.heat < 10
        ? "cold"
        : !readyPassengers
          ? "empty"
          : "ready";
    return {
      ready: reason === "ready",
      reason,
      queue: this.queue,
      slots:
        reason === "ready"
          ? Math.min(readyPassengers, Math.floor((this.heat - 2) / 8))
          : 0,
    } as const;
  }
  private attackNode(n: GatherNode, x: number, y: number) {
    n.hp = Math.max(0, n.hp - 1);
    if (n.hp === 0) n.regrow = n.resource === "wood" ? 10 : 9;
    this.strikes.push({
      seq: ++this.strikeSeq,
      age: this.age,
      node: n.id,
      resource: n.resource,
      x: n.x,
      y: n.y,
      actorX: x,
      actorY: y,
    });
    while (this.strikes.length > 20) this.strikes.shift();
    this.fly(n.resource, n.x, n.y - 22, x, y - 18);
  }
  gatherAt(
    x: number,
    y: number,
    resource: HarvestResource,
    count: number,
    range = 52,
  ): number {
    const candidates = this.nodes
      .filter(
        (n) =>
          n.resource === resource &&
          n.hp > 0 &&
          Math.hypot(n.x - x, n.y - y) <= range,
      )
      .sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      );
    let taken = 0;
    for (let n of candidates.slice(0, count)) {
      this.attackNode(n, x, y);
      taken++;
    }
    return taken;
  }
  private gather(dt: number) {
    const chosen = this.nodes
      .filter(
        (n) =>
          n.hp > 0 &&
          this.bag[n.resource] < this.capacityFor(n.resource) &&
          Math.hypot(n.x - this.x, n.y - this.y) <=
            harvestRadius(this.toolLevels[n.resource]),
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - this.x, a.y - this.y) -
          Math.hypot(b.x - this.x, b.y - this.y),
      )[0];
    if (!chosen) {
      this.miningClock = 0;
      return;
    }
    const k = chosen.resource,
      level = this.toolLevels[k];
    this.miningClock += dt;
    if (this.miningClock < harvestInterval(level)) return;
    this.miningClock = 0;
    const count = Math.min(1 + level, this.capacityFor(k) - this.bag[k]);
    const took = this.gatherAt(this.x, this.y, k, count, harvestRadius(level));
    if (took) {
      this.bag[k] += took;
      this.say("+" + took + " · " + (k === "wood" ? "Доски" : "Уголь"));
    }
  }

  private restockClock = 0;

  transfer?: Transfer;
  transfers: Transfer[] = [];
  private transferId = 0;
  passengers: Passenger[] = [];
  private nextPassenger = 1;
  resetPassengerIds() {
    this.nextPassenger = Math.max(0, ...this.passengers.map((p) => p.id)) + 1;
  }
  fly(
    resource: Resource,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ) {
    this.transfer = {
      fromX,
      fromY,
      toX,
      toY,
      resource,
      seq: ++this.transferId,
      age: this.age,
    };
    this.transfers.push(this.transfer);
    if (this.transfers.length > 12) this.transfers.shift();
  }
  private crowd(dt: number) {
    this.passengers = this.passengers.filter(
      (p) => p.state !== "leave" || p.x > 505,
    );
    let waiting = this.passengers.filter((p) => p.state !== "leave");
    while (waiting.length < this.queue && this.passengers.length < 25) {
      const p: Passenger = {
        id: this.nextPassenger++,
        x: 675 + (waiting.length % 2) * 17,
        y: 95,
        state: "arrive",
      };
      this.passengers.push(p);
      waiting.push(p);
    }
    for (let [i, p] of waiting.entries()) {
      const x = 613 + (i % 2) * 22,
        y = 235 + Math.floor(i / 2) * 19;
      if (walkPassenger(p, x, y, dt)) p.state = "wait";
      else if (p.state === "wait") p.state = "arrive";
    }
    for (const p of this.passengers)
      if (p.state === "leave") walkPassenger(p, 498, 166, dt);
  }
  fuelled = false;
  done = false;
  lost = false;
  notice = "Добыча: подойди к дереву или камню.";
  noticeId = 1;
  say(s: string) {
    this.notice = s;
    this.noticeId++;
  }
  visible() {
    return sites.slice(0, 5);
  }
  near() {
    return this.visible().find(
      (s) => Math.hypot(this.x - s.x, this.y - s.y) < B.reach,
    );
  }
  get capacity(): number {
    return B.capacity;
  }
  get arrivalSec(): number {
    return B.firstArrivalSec;
  }
  get drain(): number {
    return this.fixed ? 0.42 : 0.33;
  }
  get title(): string {
    return "01 / ПЕРВЫЙ ОГОНЬ";
  }
  get goal() {
    return !this.fixed
      ? "Почини печь: доски " +
          this.stoveBuild.wood +
          "/2 · металл " +
          this.stoveBuild.scrap +
          "/1"
      : this.served === 0
        ? "Принеси уголь к печи, затем подойди к вокзалу."
        : "Согрей пассажиров: " + this.served + " / 5";
  }
  get outcome(): string {
    return this.lost ? "Огонь погас" : "Перрон спасён";
  }
  get ending(): string {
    return this.lost
      ? "Смена окончилась: не осталось тепла. Уголь можно носить заранее."
      : "Пять пассажиров пережили метель. Начни новую смену, чтобы улучшить маршрут.";
  }
  actions(_id?: Place): { key: string; label: string }[] {
    return [];
  }
  purchase(_key: string) {}
  tick(dt: number, dx: number, dy: number) {
    if (this.done || this.lost) return;
    dt = Math.min(0.08, dt);
    this.age += dt;
    let len = Math.hypot(dx, dy);
    if (len) {
      this.x = Math.max(
        43,
        Math.min(920, this.x + (dx / Math.max(1, len)) * B.speed * dt),
      );
      this.y = Math.max(
        90,
        Math.min(512, this.y + (dy / Math.max(1, len)) * B.speed * dt),
      );
    }
    this.heat = Math.max(0, this.heat - this.drain * dt);
    if (this.heat <= 0) {
      this.lost = true;
      return;
    }
    this.clock += dt;
    if (this.clock > this.arrivalSec) {
      this.clock = 0;
      this.queue = Math.min(B.maxQueue, this.queue + 1);
    }
    this.restockClock += dt;
    if (this.restockClock >= 1.1) {
      this.restockClock = 0;
      this.sourcePiles.scrap = Math.min(9, this.sourcePiles.scrap + 1);
    }
    regrowNodes(this.nodes, dt);
    this.gather(dt);
    this.crowd(dt);
    const site = this.near();
    if (site?.id !== this.last) {
      this.last = site?.id ?? "";
      this.work = 0;
    }
    if (!site) return;
    this.work += dt;
    if (
      this.work <
      (source(site.id) || site.id === "siding"
        ? B.pickupSec
        : site.id === "stove" || site.id === "store"
          ? B.unloadSec
          : B.actionSec)
    )
      return;
    this.work = 0;
    const id = site.id;
    if (id === "wood" || id === "coal") return;
    if (id === "scrap") {
      if (this.bag[id] < this.capacity && this.sourcePiles[id] > 0) {
        this.sourcePiles[id]--;
        this.bag[id]++;
        this.fly(id, site.x, site.y - 25, this.x, this.y - 15);
        this.say("+1 · " + site.name);
      }
      return;
    }
    if (id === "stove") {
      if (!this.fixed) {
        const material =
          this.stoveBuild.wood < 2 && this.bag.wood > 0
            ? "wood"
            : this.stoveBuild.scrap < 1 && this.bag.scrap > 0
              ? "scrap"
              : undefined;
        if (material) {
          this.bag[material]--;
          this.stoveBuild[material]++;
          this.fly(material, this.x, this.y - 22, site.x, site.y);
          if (this.stoveBuild.wood === 2 && this.stoveBuild.scrap === 1) {
            this.fixed = true;
            this.heat = 28;
            this.say("Печь починена! Теперь ей нужен уголь.");
          } else
            this.say(
              "Ремонт печи: " +
                (this.stoveBuild.wood + this.stoveBuild.scrap) +
                "/3",
            );
        }
        return;
      }
      if (this.bag.coal && this.heat < 96) {
        this.bag.coal--;
        this.fly("coal", this.x, this.y - 20, site.x, site.y - 18);
        this.fuelled = true;
        this.heat = Math.min(100, this.heat + B.coalHeat);
        this.say("Огонь разгорелся · +18 тепла");
      }
      return;
    }
    if (id === "hall") this.serve();
    else this.extraWork(id);
  }
  protected extraWork(_id: Place) {}
  serve() {
    if (!this.done && !this.lost && this.admission.ready) {
      const p = this.passengers.find((p) => p.state === "wait")!;
      p.state = "leave";
      this.fly("coin", p.x, p.y - 24, this.x, this.y - 32);
      this.queue--;
      this.heat -= B.passengerHeat;
      this.served++;
      this.coins += B.passengerPay;
      this.say("Пассажир в тепле · +6 жетонов");
      this.onService();
      return true;
    }
    return false;
  }
  onService() {
    if (this.served >= B.firstGuests) this.done = true;
  }
}
