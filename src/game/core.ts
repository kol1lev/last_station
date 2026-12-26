import { B } from "./balance.ts";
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
  { id: "coal", name: "Уголь", x: 184, y: 205 },
  { id: "wood", name: "Доски", x: 354, y: 456 },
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
  y = 210;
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
  fuelled = false;
  done = false;
  lost = false;
  notice = "Печь погасла. Подбери две доски и металл.";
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
      ? "Почини печь: 2 доски + 1 металл."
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
      this.x = Math.max(43, Math.min(920, this.x + (dx / len) * B.speed * dt));
      this.y = Math.max(90, Math.min(512, this.y + (dy / len) * B.speed * dt));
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
    const site = this.near();
    if (site?.id !== this.last) {
      this.last = site?.id ?? "";
      this.work = 0;
    }
    if (!site) return;
    this.work += dt;
    if (this.work < B.actionSec) return;
    this.work = 0;
    const id = site.id;
    if (source(id)) {
      if (this.bag[id] < this.capacity) {
        this.bag[id]++;
        this.say("+1 · " + site.name);
      }
      return;
    }
    if (id === "stove") {
      if (!this.fixed) {
        if (this.bag.wood >= 2 && this.bag.scrap >= 1) {
          this.bag.wood -= 2;
          this.bag.scrap--;
          this.fixed = true;
          this.heat = 28;
          this.say("Печь починена! Теперь ей нужен уголь.");
        }
        return;
      }
      if (this.bag.coal && this.heat < 96) {
        this.bag.coal--;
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
    if (
      !this.done &&
      !this.lost &&
      this.fixed &&
      this.fuelled &&
      this.queue > 0 &&
      this.heat >= 10
    ) {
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
