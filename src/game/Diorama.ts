import Phaser from "phaser";
import { sites, source, type Place, type Site } from "./core";
import type { Shift } from "./model";
import type { Job } from "./crew";
import { B } from "./balance";

const ART = {
  yard: [960, 540, 0xdce9e1],
  coal: [112, 104, 0x405562],
  wood: [112, 104, 0xb79667],
  scrap: [112, 104, 0x64838b],
  stove: [112, 104, 0x35575e],
  "stove-cold": [112, 104, 0x35575e],
  hall: [164, 128, 0xa8795b],
  workshop: [164, 128, 0x546d79],
  store: [164, 128, 0x8c7058],
  canteen: [164, 128, 0xcc8a65],
  defense: [164, 128, 0x9e7650],
  train: [224, 112, 0x385b68],
  coach: [180, 94, 0xa97955],
  siding: [112, 104, 0x9f9f88],
  yardCart: [112, 104, 0x8e745d],
  keeper: [52, 66, 0xe67941],
  guest: [52, 66, 0xa86b65],
  helper: [52, 66, 0x6da398],
  beast: [72, 68, 0x8bc9d2],
} as const;
type ArtKey = keyof typeof ART;
type Point = { x: number; y: number };
type BattleView = {
  monsters: Array<Point & { id: number; hp: number; maxHp: number }>;
  walls: number;
  gates: number;
  towers: number;
  guards: number;
  wave: number;
  repair: number;
  departure: number;
  cart?: boolean;
  cartPhase?: number;
  flash?: number;
  boarding?: boolean;
  clear?: boolean;
};
type SiteView = {
  site: Site;
  image: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
};
const tex = (name: ArtKey) => "art." + name;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const jobColor: Record<Job, number> = {
  porter: 0xc89260,
  stoker: 0xfa8650,
  cook: 0xc8e6ba,
  mechanic: 0x81d4da,
};

/**
 * Pure presentation layer: no timers, input handlers, or economy changes.
 * Animation time comes only from Shift.age. Pools are capped/reused, while
 * destroyed enemies are removed from the display list.
 */
export class Diorama {
  readonly actor: Phaser.GameObjects.Container;
  private readonly keeper: Phaser.GameObjects.Image;
  private readonly places: SiteView[] = [];
  private readonly guests: Phaser.GameObjects.Image[] = [];
  private readonly helpers: Phaser.GameObjects.Image[] = [];
  private readonly coaches: Phaser.GameObjects.Image[] = [];
  private boardingSince = -1;
  private readonly enemies = new Map<number, Phaser.GameObjects.Image>();
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly detail: Phaser.GameObjects.Graphics;
  private readonly weather: Phaser.GameObjects.Graphics;
  private readonly reward: Phaser.GameObjects.Text;
  private readonly queueLabel: Phaser.GameObjects.Text;
  private readonly cargoLabel: Phaser.GameObjects.Text;
  private previousPosition: Point = { x: 0, y: 0 };
  private lastNotice = -1;
  private lastTime = -1;
  private rewardStart = -10;
  private rewardOrigin: Point = { x: 0, y: 0 };
  private rewardText = "";
  private facingLeft = false;
  private lastPhase = 0;

  static preload(scene: Phaser.Scene): void {
    for (const name of Object.keys(ART) as ArtKey[]) {
      const embedded = (
        globalThis as typeof globalThis & {
          __STATION_ART__?: Partial<Record<ArtKey, string>>;
        }
      ).__STATION_ART__;
      scene.load.svg(
        tex(name),
        embedded?.[name] ?? import.meta.env.BASE_URL + "art/" + name + ".svg",
      );
    }
  }

  constructor(private readonly scene: Phaser.Scene) {
    this.ensureTexture("stove-cold");
    this.image("yard", 0, 0, 1).setOrigin(0).setDepth(-30);
    this.floor = scene.add.graphics().setDepth(-3);
    this.detail = scene.add.graphics().setDepth(650);
    this.weather = scene.add.graphics().setDepth(780);

    for (let i = 0; i < 2; i++) {
      this.coaches.push(
        this.image("coach", 0, 0, 0.78)
          .setRotation(0.041)
          .setVisible(false)
          .setDepth(95),
      );
    }
    for (const site of sites) {
      const scale =
        site.id === "train"
          ? 0.78
          : source(site.id)
            ? 0.86
            : site.id === "stove"
              ? 0.84
              : 0.8;
      const isTrain = site.id === "train";
      const image = this.image(
        site.id,
        site.x,
        site.y - (isTrain ? 20 : 9),
        scale,
      )
        .setDepth(site.y - 10)
        .setVisible(false);
      if (isTrain) image.setRotation(0.041);
      const label = scene.add
        .text(site.x, site.y + 17, site.name.toUpperCase(), {
          fontFamily: "system-ui, sans-serif",
          fontSize: "15px",
          fontStyle: "bold",
          color: "#f5f6ec",
          backgroundColor: "#2e4f5d",
          padding: { x: 7, y: 3 },
        })
        .setOrigin(0.5, 0)
        .setDepth(620)
        .setVisible(false);
      this.places.push({ site, image, label });
    }

    for (let i = 0; i < Math.min(20, B.maxQueue); i++) {
      const guest = this.image("guest", 0, 0, 0.55).setVisible(false);
      this.guests.push(guest);
    }
    for (let i = 0; i < 4; i++) {
      const helper = this.image("helper", 0, 0, 0.72).setVisible(false);
      this.helpers.push(helper);
    }

    this.keeper = this.image("keeper", 0, 0, 0.9);
    // Removing this image from the main display list is handled by Container.
    this.actor = scene.add.container(350, 210, [this.keeper]).setDepth(210);
    this.reward = scene.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
        fontStyle: "bold",
        color: "#ffda82",
        backgroundColor: "#223b48",
        padding: { x: 7, y: 3 },
        stroke: "#223b48",
        strokeThickness: 1,
      })
      .setOrigin(0.5)
      .setDepth(790)
      .setVisible(false);
    this.queueLabel = scene.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
        color: "#243f4d",
        backgroundColor: "#e7eee1",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 0)
      .setDepth(625);
    this.cargoLabel = scene.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#ffffff",
        backgroundColor: "#3d5962",
        padding: { x: 4, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(640)
      .setVisible(false);
  }

  private ensureTexture(name: ArtKey): string {
    const [width, height, color] = ART[name];
    const key = tex(name);
    // A lost file must not make the game unplayable. Local geometry remains
    // recognisable with the same size, origin and independent site labels.
    if (!this.scene.textures.exists(key)) {
      const fallback = this.scene.textures.createCanvas(key, width, height);
      if (fallback) {
        const ctx = fallback.getContext();
        ctx.fillStyle = "#" + color.toString(16).padStart(6, "0");
        const yard = name === "yard";
        ctx.fillRect(
          yard ? 0 : width * 0.16,
          yard ? 0 : height * 0.28,
          yard ? width : width * 0.68,
          yard ? height : height * 0.63,
        );
        if (!yard) {
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#294550";
          ctx.strokeRect(
            width * 0.16,
            height * 0.28,
            width * 0.68,
            height * 0.63,
          );
        }
        fallback.refresh();
      }
    }
    return key;
  }

  private image(
    name: ArtKey,
    x: number,
    y: number,
    scale: number,
  ): Phaser.GameObjects.Image {
    const [width, height] = ART[name];
    return this.scene.add
      .image(x, y, this.ensureTexture(name))
      .setOrigin(0.5, 0.91)
      .setDisplaySize(width * scale, height * scale);
  }

  render(m: Shift, moving: boolean, frozen: boolean, dest?: Point): void {
    const t = m.age;
    const battle = (m as Shift & { battle?: BattleView }).battle;
    // Update a freshly created shift even when it starts on a pause screen.
    if (frozen && t === this.lastTime && m.noticeId === this.lastNotice) return;
    if (t < this.lastTime || m.phase < this.lastPhase) {
      this.lastNotice = -1;
      this.rewardStart = -10;
      this.facingLeft = false;
      this.boardingSince = -1;
    }
    this.lastTime = t;
    this.lastPhase = m.phase;
    const active = m.near()?.id;
    const available = new Set(m.visible().map((s) => s.id));
    this.floor.clear();
    this.detail.clear();
    this.weather.clear();

    const departing = battle?.departure ?? -1;
    const trainTravel =
      departing < 0 ? 0 : clamp((departing - 0.22) / 0.78) * 520;
    for (let i = 0; i < this.coaches.length; i++) {
      const x = 645 - 135 * i + trainTravel;
      const y = 109 + (x - 801) * 0.041;
      this.coaches[i]
        .setPosition(x, y)
        .setDepth(y - 1)
        .setVisible(!!battle && (battle.repair > i || !!battle.boarding));
    }
    for (const view of this.places) {
      const { site, label, image } = view;
      const shown = available.has(site.id);
      // A distant locked depot is visible from the start as inert scenery.
      const lockedDepot = !shown && site.id === "train";
      const dormant =
        !shown &&
        !lockedDepot &&
        !["defense", "siding", "yardCart"].includes(site.id);
      image
        .setVisible(shown || lockedDepot || dormant)
        .setAlpha(shown ? 1 : lockedDepot ? 0.63 : 0.36);
      label.setVisible(shown);
      const labelColor = active === site.id ? "#d07c3f" : "#2e4f5d";
      if (label.style.backgroundColor !== labelColor)
        label.setBackgroundColor(labelColor);
      const x = site.x,
        y = site.y;
      if (site.id === "stove") {
        const key = tex(m.fuelled && m.heat > 0 ? "stove" : "stove-cold");
        if (image.texture.key !== key)
          image.setTexture(key).setDisplaySize(112 * 0.84, 104 * 0.84);
        if (m.fuelled && m.heat > 0) {
          const glow = 0.05 + (m.heat / 100) * 0.13;
          this.floor.fillStyle(0xfcb66e, glow).fillEllipse(x, y - 5, 114, 78);
          this.floor.fillStyle(0xffcd7d, glow).fillEllipse(x, y - 5, 78, 52);
          this.smoke(x + 4, y - 80, t, 0.65, 5);
        }
      } else if (site.id === "train") {
        const dep = battle?.departure ?? -1;
        const travel = trainTravel;
        image
          .setPosition(x + travel, y - 20 + travel * 0.041)
          .setDepth(y + travel * 0.041);
        if (dep >= 0) label.setVisible(dep < 0.35);
        else if (battle) {
          for (let part = 0; part < 5; part++) {
            const px = x - 18 + part * 9;
            this.detail
              .fillStyle(part < battle.repair ? 0xe2a457 : 0x779495)
              .fillRoundedRect(px, y - 8, 6, 5, 2);
          }
        }
        if ((battle?.repair ?? 0) > 0 || dep >= 0) {
          this.smoke(image.x + 28, image.y - 73, t, 1.15, 7);
        }
      }
      if (!shown) continue;
      this.floor.fillStyle(0x4d7078, 0.09).fillEllipse(x, y, 76, 30);
      this.floor.lineStyle(1.5, 0x718b88, 0.72).strokeEllipse(x, y, 78, 32);
      if (active === site.id) {
        this.floor.lineStyle(3, 0xd78846, 0.95).strokeEllipse(x, y, 86, 36);
        const progress = clamp(m.work / B.actionSec);
        // The station pulse is a progress dial independent from the sprite.
        this.detail
          .fillStyle(0x304c59, 0.9)
          .fillRoundedRect(x - 25, y + 44, 50, 6, 3);
        if (progress > 0.02)
          this.detail
            .fillStyle(0xf4b56c)
            .fillRoundedRect(x - 23, y + 45, 46 * progress, 4, 2);
      } else if (
        (site.id === "stove" && !m.fixed) ||
        (site.id === "hall" && m.queue > 0)
      ) {
        this.detail
          .lineStyle(2, 0xd58b49, 0.48 + 0.34 * Math.sin(t * 2.7))
          .strokeEllipse(x, y, 85, 36);
      }
      if (dest && Math.hypot(dest.x - x, dest.y - y) < 3) {
        this.detail
          .fillStyle(0xd78846, 0.94)
          .fillTriangle(x - 6, y - 10, x + 6, y - 10, x, y - 2);
      }
    }

    if (dest) {
      const distance = Math.hypot(dest.x - m.x, dest.y - m.y);
      this.floor.lineStyle(1.7, 0x456976, 0.68);
      for (let step = 25; step < distance - 16; step += 24) {
        const px = m.x + ((dest.x - m.x) * step) / distance;
        const py = m.y + ((dest.y - m.y) * step) / distance;
        this.floor.strokeCircle(px, py, 2.5);
      }
      this.floor
        .lineStyle(2, 0xd78a45, 0.9)
        .strokeEllipse(dest.x, dest.y, 25 + 5 * Math.sin(t * 3), 12);
    }

    this.renderQueue(m, battle);
    this.renderHelpers(m);
    this.renderBattle(battle, t);
    this.renderPlayer(m, moving);
    this.renderFeedback(m);
    this.renderWeather(m);
  }

  private renderPlayer(m: Shift, moving: boolean) {
    const dx = m.x - this.previousPosition.x;
    if (moving && Math.abs(dx) > 0.025) this.facingLeft = dx < 0;
    this.previousPosition = { x: m.x, y: m.y };
    this.actor.setPosition(m.x, m.y).setDepth(m.y + 3);
    const step = moving ? Math.sin(m.age * 13) : Math.sin(m.age * 2) * 0.13;
    this.keeper
      .setFlipX(this.facingLeft)
      .setPosition(0, -Math.abs(step) * 3)
      .setAngle(step * (moving ? 3.5 : 1));
    this.floor.fillStyle(0xffcf84, 0.35).fillEllipse(m.x, m.y, 37, 17);
    this.floor.lineStyle(2, 0xffd693, 0.96).strokeEllipse(m.x, m.y, 39, 19);
    const cargo = m.bag.coal + m.bag.wood + m.bag.scrap;
    this.cargoLabel.setPosition(m.x, m.y - 65).setVisible(cargo > 0);
    const cargoText = cargo + " в сумке";
    if (this.cargoLabel.text !== cargoText) this.cargoLabel.setText(cargoText);
  }

  private renderQueue(m: Shift, battle?: BattleView) {
    const hall = sites.find((s) => s.id === "hall")!;
    const depot = sites.find((s) => s.id === "train")!;
    const dep = battle?.departure ?? -1;
    const evacuating = dep >= 0 || !!battle?.boarding;
    if (!evacuating) this.boardingSince = -1;
    else if (this.boardingSince < 0 || this.boardingSince > m.age)
      this.boardingSince = m.age;
    const count = evacuating ? Math.min(this.guests.length, 12) : m.queue;
    for (let i = 0; i < this.guests.length; i++) {
      const guest = this.guests[i];
      const row = Math.floor(i / 5),
        column = i % 5;
      let x = hall.x - 47 + column * 25,
        y = hall.y + 100 + row * 19;
      const progress = evacuating
        ? battle?.boarding
          ? battle.clear
            ? 1
            : clamp((m.age - this.boardingSince - i * 0.45) / 7.5)
          : clamp((dep - i * 0.009) / 0.24)
        : 0;
      if (evacuating) {
        const ease = progress * progress * (3 - 2 * progress);
        x = Phaser.Math.Linear(x, depot.x - (i % 2 ? 140 : 270), ease);
        y = Phaser.Math.Linear(y, depot.y - 25 - (i % 2 ? 0 : 5), ease);
      }
      guest
        .setVisible(i < count && progress < 0.985)
        .setPosition(
          x,
          y - Math.abs(Math.sin(m.age * (evacuating ? 14 : 2.8) + i)) * 1.75,
        )
        .setDepth(y + 1)
        .setAngle(Math.sin(m.age * 2 + i) * 0.9);
    }
    this.queueLabel
      .setVisible(!evacuating && m.queue > 0)
      .setPosition(hall.x, hall.y + 53);
    const text = "Очередь: " + m.queue;
    if (text !== this.queueLabel.text) this.queueLabel.setText(text);
  }

  private renderHelpers(m: Shift) {
    for (let i = 0; i < this.helpers.length; i++) {
      const worker = m.crew[i],
        image = this.helpers[i];
      image.setVisible(!!worker);
      if (!worker) continue;
      const moved = Math.hypot(image.x - worker.x, image.y - worker.y) > 0.06;
      if (moved && Math.abs(image.x - worker.x) > 0.06)
        image.setFlipX(worker.x < image.x);
      const step = moved ? Math.sin(m.age * 10 + i * 0.9) : 0;
      image
        .setPosition(worker.x, worker.y - Math.abs(step) * 2.2)
        .setDepth(worker.y + 2)
        .setAngle(step * 2.7);
      this.floor
        .lineStyle(2, jobColor[worker.job], 0.9)
        .strokeEllipse(worker.x, worker.y, 27, 11);
      const color = jobColor[worker.job];
      this.detail
        .fillStyle(color, 1)
        .fillRoundedRect(worker.x - 4, worker.y - 50, 8, 6, 2);
      if (worker.returning)
        this.detail
          .fillStyle(0x6e5a45, 1)
          .fillRoundedRect(worker.x + 7, worker.y - 22, 11, 10, 2);
    }
  }

  private renderBattle(battle: BattleView | undefined, t: number) {
    const enemyIds = new Set<number>();
    if (battle) {
      const bases = [
        { x: 488, y: 238 },
        { x: 690, y: 238 },
        { x: 493, y: 267 },
        { x: 685, y: 267 },
        { x: 493, y: 198 },
        { x: 686, y: 198 },
      ];
      // The bastions protect the station, where the enemies actually attack.
      // Small added battlement pieces remain outside interaction circles.
      for (let i = 0; i < Math.min(12, battle.walls); i++) {
        const pos = bases[i % bases.length],
          x =
            pos.x + (pos.x < 590 ? -1 : 1) * Math.floor(i / bases.length) * 28,
          y = pos.y;
        this.battlement(x, y);
      }
      for (let i = 0; i < Math.min(4, battle.gates); i++) {
        const x = 490 + (i % 2) * 197,
          y = 302 - Math.floor(i / 2) * 143;
        this.detail
          .fillStyle(0x536b6a)
          .fillRoundedRect(x - 15, y - 28, 30, 33, 2);
        this.detail.lineStyle(3, 0xc8d8cb).strokeRect(x - 12, y - 25, 24, 30);
        this.detail
          .lineStyle(2, 0x7b9b97)
          .strokeLineShape(new Phaser.Geom.Line(x, y - 23, x, y + 3));
      }
      for (let i = 0; i < Math.min(4, battle.towers); i++) {
        const x = 478 + (i % 2) * 226,
          y = 230 - Math.floor(i / 2) * 82;
        this.detail
          .fillStyle(0x304e58)
          .fillRoundedRect(x - 12, y - 27, 24, 28, 2);
        this.detail.fillStyle(0x65868a).fillRect(x - 8, y - 24, 9, 25);
        this.detail.fillStyle(0x769c9d).fillRect(x - 14, y - 29, 28, 6);
        this.detail
          .fillStyle(0x263e49)
          .fillTriangle(x - 16, y - 29, x + 16, y - 29, x, y - 41);
        this.detail
          .fillStyle(0xedf2e4)
          .fillTriangle(x - 15, y - 31, x + 12, y - 31, x, y - 42);
        this.detail
          .fillStyle(0xfbbf69)
          .fillRoundedRect(x - 7, y - 20, 13, 8, 2);
        this.detail.fillStyle(0x25414e).fillRect(x - 1, y - 19, 2, 7);
      }
      for (let i = 0; i < Math.min(8, battle.guards); i++) {
        const x = (i % 2 ? 660 : 512) + 8 * Math.sin(t * 0.7 + i),
          y = 245 + Math.floor(i / 2) * 22;
        this.detail
          .fillStyle(0x445f70)
          .fillRoundedRect(x - 5, y - 14, 10, 15, 3);
        this.detail.fillStyle(0xefd79f).fillCircle(x, y - 16, 4);
        this.detail
          .fillStyle(0xafc9c2)
          .fillTriangle(x + 5, y - 10, x + 14, y - 12, x + 10, y + 2);
      }
      if (battle.cart) {
        const phase = battle.cartPhase ?? 0;
        const path = [
          { x: 578, y: 428 },
          { x: 360, y: 395 },
          { x: 216, y: 210 },
          { x: 505, y: 133 },
          { x: 578, y: 428 },
        ];
        const i = Math.min(3, Math.floor(phase * 4)),
          f = phase * 4 - i;
        const x = Phaser.Math.Linear(path[i].x, path[i + 1].x, f);
        const y = Phaser.Math.Linear(path[i].y, path[i + 1].y, f);
        this.detail
          .fillStyle(0x364e57)
          .fillCircle(x - 9, y + 2, 4)
          .fillCircle(x + 10, y + 2, 4);
        this.detail
          .fillStyle(0xb3946a)
          .fillRoundedRect(x - 15, y - 11, 30, 13, 3);
        this.detail
          .fillStyle(0x5a7179)
          .fillRoundedRect(x - 10, y - 15, 20, 7, 2);
      }
      if ((battle.flash ?? 0) > 0) {
        const flash = battle.flash!;
        this.floor.fillStyle(0xffbc61, flash * 0.15).fillCircle(590, 240, 245);
        this.detail
          .lineStyle(3, 0xffd99c, flash)
          .strokeCircle(590, 240, 35 + (1 - flash) * 250);
      }
      for (const monster of battle.monsters) {
        enemyIds.add(monster.id);
        const image =
          this.enemies.get(monster.id) ??
          this.image("beast", monster.x, monster.y, 0.68);
        this.enemies.set(monster.id, image);
        image
          .setPosition(
            monster.x,
            monster.y - Math.abs(Math.sin(t * 8 + monster.id)) * 2,
          )
          .setDepth(monster.y + 3)
          .setAngle(Math.sin(t * 3.5 + monster.id) * 3);
        const hp = clamp(monster.hp / Math.max(1, monster.maxHp));
        this.detail
          .fillStyle(0x243f50, 0.9)
          .fillRoundedRect(monster.x - 17, monster.y - 52, 34, 5, 2);
        this.detail
          .fillStyle(0xf8b373)
          .fillRoundedRect(monster.x - 16, monster.y - 51, 32 * hp, 3, 1);
      }
    }
    for (const [id, image] of this.enemies)
      if (!enemyIds.has(id)) {
        image.destroy();
        this.enemies.delete(id);
      }
  }

  private battlement(x: number, y: number) {
    this.detail.fillStyle(0x587680).fillRect(x - 14, y - 13, 28, 15);
    this.detail.fillStyle(0x91b8b3).fillRect(x - 14, y - 16, 28, 5);
    this.detail.fillStyle(0xe2ede3).fillRect(x - 14, y - 19, 28, 4);
    this.detail
      .lineStyle(1, 0xb9d6d0)
      .strokeLineShape(new Phaser.Geom.Line(x, y - 11, x, y + 1));
  }

  private renderFeedback(m: Shift) {
    if (m.noticeId !== this.lastNotice) {
      this.lastNotice = m.noticeId;
      let label = "";
      if (m.notice.startsWith("+")) label = m.notice;
      else if (m.notice.includes("Пассажир")) label = "+6 жетонов";
      else if (m.notice.includes("разгорелся")) label = "+18 тепла";
      else if (m.notice.includes("Печь починена")) label = "Печь починена!";
      else if (m.notice.includes("смену!")) label = "Новый помощник";
      if (label) {
        this.rewardText = label;
        this.rewardStart = m.age;
        this.rewardOrigin = { x: m.x, y: m.y };
        this.reward.setText(label);
      }
    }
    const dt = m.age - this.rewardStart;
    this.reward.setVisible(!!this.rewardText && dt >= 0 && dt < 0.95);
    if (dt >= 0 && dt < 0.95) {
      this.cargoLabel.setVisible(false);
      this.reward
        .setPosition(
          clamp(this.rewardOrigin.x, 80, 880),
          this.rewardOrigin.y - 69 - 23 * dt,
        )
        .setAlpha(clamp((0.95 - dt) * 4));
      // A short burst, limited to eight small particles per feedback.
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        this.detail
          .fillStyle(0xffc46d, clamp(1 - dt * 1.1))
          .fillCircle(
            this.rewardOrigin.x + Math.cos(angle) * (8 + dt * 33),
            this.rewardOrigin.y - 8 + Math.sin(angle) * (6 + dt * 20),
            2.7 * (1 - dt) + 1,
          );
      }
    }
  }

  private smoke(
    x: number,
    y: number,
    time: number,
    size: number,
    count: number,
  ) {
    for (let i = 0; i < count; i++) {
      const life = (time * 0.44 + i / count) % 1;
      const a = 0.52 * (1 - life),
        radius = (2 + life * 8) * size;
      this.weather
        .fillStyle(0xf4f7ef, a)
        .fillEllipse(
          x + life * 42 * size + Math.sin(life * 5 + i) * 4,
          y - life * 36 * size,
          radius * 2.8,
          radius * 1.85,
        );
    }
  }

  private renderWeather(m: Shift) {
    // Constant snow count across desktop/mobile. Updated positions are derived
    // from elapsed simulation time, so pausing or replaying never adds objects.
    const t = m.age;
    for (let i = 0; i < 52; i++) {
      const x = (i * 89.7 + t * (14 + (i % 3) * 7)) % 960;
      const y = (i * 37.13 + t * (7 + (i % 5) * 3)) % 540;
      const toStove = Math.hypot(x - 433, y - 280);
      if (m.fuelled && toStove < m.heat * 0.85) continue;
      this.weather
        .fillStyle(0xffffff, 0.28 + (i % 4) * 0.13)
        .fillCircle(x, y, 1.1 + (i % 3) * 0.55);
    }
  }
}
