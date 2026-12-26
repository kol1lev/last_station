import { WORLD } from "./layout.ts";
import { taskDisplay, actionDisplay } from "./hud.ts";
import { FloatingStick } from "./joystick.ts";
import { metricsForPage } from "../analytics.ts";
import { readShift, persist, clearShift } from "./save.ts";
import { targetFor, stopLabel } from "./guidance.ts";
import { Diorama } from "./Diorama";
import Phaser from "phaser";
import { AlphaShift as Shift } from "./alpha.ts";
import { source } from "./core.ts";
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export class GameScene extends Phaser.Scene {
  private shift = new Shift();
  private metrics = metricsForPage();
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private diorama!: Diorama;
  private dest?: { x: number; y: number };
  private lastNotice = -1;
  private lastUI = "";
  private halted = false;
  private nextSave = 5;
  private finishedSaved = false;
  private noticeSince = 0;
  private stick!: FloatingStick;
  private actionSignature = "";
  constructor() {
    super("GameScene");
  }
  preload() {
    Diorama.preload(this);
  }
  create() {
    const resumed = readShift();
    this.shift = resumed ?? this.shift;
    this.metrics.begin(this.shift, !!resumed);
    this.nextSave = this.shift.age + 5;
    window.addEventListener("pagehide", () => persist(this.shift));
    const kb = this.input.keyboard;
    if (kb)
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as typeof this.keys;
    this.diorama = new Diorama(this);
    const ready = () => !this.halted && !this.shift.done && !this.shift.lost;
    this.stick = new FloatingStick(
      this.game.canvas,
      $("stick"),
      (x, y) => {
        let w = this.cameras.main.getWorldPoint(x, y);
        const pad = this.shift.pads.find(
          (p) => Math.hypot(p.x - w.x, p.y - w.y) < p.radius + 6,
        );
        if (pad) {
          this.dest = { x: pad.x, y: pad.y };
          return;
        }
        const node = this.shift
          .visible()
          .find(
            (s) => Math.abs(s.x - w.x) < 38 && w.y > s.y - 58 && w.y < s.y + 28,
          );
        if (node && this.shift.near()?.id === node.id) {
          const order = this.shift.construction.find((c) => c.site === node.id);
          if (order) {
            this.shift.purchase(order.key);
            return;
          }
        }
        this.dest = node ? { x: node.x, y: node.y } : w;
      },
      ready,
      (touch) => {
        this.dest = undefined;
        $("app").dataset.input = touch ? "touch" : "mouse";
      },
    );
    $("app").dataset.input = matchMedia("(pointer:coarse)").matches
      ? "touch"
      : "mouse";
    window.addEventListener("blur", () => {
      this.dest = undefined;
      this.input.keyboard?.resetKeys();
      this.stick.reset();
    });
    $("again").onclick = () => {
      this.metrics.finish(this.shift, "restart");
      clearShift();
      this.finishedSaved = false;
      this.nextSave = 5;
      this.shift = new Shift();
      this.metrics.begin(this.shift, false);
      this.dest = undefined;
      this.stick.reset();
      this.halted = false;
      this.lastUI = "";
      this.lastNotice = -1;
      this.renderUI();
    };
    $("resume").onclick = () => {
      this.halted = false;
      this.renderUI();
    };
    const toggle = () => {
      if (this.shift.done || this.shift.lost) return;
      this.halted = !this.halted;
      this.dest = undefined;
      this.stick.reset();
      this.input.keyboard?.resetKeys();
      this.renderUI();
    };
    $("pause").hidden = false;
    $("pause").onclick = toggle;
    window.addEventListener("keydown", (e: KeyboardEvent) => {
      if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
        e.preventDefault();
        toggle();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (
        document.hidden &&
        !this.halted &&
        !this.shift.done &&
        !this.shift.lost
      )
        toggle();
    });
    this.resize();
    this.scale.on("resize", () => this.resize());
    this.renderUI();
  }
  private resize() {
    const { width: w, height: h } = this.scale;
    // Match the avatar to the viewport; camera fills the entire screen and follows continuously.
    const z = Math.max(w / (w < h ? 385 : 700), h / (w < h ? 450 : 460));
    this.cameras.main
      .setBounds(0, 0, WORLD.width, WORLD.height)
      .setZoom(Math.max(0.65, z))
      .startFollow(this.diorama.actor, true, 0.1, 0.1, 0, 28);
  }
  private renderUI() {
    let m = this.shift;
    let site = m.near();
    let summary = [
      m.title,
      m.goal,
      m.battleHUD,
      m.coins,
      m.served,
      m.queue,
      Math.ceil(m.heat),
      m.bag.wood,
      m.bag.scrap,
      m.bag.coal,
      m.toolLevels.wood,
      m.toolLevels.coal,
      m.admission.reason,
      m.admission.slots,
      m.stoveBuild.wood,
      m.stoveBuild.scrap,
      m.construction.map((c) => c.key + ":" + c.progress),
      site?.id,
      m.fixed,
      m.crew.length,
      m.stock.coal,
      m.stock.wood,
      m.stock.scrap,
      m.done,
      m.lost,
      this.halted,
      m.actions(site?.id).map((a) => a.label),
    ].join("/");
    if (summary === this.lastUI) return;
    this.lastUI = summary;
    $("app").dataset.phase = String(m.phase);
    const task = taskDisplay(m);
    if ($("taskDisplay").innerHTML !== task) $("taskDisplay").innerHTML = task;
    $("axeLevel").hidden = m.toolLevels.wood === 0;
    $("axeLevel").textContent = "+" + m.toolLevels.wood;
    $("pickLevel").hidden = m.toolLevels.coal === 0;
    $("pickLevel").textContent = "+" + m.toolLevels.coal;
    const admission = m.admission;
    $("admitBadge").dataset.ready = String(admission.ready);
    $("admitBadge").dataset.reason = admission.reason;
    $("admitBadge").innerHTML =
      '<i class="icon ' +
      (admission.ready
        ? "check"
        : admission.reason === "cold"
          ? "cold"
          : admission.reason === "empty"
            ? "clock"
            : "repair") +
      '"></i>' +
      (admission.ready ? "<b>" + admission.slots + "</b>" : "");
    $("admitBadge").title = admission.ready
      ? "Есть тепло и пассажиры в очереди"
      : admission.reason === "cold"
        ? "Подложи уголь в печь"
        : admission.reason === "empty"
          ? "Пассажир пока не подошёл"
          : "Сначала почини печь";

    $("warmth").textContent = Math.ceil(m.heat) + "%";
    $("heatTrack").firstElementChild?.setAttribute(
      "style",
      "width:" + m.heat + "%",
    );
    $("tokens").textContent = String(m.coins);
    for (let k of ["wood", "scrap", "coal"] as const)
      $(k).textContent = String(m.bag[k]);
    $("guestCount").lastElementChild!.textContent = String(m.served);
    $("stock").hidden = m.phase < 2;
    $("stock").textContent =
      "Склад: " + m.stock.wood + " дос. · " + m.stock.scrap + " мет.";
    $("app").dataset.active = Number(
      m.age > 5 || m.bag.wood + m.bag.coal + m.bag.scrap > 0 || m.served > 0,
    ).toString();
    $("admitBadge").hidden = !m.fixed && site?.id !== "hall";
    $("admitBadge").setAttribute("aria-label", $("admitBadge").title);
    $("warmth").parentElement!.dataset.ignited = String(m.fixed && m.fuelled);
    $("warmth").parentElement!.title =
      m.fixed && m.fuelled
        ? "Запас тепла для приёма пассажиров"
        : "Запас тепла; печь пока не горит";
    for (let k of ["wood", "scrap", "coal"] as const) {
      const chip = $(k).parentElement!;
      chip.dataset.full = String(m.bag[k] >= m.capacityFor(k));
      chip.title =
        k === "wood"
          ? "Доски: " + m.bag[k] + "/" + m.capacityFor(k)
          : k === "coal"
            ? "Уголь: " + m.bag[k] + "/" + m.capacityFor(k)
            : "Металл: " + m.bag[k] + "/" + m.capacityFor(k);
    }

    let tgt = targetFor(m);
    $("route").textContent = "";
    $("route").title = "Маршрут: " + stopLabel(tgt);
    $("route").setAttribute("aria-label", $("route").title);
    ($("route") as HTMLButtonElement).disabled =
      this.halted || m.done || m.lost;
    $("route").onclick = () => {
      if (this.halted || m.lost || m.done) return;
      let s = m.visible().find((p) => p.id === targetFor(m));
      if (s) this.dest = { x: s.x, y: s.y };
    };
    let nav = $("stops");
    let listed = m
      .visible()
      .map((s) => s.id)
      .join();
    if (nav.dataset.list !== listed) {
      nav.dataset.list = listed;
      nav.replaceChildren();
      for (let place of m.visible()) {
        let b = document.createElement("button");
        b.dataset.place = place.id;
        b.textContent = place.name;
        b.onclick = () => {
          if (this.halted || this.shift.lost || this.shift.done) return;
          this.dest = { x: place.x, y: place.y };
          ($("plan") as HTMLDetailsElement).open = false;
        };
        nav.append(b);
      }
    }
    $("goal").textContent = m.goal;
    $("chapter").textContent = "0" + m.phase + "/3";
    $("chapter").title = m.title;
    $("readout").textContent =
      "Тепло " +
      Math.ceil(m.heat) +
      "% · Жетоны " +
      m.coins +
      "\nУголь " +
      m.bag.coal +
      " · Доски " +
      m.bag.wood +
      " · Металл " +
      m.bag.scrap +
      (m.phase > 1
        ? " · Склад: " + m.stock.wood + " дос. / " + m.stock.scrap + " мет."
        : "");
    $("dispatch").hidden = !m.battle;
    $("dispatch").textContent = m.battle
      ? m.battle.clear
        ? "✓"
        : m.battle.between
          ? Math.max(0, Math.ceil(m.battle.rest)) + "с"
          : "!"
      : "";
    $("dispatch").title = m.battleHUD;
    $("hint").textContent = site
      ? site.name +
        " · " +
        (source(site.id)
          ? "заготовка"
          : site.id === "hall"
            ? "очередь: " + m.queue
            : site.id === "stove" && !m.fixed
              ? "ремонт: 2 доски, 1 металл"
              : "дежурная точка")
      : "";
    let actions = $("actions");
    const choices = this.halted || m.lost || m.done ? [] : m.actions(site?.id);
    const display = choices.map((a) => {
      const c = site ? m.orderAt(site.id, a.key) : undefined;
      return {
        ...a,
        text: c ? c.label + " " + c.progress + "/" + c.total : a.label,
        pending: !!c,
      };
    });
    const sig = JSON.stringify(display);
    // Keep the DOM buttons (and mobile finger target) stable while thermal counters update.
    if (sig !== this.actionSignature) {
      const scroll = actions.scrollLeft;
      this.actionSignature = sig;
      actions.replaceChildren();
      for (const a of display) {
        let b = document.createElement("button");
        b.dataset.action = a.key;
        b.dataset.pending = String(a.pending);
        b.innerHTML = actionDisplay(m, a.key, a.text, a.label);
        b.setAttribute("aria-label", a.text);
        b.title = a.text;
        b.onclick = () => {
          if (this.halted || this.shift.lost || this.shift.done) return;
          this.shift.purchase(a.key);
          this.renderUI();
        };
        actions.append(b);
      }
      actions.scrollLeft = scroll;
    }
    $("modal").hidden = !m.done && !m.lost && !this.halted;
    if (!$("modal").hidden) {
      $("modal").querySelector("h2")!.textContent = this.halted
        ? "Пауза"
        : m.outcome;
      $("modal").querySelector("p")!.textContent = this.halted
        ? "Смена остановлена."
        : m.ending;
      $("resume").hidden = !this.halted;
    }
  }
  update(_t: number, ms: number) {
    const m = this.shift;
    let dx = 0,
      dy = 0;
    if (!this.halted && !m.lost && !m.done) {
      let k = this.keys;
      if (k) {
        dx = +(k.D.isDown || k.RIGHT.isDown) - +(k.A.isDown || k.LEFT.isDown);
        dy = +(k.S.isDown || k.DOWN.isDown) - +(k.W.isDown || k.UP.isDown);
      }
      if (dx || dy) {
        this.dest = undefined;
        this.stick.reset();
        $("app").dataset.input = "mouse";
      } else if (Math.hypot(this.stick.vector.x, this.stick.vector.y) > 0.03) {
        dx = this.stick.vector.x;
        dy = this.stick.vector.y;
        this.dest = undefined;
      }
      if (dx || dy) this.dest = undefined;
      else if (this.dest) {
        dx = this.dest.x - m.x;
        dy = this.dest.y - m.y;
        if (Math.hypot(dx, dy) < 5) {
          dx = dy = 0;
          this.dest = undefined;
        } else {
          const d = Math.hypot(dx, dy);
          dx /= d;
          dy /= d;
        }
      }
      m.tick(ms / 1000, dx, dy);
    }
    this.metrics.observe(m);
    if (m.age >= this.nextSave) {
      persist(m);
      this.nextSave = m.age + 5;
    }
    if ((m.done || m.lost) && !this.finishedSaved) {
      persist(m);
      this.finishedSaved = true;
    }
    this.diorama.render(
      m,
      !!(dx || dy),
      this.halted || m.done || m.lost,
      this.dest,
    );
    if (m.noticeId !== this.lastNotice) {
      this.lastNotice = m.noticeId;
      this.noticeSince = m.age;
      $("toast").textContent = "";
    }
    if (m.age - this.noticeSince > 2.4) $("toast").textContent = "";
    this.renderUI();
  }
}
