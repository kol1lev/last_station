import { POINTS, WORLD } from "./layout.ts";
import { B } from "./balance.ts";
/** Railway siege: deterministic waves, mobile fantasy enemies and a final evacuation. No timers outside Shift.tick. */
export const WAVES = 7;
export interface IceBeast {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
}
export interface Defence {
  name: string;
  wood: number;
  scrap: number;
  coins: number;
}
export const blueprints: Record<string, Defence> = {
  wall: { name: "Частокол", wood: 3, scrap: 0, coins: 6 },
  gate: { name: "Ворота", wood: 2, scrap: 1, coins: 8 },
  tower: { name: "Тепловая башня", wood: 2, scrap: 3, coins: 12 },
  guard: { name: "Дозорный", wood: 0, scrap: 0, coins: 12 },
  patch: { name: "Ремонт ограды", wood: 2, scrap: 1, coins: 0 },
  cart: { name: "Грузовая дрезина", wood: 3, scrap: 2, coins: 14 },
};
export const trainParts = [
  "Стрелочный перевод",
  "Северные рельсы",
  "Паровой котёл",
  "Сцепка вагонов",
  "Тормозная магистраль",
];
export const partCost = (i: number): Defence => ({
  name: trainParts[i] ?? "Рейс готов",
  wood: 2 + Math.floor(i / 2),
  scrap: 2 + i,
  coins: 7 + 3 * i,
});
export class Battle {
  boarding = false;
  wave = 0;
  rest: number = B.openingAlarmSec;
  inspectedWave = 0;
  aliveTime = 0;
  integrity = 90;
  walls = 0;
  gates = 0;
  towers = 0;
  guards = 0;
  repair = 0;
  cart = false;
  cartPhase = 0;
  cartTrips = 0;
  departure = -1;
  won = false;
  failed = false;
  monsters: IceBeast[] = [];
  private nextId = 0;
  private pending = 0;
  private spawnDelay = 0;
  private engaged = false;
  lampCooldown = 0;
  flash = 0;
  lastHit = 0;
  get maxHP() {
    return 100 + this.walls * 28 + this.gates * 15;
  }
  get between() {
    return !this.engaged;
  }
  get clear() {
    return this.wave === WAVES && !this.engaged;
  }
  get canBoard() {
    return (
      this.wave === WAVES - 1 &&
      this.between &&
      this.repair === trainParts.length &&
      !this.boarding
    );
  }
  get embarkable() {
    return this.clear && this.repair >= trainParts.length && this.departure < 0;
  }
  build(k: string) {
    if (k === "wall") {
      this.walls++;
      this.integrity = Math.min(this.maxHP, this.integrity + 35);
    } else if (k === "gate") {
      this.gates++;
      this.integrity = Math.min(this.maxHP, this.integrity + 20);
    } else if (k === "tower") this.towers++;
    else if (k === "guard") this.guards++;
    else if (k === "patch")
      this.integrity = Math.min(this.maxHP, this.integrity + 40);
    else if (k === "cart") this.cart = true;
  }
  beam() {
    if (this.lampCooldown > 0 || this.monsters.length === 0) return false;
    this.lampCooldown = 7;
    this.flash = 0.65;
    for (let m of this.monsters) m.hp -= 13;
    this.monsters = this.monsters.filter((m) => m.hp > 0);
    return true;
  }
  private spawn() {
    let i = this.nextId++;
    let y = [140, 330, 580, 190, 450, 710][i % 6];
    let x = i % 3 === 1 ? POINTS.hall.x - 420 : POINTS.hall.x + 460;
    let hp = 16 + this.wave * 4;
    this.monsters.push({
      id: i,
      x,
      y,
      hp,
      maxHp: hp,
      speed: 20 + this.wave * 1.2 + (i % 3) * 2,
    });
  }
  tick(
    dt: number,
    onWave: (msg: string, reward: number) => void,
    deliver: () => void,
  ) {
    if (this.won || this.failed) return;
    this.aliveTime += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.lampCooldown = Math.max(0, this.lampCooldown - dt);
    if (this.departure >= 0) {
      this.departure = Math.min(1, this.departure + dt / 9);
      if (this.departure === 1) this.won = true;
      return;
    }
    if (this.cart) {
      this.cartPhase += dt / 28;
      if (this.cartPhase >= 1) {
        this.cartPhase -= 1;
        this.cartTrips++;
        deliver();
      }
    }
    if (
      !this.engaged &&
      !this.clear &&
      (this.wave < WAVES - 1 || this.boarding)
    ) {
      this.rest -= dt;
      if (this.rest <= 0) {
        this.engaged = true;
        this.wave++;
        this.pending = 3 + this.wave;
        this.spawnDelay = 0;
        onWave(
          "Метель " + this.wave + " / " + WAVES + " · твари на подходе!",
          0,
        );
      }
    }
    if (this.engaged && this.pending > 0) {
      this.spawnDelay -= dt;
      if (this.spawnDelay <= 0) {
        this.spawn();
        this.pending--;
        this.spawnDelay = 2.25;
      }
    }
    let ax = POINTS.hall.x + 2,
      ay = POINTS.hall.y + 30;
    let priority: IceBeast | undefined,
      nearest = Infinity;
    for (let m of this.monsters) {
      let dx = ax - m.x,
        dy = ay - m.y,
        d = Math.hypot(dx, dy);
      if (d > 55) {
        const speed = m.speed / (d < 135 ? 1 + this.gates * 0.18 : 1);
        m.x += (dx / d) * speed * dt;
        m.y += (dy / d) * speed * dt;
      } else {
        this.integrity -=
          (dt * (1.5 + 0.18 * this.wave)) / (1 + this.walls * 0.25);
        this.lastHit = this.aliveTime;
      }
      if (d < nearest) {
        nearest = d;
        priority = m;
      }
    }
    if (priority && nearest < 195) {
      let power =
        this.towers * 3.2 +
        (nearest < 110 ? this.guards * 2.6 : 0) +
        (nearest < 70 ? 0.85 : 0);
      priority.hp -= dt * power;
      this.monsters = this.monsters.filter((m) => m.hp > 0);
    }
    if (this.integrity <= 0) {
      this.integrity = 0;
      this.failed = true;
      return;
    }
    if (this.engaged && !this.pending && !this.monsters.length) {
      this.engaged = false;
      this.rest = B.waveRestSec;
      onWave("Отбой! В бригаде пополнение запасов.", 5 + this.wave);
    }
  }
}
