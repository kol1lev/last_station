import { B } from "./balance.ts";
import { Shift } from "./model.ts";
import { sites, type Place, type Source } from "./core.ts";
import {
  Battle,
  WAVES,
  blueprints,
  trainParts,
  partCost,
  type Defence,
} from "./battle.ts";
const abbreviated = (p: Defence) =>
  [
    p.wood ? p.wood + " дос." : "",
    p.scrap ? p.scrap + " мет." : "",
    p.coins ? p.coins + " жет." : "",
  ]
    .filter(Boolean)
    .join(" / ");
export class AlphaShift extends Shift {
  runId: string =
    globalThis.crypto?.randomUUID?.() ??
    Math.random().toString(36).slice(2) + "-" + Date.now().toString(36);
  battle: Battle | undefined;
  override get title(): string {
    return this.phase < 3 ? super.title : "03 / ПОСЛЕДНИЙ РЕЙС";
  }
  protected override completeDispatch() {
    this.phase = 3;
    this.battle = new Battle();
    this.stock.wood += 6;
    this.stock.scrap += 5;
    this.coins += 12;
    this.say(
      "Глава III · В депо есть аварийный запас. Поставь башню у бастионов!",
    );
  }
  override visible() {
    if (this.phase < 3)
      return super
        .visible()
        .filter((s) => s.id !== "siding" && s.id !== "yardCart");
    return sites;
  }
  override get goal(): string {
    let b = this.battle;
    if (!b) return super.goal;
    if (b.departure >= 0) return "Посадка окончена. Поезд отправляется!";
    if (b.canBoard)
      return "Начни посадку в депо: во время неё накроет последняя метель.";
    if (b.boarding && !b.clear)
      return "Посадка идёт! Защити пассажиров от последней волны.";
    if (b.embarkable)
      return "Путь свободен: отправь эвакуационный поезд из депо.";
    if (!b.towers) return "Метель близко! Построй тепловую башню у бастионов.";
    if (b.integrity < 45) return "Ограда повреждена! Почини её у бастионов.";
    if (b.repair < trainParts.length)
      return "Восстанови «" + trainParts[b.repair] + "» в депо.";
    return "Депо готово. Удержи вокзал до отбоя последней метели.";
  }
  override get outcome(): string {
    return this.battle?.failed
      ? "Вокзал замело"
      : this.done
        ? "Северная линия спасена"
        : super.outcome;
  }
  override get ending(): string {
    if (this.battle?.failed)
      return "Ледяные твари добрались до вокзала. Строй тепловые башни и ворота заранее, ремонтируй ограду между атаками.";
    if (this.done)
      return (
        "Поезд увёз пассажиров за линию метели. За смену согрето: " +
        this.served +
        ". Отбито волн: " +
        this.battle?.wave +
        "."
      );
    return super.ending;
  }
  private available(k: Source) {
    return this.stock[k] + this.bag[k];
  }
  canAfford(p: Defence) {
    return (
      this.available("wood") >= p.wood &&
      this.available("scrap") >= p.scrap &&
      this.coins >= p.coins
    );
  }
  private pay(p: Defence) {
    if (!this.canAfford(p)) {
      let need = [
        Math.max(0, p.wood - this.available("wood")) + " дос.",
        Math.max(0, p.scrap - this.available("scrap")) + " мет.",
        Math.max(0, p.coins - this.coins) + " жет.",
      ].filter((x) => !x.startsWith("0 "));
      this.say(
        "Не хватает: " + need.join(", ") + ". Материалы есть на разъезде.",
      );
      return false;
    }
    for (let k of ["wood", "scrap"] as const) {
      let n = Math.min(this.bag[k], p[k]);
      this.bag[k] -= n;
      this.stock[k] -= p[k] - n;
    }
    this.coins -= p.coins;
    return true;
  }
  get inspection(): Place | undefined {
    const b = this.battle;
    if (
      !b ||
      !b.between ||
      b.wave < 1 ||
      b.wave > 5 ||
      b.inspectedWave === b.wave
    )
      return;
    return (["siding", "workshop", "yardCart", "store", "stove"] as const)[
      b.wave - 1
    ];
  }
  override actions(id?: Place) {
    let b = this.battle;
    if (!b) return super.actions(id);
    if (b.departure >= 0) return [];
    let a = super.actions(id).filter((v) => v.key !== "dispatch");
    if (this.inspection && id === this.inspection)
      a.push({
        key: "inspect",
        label: "Осмотреть линию · +2 металла, +12 щита",
      });
    if (id === "defense") {
      for (let [key, p] of Object.entries(blueprints)) {
        if (
          key === "cart" ||
          (key === "patch" && b.integrity >= b.maxHP - 1) ||
          (key === "wall" && b.walls >= 3) ||
          (key === "gate" && b.gates >= 2) ||
          (key === "tower" && b.towers >= 4) ||
          (key === "guard" && b.guards >= 4)
        )
          continue;
        a.push({ key, label: p.name + " · " + abbreviated(p) });
      }
      if (b.monsters.length)
        a.push({
          key: "beam",
          label:
            b.lampCooldown > 0
              ? "Прожектор: " + Math.ceil(b.lampCooldown) + " с"
              : "Включить прожектор",
        });
    }
    if (id === "train") {
      if (b.repair < trainParts.length) {
        let p = partCost(b.repair);
        a.push({
          key: "repair",
          label: "Восстановить: " + p.name + " · " + abbreviated(p),
        });
      }
      if (b.canBoard)
        a.push({ key: "board", label: "Начать посадку: финальная волна" });
      if (b.embarkable) a.push({ key: "depart", label: "Дать отправление!" });
    }
    if (id === "yardCart" && !b.cart) {
      let p = blueprints.cart;
      a.push({ key: "cart", label: "Запустить дрезину · " + abbreviated(p) });
    }
    return a;
  }
  override purchase(key: string) {
    if (this.done || this.lost) return;
    let b = this.battle;
    if (!b) return super.purchase(key);
    if (!this.actions(this.near()?.id).some((a) => a.key === key)) return;
    if (key === "inspect") {
      b.inspectedWave = b.wave;
      this.stock.scrap += 2;
      b.integrity = Math.min(b.maxHP, b.integrity + 12);
      this.say("Обход завершён: запас металла +2, щит +12");
      return;
    }
    if (key === "beam") {
      if (b.beam()) this.say("Прожектор отогнал ледяных тварей!");
      return;
    }
    if (key === "repair") {
      const p = partCost(b.repair);
      if (this.pay(p)) {
        b.repair++;
        this.say(
          p.name + " восстановлен · " + b.repair + " / " + trainParts.length,
        );
      }
      return;
    }
    if (key === "board") {
      if (b.canBoard) {
        b.boarding = true;
        b.rest = B.boardingAlarmSec;
        this.say("Люди идут к вагонам. Обороняй вокзал до отбоя!");
      }
      return;
    }
    if (key === "depart") {
      if (b.embarkable) {
        b.departure = 0;
        this.say("Отправление! Держитесь крепче.");
      }
      return;
    }
    const d = blueprints[key];
    if (d) {
      if (this.pay(d)) {
        b.build(key);
        this.say(d.name + " · готово");
      }
      return;
    }
    return super.purchase(key);
  }
  protected override extraWork(id: Place) {
    if (id === "siding" && this.battle) {
      const before = this.bag.wood + this.bag.scrap;
      this.bag.wood = Math.min(this.capacity, this.bag.wood + 1);
      this.bag.scrap = Math.min(this.capacity, this.bag.scrap + 1);
      if (before < this.bag.wood + this.bag.scrap)
        this.say("Разъезд · +материал в рюкзак");
    }
  }
  override tick(dt: number, dx: number, dy: number) {
    if (this.lost || this.done) return;
    dt = Math.min(0.08, dt);
    if (this.battle && this.battle.departure >= 0) {
      this.age += dt;
      this.battle.tick(
        dt,
        () => {},
        () => {},
      );
      if (this.battle.won) this.done = true;
      return;
    }
    super.tick(dt, dx, dy);
    let b = this.battle;
    if (this.done || this.lost || !b) return;
    b.tick(
      dt,
      (msg, n) => {
        if (n) {
          this.stock.wood += 2;
          this.stock.scrap += 2;
          this.coins += n;
        }
        this.say(msg);
      },
      () => {
        this.stock.wood += 3;
        this.stock.scrap += 3;
      },
    );
    if (b.failed) this.lost = true;
  }
  get battleHUD() {
    let b = this.battle;
    if (!b) return "";
    const countdown = b.clear
      ? "Путь открыт"
      : b.wave === 6 && b.between && !b.boarding
        ? "Ждём посадку"
        : b.between
          ? "До метели " + Math.max(0, Math.ceil(b.rest)) + "с"
          : "Атака!";
    return (
      "Волна " +
      b.wave +
      "/" +
      WAVES +
      " · " +
      countdown +
      " · Щит " +
      Math.ceil(b.integrity) +
      "/" +
      b.maxHP +
      " · Поезд " +
      b.repair +
      "/5" +
      (this.inspection
        ? " · Обход: " + sites.find((s) => s.id === this.inspection)?.name
        : "")
    );
  }
}
