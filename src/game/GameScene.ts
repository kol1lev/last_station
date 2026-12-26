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
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (!this.halted && !this.shift.done && !this.shift.lost) {
        let w = this.cameras.main.getWorldPoint(p.x, p.y);
        const node = this.shift
          .visible()
          .find(
            (s) => Math.abs(s.x - w.x) < 45 && w.y > s.y - 67 && w.y < s.y + 15,
          );
        this.dest = node ? { x: node.x, y: node.y } : w;
      }
    });
    $("again").onclick = () => {
      this.metrics.finish(this.shift, "restart");
      clearShift();
      this.finishedSaved = false;
      this.nextSave = 5;
      this.shift = new Shift();
      this.metrics.begin(this.shift, false);
      this.dest = undefined;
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
    const z = Math.min(w / (w < 550 ? 490 : 730), h / 450);
    this.cameras.main
      .setBounds(0, 0, 960, 540)
      .setZoom(Math.max(0.18, z, w / 960, h / 540))
      .startFollow(this.diorama.actor, true, 0.14, 0.14);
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
    let tgt = targetFor(m);
    $("route").textContent = "Цель: " + stopLabel(tgt);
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
    $("chapter").textContent = m.title;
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
    $("dispatch").textContent = m.battleHUD;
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
      : "Коснись объекта или подойди к нему";
    let actions = $("actions");
    actions.replaceChildren();
    for (let a of this.halted || m.lost || m.done ? [] : m.actions(site?.id)) {
      let b = document.createElement("button");
      b.dataset.action = a.key;
      b.textContent = a.label;
      b.onclick = () => {
        if (this.halted || this.shift.lost || this.shift.done) return;
        this.shift.purchase(a.key);
        this.renderUI();
      };
      actions.append(b);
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
      if (dx || dy) this.dest = undefined;
      else if (this.dest) {
        dx = this.dest.x - m.x;
        dy = this.dest.y - m.y;
        if (Math.hypot(dx, dy) < 5) {
          dx = dy = 0;
          this.dest = undefined;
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
      $("toast").textContent = m.notice;
    }
    if (m.age - this.noticeSince > 4.8) $("toast").textContent = "";
    this.renderUI();
  }
}
