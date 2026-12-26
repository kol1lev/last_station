import Phaser from "phaser";
import { sites, source, type Place, type Site } from "./core";
import type { AlphaShift as Shift } from "./alpha";
import { targetFor } from "./guidance";
import type { Resource } from "./physical";
import type { Job } from "./crew";
import { B } from "./balance";

const ART = {
  yard: [960, 540, 0xdce9e1],
  "water-tower": [90, 132, 0xbd7753],
  "platform-bench": [76, 47, 0x926f51],
  baggage: [62, 51, 0xc69251],
  worksite: [145, 87, 0x90a9ae],
  coal: [112, 104, 0x405562],
  wood: [112, 104, 0xb79667],
  scrap: [112, 104, 0x64838b],
  stove: [112, 104, 0x35575e],
  "stove-cold": [112, 104, 0x35575e],
  "stove-base": [112, 104, 0x9c8d78],
  "stove-frame": [112, 104, 0x928273],
  hall: [188, 139, 0xa8795b],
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
  private readonly handCargo: Phaser.GameObjects.Graphics;
  private readonly goalTag: Phaser.GameObjects.Text;
  private readonly goalArrow: Phaser.GameObjects.Graphics;
  private readonly orderTag: Phaser.GameObjects.Text;
  private readonly sourceStacks: Phaser.GameObjects.Graphics;
  private readonly piles = new Map<Place, Phaser.GameObjects.Graphics>();
  private readonly padLabels = new Map<Place, Phaser.GameObjects.Text>();
  private previouslyVisible = new Set<Place>();
  private revealTime = new Map<Place, number>();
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
        { scale: name === "yard" ? 1.5 : 2 },
      );
    }
  }

  constructor(private readonly scene: Phaser.Scene) {
    for (const k of [
      "stove-cold",
      "stove-base",
      "stove-frame",
      "worksite",
    ] as ArtKey[])
      this.ensureTexture(k);
    // These original, depth-sorted props mark activity areas without becoming invisible walls.
    for (const [name, x, y, size] of [
      ["water-tower", 325, 166, 0.76],
      ["platform-bench", 487, 211, 0.47],
      ["platform-bench", 491, 229, 0.46],
      ["baggage", 646, 245, 0.51],
      ["baggage", 837, 152, 0.46],
      ["platform-bench", 536, 388, 0.43],
      ["baggage", 260, 388, 0.44],
    ] as const)
      this.image(name, x, y, size).setDepth(y - 1);
    this.image("yard", 0, 0, 1).setOrigin(0).setDepth(-30);
    this.floor = scene.add.graphics().setDepth(-3);
    this.detail = scene.add.graphics().setDepth(650);
    this.sourceStacks = scene.add.graphics().setDepth(615);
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
        .text(site.x, site.y + 16, site.name, {
          fontFamily: "system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: "#f5f6ec",
          backgroundColor: "#27485bed",
          padding: { x: 5, y: 2 },
        })
        .setOrigin(0.5, 0)
        .setDepth(620)
        .setVisible(false);
      if (source(site.id))
        this.piles.set(site.id, scene.add.graphics().setDepth(site.y - 4));
      this.padLabels.set(
        site.id,
        scene.add
          .text(0, 0, "", {
            fontFamily: "system-ui,sans-serif",
            fontSize: "9px",
            fontStyle: "bold",
            color: "#fff7d1",
            backgroundColor: "#285849",
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0.5)
          .setDepth(636)
          .setVisible(false),
      );
      this.places.push({ site, image, label });
    }

    for (let i = 0; i < B.maxQueue + 5; i++) {
      const guest = this.image("guest", 0, 0, 0.55).setVisible(false);
      this.guests.push(guest);
    }
    for (let i = 0; i < 4; i++) {
      const helper = this.image("helper", 0, 0, 0.72).setVisible(false);
      this.helpers.push(helper);
    }

    this.keeper = this.image("keeper", 0, 0, 0.79);
    this.handCargo = scene.add.graphics();
    // Removing this image from the main display list is handled by Container.
    this.actor = scene.add
      .container(350, 320, [this.keeper, this.handCargo])
      .setDepth(210);
    this.reward = scene.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
        fontStyle: "bold",
        color: "#ffda82",
        backgroundColor: "#223b48",
        padding: { x: 5, y: 2 },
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
    this.goalArrow = scene.add.graphics().setDepth(760);
    this.goalTag = scene.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: "#fff4d5",
        backgroundColor: "#2d4f63",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 0)
      .setDepth(762);
    this.orderTag = scene.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: "#fffde7",
        backgroundColor: "#457462",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 0)
      .setDepth(641);
    // Rasterize at twice the logical pixel density to keep letters sharp under camera zoom.
    for (const text of [
      this.reward,
      this.queueLabel,
      this.goalTag,
      this.orderTag,
      ...this.places.map((p) => p.label),
      ...this.padLabels.values(),
    ])
      text.setResolution(2);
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
      this.previouslyVisible.clear();
      this.revealTime.clear();
    }
    this.lastTime = t;
    this.lastPhase = m.phase;
    const active = m.near()?.id;
    const objective = targetFor(m);
    const available = new Set(m.visible().map((s) => s.id));
    this.floor.clear();
    this.detail.clear();
    this.sourceStacks.clear();
    this.goalArrow.clear();
    this.goalTag.setVisible(false);
    this.orderTag.setVisible(false);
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
        .setAlpha(shown ? 1 : lockedDepot ? 0.9 : 0.91);
      if (dormant) {
        if (image.texture.key !== tex("worksite"))
          image.setTexture(tex("worksite")).setDisplaySize(112, 71);
      } else if (
        shown &&
        site.id !== "stove" &&
        image.texture.key !== tex(site.id)
      ) {
        image
          .setTexture(tex(site.id))
          .setDisplaySize(ART[site.id][0] * 0.8, ART[site.id][1] * 0.8);
        this.revealTime.set(site.id, t);
      }
      if (shown && !this.previouslyVisible.has(site.id))
        this.previouslyVisible.add(site.id);
      // Shallow directional cast shadows sit on the ground behind all feet.
      if (shown || dormant || lockedDepot) {
        const half = source(site.id) ? 23 : site.id === "stove" ? 21 : 43;
        const px = site.x,
          py = site.y - 13;
        this.floor
          .fillStyle(0x547d90, dormant ? 0.08 : 0.16)
          .fillPoints(
            [
              new Phaser.Math.Vector2(px - half, py - 5),
              new Phaser.Math.Vector2(px + half, py - 11),
              new Phaser.Math.Vector2(px + half + 18, py + 1),
              new Phaser.Math.Vector2(px - half + 16, py + 9),
            ],
            true,
          );
      }
      label.setVisible(
        shown &&
          (active === site.id ||
            site.id === objective ||
            Math.hypot(m.x - site.x, m.y - site.y) < 99),
      );
      const labelColor = active === site.id ? "#925831" : "#2b4c5d";
      if (label.style.backgroundColor !== labelColor)
        label.setBackgroundColor(labelColor);
      const x = site.x,
        y = site.y;
      if (site.id === "stove") {
        const parts = m.stoveBuild.wood + m.stoveBuild.scrap;
        const key = tex(
          !m.fixed
            ? parts === 0
              ? "stove-base"
              : "stove-frame"
            : m.fuelled && m.heat > 0
              ? "stove"
              : "stove-cold",
        );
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
      const order = m.construction.find((c) => c.site === site.id);
      const isStove = site.id === "stove" && !m.fixed;
      const isObjective = site.id === objective;
      const selected = site.id === active;
      const workPad =
        !!order ||
        isStove ||
        (!source(site.id) && m.phase > 1 && site.id !== "hall");
      if (workPad || selected || isObjective) {
        this.pad(
          x,
          y + 1,
          selected || isObjective ? 35 : 29,
          selected || isObjective ? 14 : 11,
          order
            ? 0x83de9b
            : isObjective
              ? 0xffbd4e
              : selected
                ? 0xfee19b
                : 0x79a6ab,
          selected || isObjective || !!order,
        );
      }
      if (order || isStove) {
        const total = order?.total ?? 3,
          n = order?.progress ?? m.stoveBuild.wood + m.stoveBuild.scrap,
          k = clamp(n / Math.max(1, total));
        this.dockMeter(x, y + 8, k);
        if (order && (selected || m.zoneSelection?.site === site.id)) {
          this.orderTag.setVisible(true).setPosition(x, y + 31);
          const msg = order.label + " · " + n + "/" + total;
          if (this.orderTag.text !== msg) this.orderTag.setText(msg);
        }
        if (isStove && !order && (selected || isObjective)) {
          const msg = "Печь  " + n + "/3";
          if (label.text !== msg) label.setText(msg);
        }
      } else if (label.text !== site.name) label.setText(site.name);
      if (source(site.id)) {
        // Do not paint fake goods into the rack: each individual piece
        // corresponds to the source simulation and can be carried away.
        const g = this.piles.get(site.id)!;
        g.clear();
        const stock =
          (
            m as Shift & {
              sourcePiles?: Record<"coal" | "wood" | "scrap", number>;
            }
          ).sourcePiles?.[site.id] ?? 9;
        for (let j = 0; j < stock; j++) {
          let lane = j % 3,
            layer = Math.floor(j / 3);
          this.item(
            g,
            x + 12 - lane * 7,
            y - 28 + lane * 3.8 - layer * 5,
            site.id,
            site.id === "coal" ? 1.06 : 1.23,
          );
        }
      }
      if (selected && (source(site.id) || site.id === "hall") && m.work > 0) {
        this.dockMeter(
          x,
          y + 8,
          clamp(m.work / (source(site.id) ? B.pickupSec : B.actionSec)),
        );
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
    this.renderTransfers(m);
    this.purchasePads(m);
    this.wayfinder(m, objective);
  }

  private pad(
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    lit: boolean,
  ) {
    const g = this.floor,
      vertices = [
        [x - w, y],
        [x, y - h],
        [x + w, y],
        [x, y + h],
      ];
    g.fillStyle(color, lit ? 0.27 : 0.11).fillPoints(
      vertices.map(([x, y]) => new Phaser.Math.Vector2(x, y)),
      true,
    );
    g.lineStyle(lit ? 2.4 : 1.4, color, lit ? 0.96 : 0.6);
    for (let i = 0; i < 4; i++) {
      const a = vertices[i],
        b = vertices[(i + 1) % 4];
      for (let j = 0; j < 5; j++) {
        const f = j / 5,
          f1 = (j + 0.63) / 5;
        g.lineBetween(
          a[0] + (b[0] - a[0]) * f,
          a[1] + (b[1] - a[1]) * f,
          a[0] + (b[0] - a[0]) * f1,
          a[1] + (b[1] - a[1]) * f1,
        );
      }
    }
  }
  private dockMeter(x: number, y: number, v: number) {
    const g = this.sourceStacks;
    g.fillStyle(0x254657, 0.86).fillRoundedRect(x - 14, y, 28, 3.8, 1.9);
    if (v > 0.01)
      g.fillStyle(0xffc954).fillRoundedRect(x - 13, y + 0.8, 26 * v, 2, 1);
  }
  private item(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    resource: Resource,
    s: number,
  ) {
    if (resource === "coin") {
      g.fillStyle(0xb77728)
        .fillEllipse(x, y, 10 * s, 7 * s)
        .fillStyle(0xffd258)
        .fillEllipse(x, y - 2 * s, 10 * s, 6 * s)
        .fillStyle(0xffed9c)
        .fillEllipse(x - 1 * s, y - 2.7 * s, 4 * s, 2 * s);
      return;
    }
    // Rails and planks have a long, skewed top face, unlike coal chunks.
    const long = resource === "coal" ? 4.7 : 9,
      depth = resource === "coal" ? 3.8 : 2.4;
    const u = [long * s, long * 0.29 * s],
      v = [-depth * s, depth * 0.53 * s],
      h = (resource === "coal" ? 4.4 : 2.9) * s;
    const corners = [
      [x - u[0] - v[0], y - u[1] - v[1]],
      [x + u[0] - v[0], y + u[1] - v[1]],
      [x + u[0] + v[0], y + u[1] + v[1]],
      [x - u[0] + v[0], y - u[1] + v[1]],
    ];
    const colors =
      resource === "wood"
        ? [0xf6b96c, 0xa46c3d, 0xd48a4a]
        : resource === "scrap"
          ? [0xb1d6e0, 0x50758e, 0x728d9f]
          : [0x536d83, 0x263d50, 0x334f65];
    const poly = (color: number, ps: number[][]) =>
      g.fillStyle(color).fillPoints(
        ps.map(([x, y]) => new Phaser.Math.Vector2(x, y)),
        true,
      );
    const side = (a: number, b: number, c: number) =>
      poly(c, [
        corners[a],
        corners[b],
        [corners[b][0], corners[b][1] + h],
        [corners[a][0], corners[a][1] + h],
      ]);
    side(1, 2, colors[1]);
    side(2, 3, colors[2]);
    poly(colors[0], corners);
    if (resource === "coal")
      poly(0x688396, [corners[0], [x, y - 2 * s], corners[1]]);
    else
      g.lineStyle(
        0.85 * s,
        resource === "wood" ? 0xffd49a : 0xe0f5f3,
        0.85,
      ).lineBetween(
        x - u[0] * 0.8,
        y - u[1] * 0.8,
        x + u[0] * 0.7,
        y + u[1] * 0.7,
      );
  }
  private renderTransfers(m: Shift) {
    for (const e of m.transfers) {
      const t = (m.age - e.age) / 0.39;
      if (t < 0 || t > 1) continue;
      const f = 1 - (1 - t) * (1 - t),
        flight = Math.sin(Math.PI * t) * 15;
      const x = Phaser.Math.Linear(e.fromX, e.toX, f),
        y = Phaser.Math.Linear(e.fromY, e.toY, f);
      this.detail.fillStyle(0x456979, 0.15).fillEllipse(x, y + 4, 10, 3.5);
      this.item(
        this.detail,
        x,
        y - flight,
        e.resource,
        0.8 + 0.18 * Math.sin(Math.PI * t),
      );
    }
  }
  private purchasePads(m: Shift) {
    const pads =
      (
        m as Shift & {
          pads?: {
            site: Place;
            key: string;
            label: string;
            x: number;
            y: number;
            radius: number;
          }[];
        }
      ).pads ?? [];
    const seen = new Set<Place>();
    for (const p of pads) {
      seen.add(p.site);
      const r = p.radius || 13,
        x = p.x,
        y = p.y;
      const selected =
        m.zoneSelection?.key === p.key && m.zoneSelection?.site === p.site;
      const close = Math.hypot(m.x - x, m.y - y) < 94,
        inside = Math.hypot(m.x - x, m.y - y) <= r + 1;
      this.pad(
        x,
        y,
        r * 1.3,
        r * 0.65,
        inside || selected ? 0xffcf71 : 0x66bc93,
        inside || selected,
      );
      const g = this.floor;
      g.fillStyle(0x1c745d, 0.92)
        .fillCircle(x, y, 5)
        .lineStyle(1.4, 0xfaf1bd, 0.98)
        .lineBetween(x - 2.5, y, x + 2.5, y)
        .lineBetween(x, y - 2.5, x, y + 2.5);
      const order = m.construction.find(
        (o) => o.key === p.key && o.site === p.site,
      );
      if (order)
        this.dockMeter(
          x,
          y + 5,
          clamp(order.progress / Math.max(1, order.total)),
        );
      const tag = this.padLabels.get(p.site)!;
      tag.setVisible(close || !!order);
      if (close || order) {
        const st = sites.find((s) => s.id === p.site)!,
          dir = p.x < st.x ? -1 : 1;
        tag.setPosition(x + dir * 11, y + 15);
        const price = p.label.match(/\d+\s*(?:жет\.?|монет|₽)/i)?.[0];
        const msg = order
          ? order.progress + " / " + order.total
          : (price ?? p.label.slice(0, 17));
        if (tag.text !== msg) tag.setText(msg);
      }
    }
    for (const [k, v] of this.padLabels) if (!seen.has(k)) v.setVisible(false);
  }
  private wayfinder(m: Shift, id: Place) {
    if (m.lost || m.done || (m.battle && m.battle.departure >= 0)) return;
    const to = sites.find((s) => s.id === id);
    if (!to) return;
    const dx = to.x - m.x,
      dy = to.y - m.y,
      d = Math.hypot(dx, dy);
    if (d < 48) return;
    // Guide is attached to the character, so it is visible even when the destination is offscreen.
    const ux = dx / d,
      uy = dy / d,
      nx = -uy,
      ny = ux,
      reach = Math.min(58, d - 19),
      g = this.goalArrow;
    const wx = m.x + ux * reach,
      wy = m.y + uy * reach;
    for (let j = 0; j < 2; j++) {
      let x = wx - ux * j * 8,
        y = wy - uy * j * 8;
      g.lineStyle(5, 0x8a653e, 0.54)
        .beginPath()
        .moveTo(x - ux * 6 + nx * 4, y - uy * 6 + ny * 4 + 1.2)
        .lineTo(x, y + 1.2)
        .lineTo(x - ux * 6 - nx * 4, y - uy * 6 - ny * 4 + 1.2)
        .strokePath();
      g.lineStyle(3.1, 0xffc851, j === 0 ? 0.99 : 0.71)
        .beginPath()
        .moveTo(x - ux * 6 + nx * 4, y - uy * 6 + ny * 4)
        .lineTo(x, y)
        .lineTo(x - ux * 6 - nx * 4, y - uy * 6 - ny * 4)
        .strokePath();
    }
    const cam = this.scene.cameras.main,
      view = cam.worldView;
    if (!m.near() && !view.contains(to.x, to.y) && d > 90) {
      this.goalTag.setVisible(true).setPosition(wx + nx * 5, wy + 8);
      if (this.goalTag.text !== to.name) this.goalTag.setText(to.name);
    }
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
    // One visible carried piece per actual inventory unit, capped in height
    // and arranged into columns rather than drawing above the top of the view.
    const g = this.handCargo;
    g.clear();
    let i = 0;
    for (const k of ["wood", "scrap", "coal"] as const)
      for (let n = 0; n < m.bag[k]; n++, i++) {
        const col = Math.floor(i / 6),
          row = i % 6,
          side = this.facingLeft ? 1 : -1;
        this.item(
          g,
          side * (9 + col * 5),
          -21 - row * 3.7 - Math.abs(step) * 2 + col,
          k,
          0.7,
        );
      }
  }

  private renderQueue(m: Shift, battle?: BattleView) {
    const hall = sites.find((s) => s.id === "hall")!;
    const depot = sites.find((s) => s.id === "train")!;
    const dep = battle?.departure ?? -1;
    const evacuating = dep >= 0 || !!battle?.boarding;
    if (!evacuating) this.boardingSince = -1;
    else if (this.boardingSince < 0 || this.boardingSince > m.age)
      this.boardingSince = m.age;
    const count = evacuating
      ? Math.min(this.guests.length, 12)
      : m.passengers.length;
    for (let i = 0; i < this.guests.length; i++) {
      const guest = this.guests[i];
      const person = m.passengers[i];
      const row = Math.floor(i / 5),
        column = i % 5;
      let x = person?.x ?? hall.x - 47 + column * 25,
        y = person?.y ?? hall.y + 48 + row * 19;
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
      const walking = evacuating || person?.state !== "wait";
      if (person && walking && Math.abs(guest.x - x) > 0.08)
        guest.setFlipX(x < guest.x);
      guest
        .setVisible(i < count && progress < 0.985)
        .setPosition(
          x,
          y -
            Math.abs(Math.sin(m.age * (walking ? 14 : 2.8) + i)) *
              (walking ? 2 : 0.4),
        )
        .setDepth(y + 1)
        .setAngle(Math.sin(m.age * 2 + i) * 0.9);
    }
    this.queueLabel
      .setVisible(
        !evacuating &&
          m.queue > 0 &&
          Math.hypot(m.x - hall.x, m.y - hall.y) < 110,
      )
      .setPosition(hall.x + 35, hall.y + 18);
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
      if (worker.returning && worker.job !== "cook") {
        const k =
          worker.job === "porter"
            ? worker.cargo
            : worker.job === "stoker"
              ? "coal"
              : "scrap";
        for (let j = 0; j < 2; j++)
          this.item(
            this.detail,
            worker.x + (image.flipX ? 7 : -7),
            worker.y - 18 - j * 3,
            k,
            0.54,
          );
      }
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
