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
  override get capacity() {
    return B.capacity + this.pack * 2;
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
            s.id !== "defense" &&
            (s.id !== "train" || this.served >= B.unlockTrainGuests),
        );
  }
  override actions(id?: Place) {
    let a: { key: string; label: string }[] = [];
    if (id === "hall" && this.pack < 2 && this.coins >= 8)
      a.push({ key: "pack", label: "Рюкзак +2 · 8 жет." });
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
    let available = this.actions(this.near()?.id);
    if (!available.some((a) => a.key === key)) return;
    if (key === "pack") {
      if (this.coins >= 8) {
        this.coins -= 8;
        this.pack++;
        this.say("Новый рюкзак · вместимость " + this.capacity);
      }
      return;
    }
    if (key === "deposit") {
      let n = 0;
      for (let k of ["coal", "scrap", "wood"] as const) {
        n += this.bag[k];
        this.stock[k] += this.bag[k];
        this.bag[k] = 0;
      }
      this.say(n ? "На складе +" + n + " припасов" : "Рюкзак пуст");
      return;
    }
    if (key === "dispatch") {
      this.completeDispatch();
      return;
    }
    if (!(key in roles)) return;
    const job = key as Job;
    let r = roles[job];
    if (this.coins < r.cost) {
      this.say("Не хватает жетонов: ещё " + (r.cost - this.coins));
      return;
    }
    this.coins -= r.cost;
    this.crew.push(hire(job));
    this.say(r.name + " выходит на смену!");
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
    if (this.lost || this.done || this.phase === 1) return;
    dt = Math.min(0.08, dt);
    for (let w of this.crew)
      stepWorker(w, dt, (u) => {
        if (u.job === "porter") this.stock[u.cargo] += 2;
        else if (u.job === "stoker") {
          this.heat = Math.min(100, this.heat + 25);
          this.fuelled = true;
        } else if (u.job === "cook") this.serve();
        else this.stock.scrap += 2;
      });
  }
}
