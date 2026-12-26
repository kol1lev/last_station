import Phaser from "phaser";
import { sites, source, type Place, type Site } from "./core";
import type { AlphaShift as Shift } from "./alpha";
import { targetFor } from "./guidance";
import type { Resource } from "./physical";
import type { Job } from "./crew";
import { B } from "./balance";
import { WORLD, POINTS, SPAWN, RESOURCE_POCKETS } from "./layout";

const ART = {
  fir: [67, 92, 0x427968],
  spruce: [67, 92, 0x4c897e],
  stump: [38, 29, 0xb48055],
  shale: [60, 42, 0x445c70],
  slate: [60, 42, 0x587489],
  "shale-chips": [42, 21, 0x718999],
  yard: [1840, 1160, 0xdce9e1],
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
type Ore = "wood" | "coal";
type NodeView = {
  id: number;
  resource: Ore;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  regrow: number;
};
type StrikeView = {
  seq: number;
  age: number;
  node: number;
  x: number;
  y: number;
  resource: Ore;
  actorX?: number;
  actorY?: number;
};
type Extract = {
  drops?: Array<{
    id: number;
    resource: Ore;
    x: number;
    y: number;
    count: number;
  }>;
  recipeAt?: (
    site: Place,
  ) => Array<{ icon: string; current: number; needed: number }>;
  nodes?: NodeView[];
  strikes?: StrikeView[];
  toolLevels?: Record<Ore, number>;
  admission?: {
    ready: boolean;
    reason: "cold" | "empty" | "ready" | "repair";
    queue: number;
    slots: number;
  };
};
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
  private readonly dropViews = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly recipeTexts = new Map<string, Phaser.GameObjects.Text>();
  private readonly resources = new Map<number, Phaser.GameObjects.Image>();
  private readonly closeProps: Phaser.GameObjects.Image[] = [];
  private readonly chips: Phaser.GameObjects.Graphics;
  private readonly gear: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Graphics;
  private readonly signs: Phaser.GameObjects.Graphics;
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
      ["water-tower", 741, 369, 1.03],
      ["platform-bench", 804, 438, 0.7],
      ["platform-bench", 805, 462, 0.68],
      ["baggage", 1053, 475, 0.74],
      ["baggage", 1325, 320, 0.7],
      ["platform-bench", 1013, 619, 0.7],
      ["baggage", 1140, 481, 0.67],
      ["platform-bench", 1188, 920, 0.77],
      ["water-tower", 284, 384, 0.88],
      ["baggage", 434, 776, 0.65],
      ["platform-bench", 1474, 532, 0.72],
    ] as const)
      this.closeProps.push(this.image(name, x, y, size).setDepth(y - 1));
    this.image("yard", 0, 0, 1).setOrigin(0).setDepth(-30);
    this.floor = scene.add.graphics().setDepth(-3);
    this.detail = scene.add.graphics().setDepth(1650);
    this.sourceStacks = scene.add.graphics().setDepth(1615);
    this.weather = scene.add.graphics().setDepth(1780);
    this.chips = scene.add.graphics().setDepth(1818);
    this.gear = scene.add.graphics().setDepth(1819);
    this.signs = scene.add.graphics().setDepth(1635);
    this.labels = scene.add.graphics().setDepth(1652);

    for (let i = 0; i < 2; i++) {
      this.coaches.push(
        this.image("coach", 0, 0, 1.04)
          .setRotation(0.041)
          .setVisible(false)
          .setDepth(95),
      );
    }
    for (const site of sites) {
      const scale =
        site.id === "train"
          ? 1.04
          : source(site.id)
            ? 1.08
            : site.id === "stove"
              ? 1.06
              : 1.05;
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
          color: "#fbf7e5",
          backgroundColor: "#274e56ee",
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5, 0)
        .setDepth(1656)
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
          .setDepth(1636)
          .setVisible(false),
      );
      this.places.push({ site, image, label });
    }

    for (let i = 0; i < B.maxQueue + 5; i++) {
      const guest = this.image("guest", 0, 0, 0.75).setVisible(false);
      this.guests.push(guest);
    }
    for (let i = 0; i < 4; i++) {
      const helper = this.image("helper", 0, 0, 0.87).setVisible(false);
      this.helpers.push(helper);
    }

    this.keeper = this.image("keeper", 0, 0, 0.94);
    this.handCargo = scene.add.graphics();
    // Removing this image from the main display list is handled by Container.
    this.actor = scene.add
      .container(SPAWN.x, SPAWN.y, [this.keeper, this.handCargo])
      .setDepth(1800);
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
      .setDepth(1790)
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
      .setDepth(1625);
    this.goalArrow = scene.add.graphics().setDepth(1760);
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
      .setDepth(1762);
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
      .setDepth(1641);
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
    this.chips.clear();
    this.gear.clear();
    this.signs.clear();
    this.labels.clear();
    for (const tag of this.recipeTexts.values()) tag.setVisible(false);
    this.sourceStacks.clear();
    this.goalArrow.clear();
    this.goalTag.setVisible(false);
    this.orderTag.setVisible(false);
    this.weather.clear();

    const extract = m as Shift & Extract;
    // Resource footprints are part of the baked yard texture.
    const departing = battle?.departure ?? -1;
    const trainTravel =
      departing < 0 ? 0 : clamp((departing - 0.22) / 0.78) * 720;
    for (let i = 0; i < this.coaches.length; i++) {
      const depot = sites.find((s) => s.id === "train")!;
      const x = depot.x - 199 - 182 * i + trainTravel;
      const y = depot.y - 20 + (x - depot.x) * 0.041;
      this.coaches[i]
        .setPosition(x, y)
        .setDepth(y - 1)
        .setVisible(!!battle && (battle.repair > i || !!battle.boarding));
    }
    for (const view of this.places) {
      const { site, label, image } = view;
      const shown = available.has(site.id);
      // The old lumber and mine delivery racks are replaced by individual living nodes.
      if ((site.id === "wood" || site.id === "coal") && extract.nodes?.length) {
        image.setVisible(false);
        label.setVisible(false);
        this.piles.get(site.id)?.clear();
        const district = [
          site,
          ...RESOURCE_POCKETS[site.id].map((point) => ({ ...site, ...point })),
        ].sort(
          (a, b) =>
            Math.hypot(m.x - a.x, m.y - a.y) - Math.hypot(m.x - b.x, m.y - b.y),
        )[0];
        if (Math.hypot(m.x - district.x, m.y - district.y) < 145) {
          // Name near the open path edge, not across tree tops.
          this.nearName(label, m, district, district.x - 39, district.y - 17);
        }
        continue;
      }
      // Future districts remain empty until their phase unlocks.
      image.setVisible(shown).setAlpha(1);
      if (shown && site.id !== "stove" && image.texture.key !== tex(site.id)) {
        image
          .setTexture(tex(site.id))
          .setDisplaySize(ART[site.id][0] * 1.05, ART[site.id][1] * 1.05);
        this.revealTime.set(site.id, t);
      }
      if (shown && !this.previouslyVisible.has(site.id))
        this.previouslyVisible.add(site.id);
      // Shallow directional cast shadows sit on the ground behind all feet.
      if (shown) {
        const half = source(site.id) ? 23 : site.id === "stove" ? 21 : 43;
        const px = site.x,
          py = site.y - 13;
        this.floor
          .fillStyle(0x547d90, 0.16)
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
      label.setVisible(false);
      this.fadeBehindKeeper(image, m.x, m.y);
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
          image.setTexture(key).setDisplaySize(112 * 1.06, 104 * 1.06);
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
        if (dep >= 0) label.setVisible(false);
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
      if (!shown) {
        if (["workshop", "store", "canteen", "train"].includes(site.id))
          this.recipeMarker(m, extract, view);
        continue;
      }
      this.recipeMarker(m, extract, view);
      if (!label.visible && Math.hypot(m.x - site.x, m.y - site.y) < 145) {
        if (site.id === "hall") {
          // Queue name sits over the hall front, separate from confirmation badge.
          this.nearName(label, m, site, site.x - 41, site.y - 36);
        } else if (site.id === "scrap") {
          this.nearName(
            label,
            m,
            site,
            site.x,
            site.y - view.image.displayHeight * 0.8 - 13,
          );
        } else {
          this.nearName(
            label,
            m,
            site,
            site.x,
            site.y - view.image.displayHeight * 0.82 - 13,
          );
        }
      }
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
      }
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

    for (const prop of this.closeProps) this.fadeBehindKeeper(prop, m.x, m.y);
    this.renderNodes(m, extract);
    this.renderDrops(m, extract);
    this.renderQueue(m, battle);
    this.renderHelpers(m);
    this.renderBattle(battle, t);
    this.renderPlayer(m, moving);
    this.renderTools(m, extract);
    this.renderFeedback(m);
    this.renderWeather(m);
    this.renderTransfers(m);
    this.purchasePads(m);
    this.wayfinder(m, objective);
  }

  private fadeBehindKeeper(
    im: Phaser.GameObjects.Image,
    px: number,
    py: number,
  ) {
    if (!im.visible) return;
    const h = im.displayHeight,
      w = im.displayWidth;
    // Only fade when the foreground silhouette touches the avatar's head/body.
    const occludes =
      im.y > py + 3 &&
      im.y - h * 0.84 < py - 13 &&
      Math.abs(im.x - px) < w * 0.39 + 5;
    im.setAlpha(occludes ? 0.43 : 1);
  }
  private renderNodes(m: Shift, v: Extract) {
    const nodes = v.nodes ?? [],
      strikes = v.strikes ?? [];
    for (const node of nodes) {
      const wood = node.resource === "wood",
        dead = node.hp <= 0;
      const k: ArtKey = wood
        ? dead
          ? "stump"
          : node.id % 2
            ? "spruce"
            : "fir"
        : dead
          ? "shale-chips"
          : node.id % 2
            ? "slate"
            : "shale";
      let im = this.resources.get(node.id);
      if (!im) {
        im = this.image(k, node.x, node.y, 1);
        this.resources.set(node.id, im);
      }
      const salt = (node.id * 43 + 7) % 11,
        sc = dead
          ? wood
            ? 1.0
            : 0.98
          : wood
            ? 0.93 + salt * 0.019
            : 0.93 + salt * 0.022;
      const last = [...strikes].reverse().find((e) => e.node === node.id);
      const dt = last ? m.age - last.age : 5;
      const kick =
        dt >= 0 && dt < 0.39 ? Math.exp(-dt * 9) * Math.sin(dt * 37 + 0.33) : 0;
      const life = node.hp / Math.max(1, node.maxHp);
      const regen = dead ? 1 : 1 - 0.045 * (1 - life);
      const shrink = regen * (1 - Math.abs(kick) * 0.085);
      if (im.texture.key !== tex(k)) im.setTexture(this.ensureTexture(k));
      im.setDisplaySize(
        ART[k][0] * sc * (1 + Math.abs(kick) * 0.035),
        ART[k][1] * sc * shrink,
      )
        .setAngle(kick * (wood ? 8 : 4.2) * (node.x >= m.x ? 1 : -1))
        .setPosition(node.x + (wood ? 0 : kick * 1.4), node.y)
        .setDepth(node.y - 0.5)
        .setVisible(true);
      this.fadeBehindKeeper(im, m.x, m.y);
      const near = Math.hypot(m.x - node.x, m.y - node.y);
      if (!dead && life < 1 && near < 75) {
        // Discrete damage notches replace floating text.
        const w = 14,
          x = node.x - w / 2,
          y = node.y + 2;
        this.floor
          .fillStyle(0x264858, 0.79)
          .fillRoundedRect(x - 1, y - 1, w + 2, 3.3, 1.6);
        for (let i = 0; i < node.hp; i++)
          this.floor
            .fillStyle(wood ? 0xffbe74 : 0xa5d6e5, 1)
            .fillRoundedRect(
              x + (i * w) / node.maxHp,
              y,
              w / node.maxHp - 0.6,
              1.6,
              0.7,
            );
      }
      if (dead && node.regrow > 0 && node.regrow < 2.1) {
        const a = 1 - node.regrow / 2.1;
        this.floor
          .lineStyle(0.7, wood ? 0x72a374 : 0x78a8b7, 0.45)
          .strokeEllipse(node.x, node.y, 13 + a * 7, 5 + a * 3);
      }
    }
    for (const e of strikes) {
      const age = m.age - e.age;
      if (age < 0 || age > 0.43) continue;
      const t = age / 0.43,
        wood = e.resource === "wood",
        salt = e.seq * 1.56;
      const x = e.x,
        y = e.y - (wood ? 15 : 10),
        g = this.chips;
      for (let k = 0; k < 6; k++) {
        const th = (k * Math.PI) / 3 + salt,
          dist = 6 + t * (16 + (k % 3) * 4),
          px = x + Math.cos(th) * dist,
          py =
            y +
            Math.sin(th) * dist * 0.42 -
            18 * Math.sin(t * Math.PI) +
            t * t * 4;
        g.fillStyle(
          k % 2 ? (wood ? 0xffcf86 : 0xc2e4e4) : wood ? 0xcb9053 : 0x7293a4,
          1 - t,
        ).fillTriangle(px - 1.5, py, px + 1.4, py - 1.6, px + 2.3, py + 1.1);
      }
      // The harvested piece pops visibly out of the tree/rock and drops
      // onto its own pile; only produce a landing effect for an actual pile.
      const drop = v.drops?.find((d) => d.id === e.node);
      if (drop && age < 0.32) {
        const f = age / 0.32;
        const xx = Phaser.Math.Linear(e.x, drop.x, f),
          yy =
            Phaser.Math.Linear(e.y - 18, drop.y, f) -
            14 * Math.sin(Math.PI * f);
        this.item(g, xx, yy, e.resource, 0.72);
      }
      if (t < 0.33) {
        g.lineStyle(1.2, 0xffefab, 1 - t * 3)
          .beginPath()
          .moveTo(x - 4, y + 1)
          .lineTo(x - 1, y - 0.6)
          .lineTo(x + 0.1, y - 5)
          .lineTo(x + 1.4, y - 0.5)
          .lineTo(x + 5, y)
          .strokePath();
      }
    }
  }
  private figure(
    key: string,
    x: number,
    y: number,
    content: string,
    color = "#264751",
    size = 12,
  ) {
    let text = this.recipeTexts.get(key);
    if (!text) {
      text = this.scene.add
        .text(x, y, content, {
          fontFamily: "system-ui,sans-serif",
          fontStyle: "bold",
          fontSize: size + "px",
          color,
        })
        .setOrigin(0.5)
        .setDepth(1654)
        .setResolution(2);
      this.recipeTexts.set(key, text);
    }
    text.setPosition(x, y).setVisible(true);
    if (text.text !== content) text.setText(content);
    if (text.style.color !== color) text.setColor(color);
    return text;
  }
  private renderDrops(m: Shift, v: Extract) {
    const alive = new Set<number>();
    for (const d of v.drops ?? []) {
      if (!d.count) continue;
      alive.add(d.id);
      let g = this.dropViews.get(d.id);
      if (!g) {
        g = this.scene.add.graphics();
        this.dropViews.set(d.id, g);
      }
      g.clear().setPosition(d.x, d.y).setDepth(1631);
      const pile = Math.min(13, d.count),
        salt = d.id * 0.754;
      g.fillStyle(0x547d86, 0.2).fillEllipse(
        0,
        3,
        24 + Math.min(8, pile),
        10 + Math.min(6, pile),
      );
      for (let i = 0; i < pile; i++) {
        const row = Math.floor(i / 4),
          angle = salt + ((i % 4) * Math.PI) / 2;
        const xx = Math.cos(angle) * (d.resource === "wood" ? 8 : 6),
          yy = Math.sin(angle) * 3.2 - row * 4.2;
        this.item(g, xx, yy, d.resource, d.resource === "wood" ? 0.88 : 1.08);
      }
      if (d.count >= 8 && Math.hypot(d.x - m.x, d.y - m.y) < 126) {
        g.fillStyle(0x243f45, 0.9).fillRoundedRect(7, -14, 18, 13, 4);
        this.figure(
          "drop." + d.id,
          d.x + 16,
          d.y - 7,
          String(d.count),
          "#f6f5d6",
          10,
        );
      }
    }
    for (const [id, g] of this.dropViews)
      if (!alive.has(id)) {
        g.destroy();
        this.dropViews.delete(id);
      }
  }

  private emblem(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    k: string,
    sz = 1,
  ) {
    if (k === "wood" || k === "coal" || k === "coin" || k === "scrap") {
      this.item(
        g,
        x,
        y - 1,
        k,
        sz * (k === "coin" ? 1.3 : k === "coal" ? 1.15 : 0.65),
      );
      return;
    }
    if (k === "repair") {
      // Wrench, not a text glyph; reads at all pixel densities.
      g.lineStyle(3.2 * sz, 0x527582, 1).lineBetween(
        x - 5 * sz,
        y + 5 * sz,
        x + 3.4 * sz,
        y - 3.4 * sz,
      );
      g.lineStyle(1.3 * sz, 0xa2c3c7, 1).lineBetween(
        x - 4.5 * sz,
        y + 4 * sz,
        x + 3 * sz,
        y - 3 * sz,
      );
      g.fillStyle(0x527582).fillTriangle(
        x - 1.3 * sz,
        y - 7 * sz,
        x + 6 * sz,
        y - 2.4 * sz,
        x - 1.2 * sz,
        y + 1.5 * sz,
      );
      g.fillStyle(0xfbfae6).fillTriangle(
        x + 0.8 * sz,
        y - 7.1 * sz,
        x + 3.7 * sz,
        y - 7.1 * sz,
        x + 6.3 * sz,
        y - 4.8 * sz,
      );
    } else if (k === "guest" || k === "crew") {
      g.fillStyle(k === "crew" ? 0xa77941 : 0x547f92).fillRoundedRect(
        x - 6.3 * sz,
        y - 1 * sz,
        12.6 * sz,
        8 * sz,
        3 * sz,
      );
      g.fillStyle(0xe1aa73).fillCircle(x, y - 5.0 * sz, 3.8 * sz);
      if (k === "crew")
        g.fillStyle(0xffca58).fillRoundedRect(
          x - 5.0 * sz,
          y - 8 * sz,
          10 * sz,
          2.8 * sz,
          0.9 * sz,
        );
    } else if (k === "lock") {
      g.lineStyle(2.1 * sz, 0x446773).strokeRoundedRect(
        x - 3.5 * sz,
        y - 7 * sz,
        7 * sz,
        8 * sz,
        3 * sz,
      );
      g.fillStyle(0x526e7c).fillRoundedRect(
        x - 6 * sz,
        y - 2 * sz,
        12 * sz,
        8 * sz,
        2 * sz,
      );
    } else {
      g.fillStyle(0xb67f41).fillCircle(x, y, 6 * sz);
      g.lineStyle(1.5 * sz, 0xfff5c8)
        .lineBetween(x - 3 * sz, y, x + 3 * sz, y)
        .lineBetween(x, y - 3 * sz, x, y + 3 * sz);
    }
  }

  private nearName(
    label: Phaser.GameObjects.Text,
    m: Shift,
    site: Site,
    x: number,
    y: number,
  ) {
    // Short proximity-only labels; reserve main HUD for the action explanation.
    if (Math.hypot(m.x - site.x, m.y - site.y) > 150) return;
    const cam = this.scene.cameras.main,
      box = cam.worldView,
      z = Math.max(0.1, cam.zoom);
    if (box.width > 0 && !box.contains(site.x, site.y)) return;
    if (label.text !== site.name) label.setText(site.name);
    const w = label.width;
    const sx =
      box.width > w + 16 / z
        ? clamp(x, box.left + w / 2 + 6 / z, box.right - w / 2 - 6 / z)
        : x;
    const sy = box.height > 0 ? Math.max(y, box.top + 68 / z) : y;
    label.setPosition(sx, sy).setVisible(true);
  }

  private recipeMarker(m: Shift, v: Extract, view: SiteView) {
    const site = view.site;
    if (!v.recipeAt) return;
    const all = v.recipeAt(site.id) ?? [];
    // Keep the station admission semaphore separate from the workshop recipes.
    const entries = all.filter(
      (e) =>
        e.needed > 0 && Number.isFinite(e.current) && Number.isFinite(e.needed),
    );
    if (
      !entries.length ||
      (site.id === "hall" && entries.every((e) => e.icon === "guest"))
    )
      return;
    // A small pointer assigns the plate to the actual building. Clamp within
    // the visible safe area when its foundation is on screen, never pull an
    // off-screen structure's card into another district.
    const repair = site.id === "stove" && !m.fixed;
    const locked = !view.image.visible;
    if (locked && Math.hypot(m.x - site.x, m.y - site.y) > 170) return;
    const list = entries.filter(
      (e) => e.icon !== "repair" || entries.length === 1,
    );
    let anchorX = site.x;
    const stoveHeight = m.fixed
      ? 116
      : m.stoveBuild.wood + m.stoveBuild.scrap > 0
        ? 105
        : 77;
    let anchorY = locked
      ? site.y - 22
      : site.id === "stove"
        ? site.y - stoveHeight
        : view.image.y - view.image.displayHeight * 0.91 - 16;
    const widths = list.map((e) =>
      Math.max(34, 25 + String(e.current + "/" + e.needed).length * 6.2),
    );
    const nearby = Math.hypot(m.x - site.x, m.y - site.y) < 150;
    const width =
      widths.reduce((a, b) => a + b, 0) + 10 + (repair || locked ? 18 : 0);
    const h = 25,
      g = this.labels;
    const cam = this.scene.cameras.main,
      viewBox = cam.worldView,
      zoom = Math.max(0.1, cam.zoom);
    // An offscreen foundation must not project half a recipe into the
    // adjacent building. Reveal its card once its own anchor enters view.
    if (viewBox.width > 0 && (site.x < viewBox.left || site.x > viewBox.right))
      return;
    if (viewBox.width > 0 && viewBox.contains(site.x, site.y)) {
      const margin = 7 / zoom;
      if (viewBox.width > width + margin * 2)
        anchorX = clamp(
          anchorX,
          viewBox.left + width * 0.5 + margin,
          viewBox.right - width * 0.5 - margin,
        );
      const top = viewBox.top + 66 / zoom + h * 0.5 + (nearby ? 16 : 0),
        bottom = viewBox.bottom - 27 / zoom - h * 0.5;
      if (top < bottom) anchorY = clamp(anchorY, top, bottom);
    }
    const tipX = clamp(
      site.x,
      anchorX - width * 0.5 + 8,
      anchorX + width * 0.5 - 8,
    );
    const left = anchorX - width * 0.5;
    if (nearby) {
      this.nearName(view.label, m, site, anchorX, anchorY - h / 2 - 16);
    }
    const muted = list.every((e) => e.current >= e.needed),
      c = muted ? 0x418365 : 0x527d7b;
    g.fillStyle(0x365c65, 0.22).fillRoundedRect(
      left + 1,
      anchorY - h / 2 + 2,
      width,
      h,
      7,
    );
    g.fillStyle(c, 0.98).fillRoundedRect(left, anchorY - h / 2, width, h, 7);
    g.fillStyle(0x365763, 1).fillTriangle(
      anchorX - 6,
      anchorY + 10,
      anchorX + 5,
      anchorY + 10,
      tipX,
      anchorY + 18,
    );
    g.fillStyle(0xfffbe8, 1).fillRoundedRect(
      left + 1.7,
      anchorY - h / 2 + 1.7,
      width - 3.4,
      h - 3.4,
      5.4,
    );
    g.fillStyle(0xfffbe8).fillTriangle(
      anchorX - 3.8,
      anchorY + 9,
      anchorX + 3.8,
      anchorY + 9,
      tipX,
      anchorY + 16,
    );
    let x = left + 6;
    if (repair || locked) {
      this.emblem(g, x + 7, anchorY, repair ? "repair" : "lock", 1);
      x += 18;
    }
    list.forEach((e, i) => {
      this.emblem(g, x + 9, anchorY, e.icon, 1);
      const w = widths[i],
        caption = e.current + "/" + e.needed;
      this.figure(
        "recipe." + site.id + "." + i,
        x + 21 + (w - 25) * 0.5,
        anchorY,
        caption,
        e.current >= e.needed ? "#1d8050" : "#214b56",
        11,
      );
      if (i < list.length - 1)
        g.lineStyle(0.75, 0xacc2b1, 0.7).lineBetween(
          x + w - 2,
          anchorY - 6,
          x + w - 2,
          anchorY + 6,
        );
      x += w;
    });
  }

  private badge(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    c: number,
    r: number,
  ) {
    g.fillStyle(0x335560, 0.27)
      .fillEllipse(x + 0.5, y + 1.4, r * 2.14, r * 2.1)
      .fillStyle(0xe6ecdb, 1)
      .fillCircle(x, y, r)
      .fillStyle(c, 1)
      .fillCircle(x, y, r - 1.25);
  }
  /** Draw a designed hand tool around its grip. The split blade silhouette reads at mobile scale. */
  private tool(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    a: number,
    kind: Ore,
    sz: number,
    gold: boolean,
  ) {
    const cs = Math.cos(a) * sz,
      sn = Math.sin(a) * sz;
    const pt = (u: number, v: number) =>
      new Phaser.Math.Vector2(x + cs * u - sn * v, y + sn * u + cs * v);
    const face = (c: number, ps: number[][]) =>
      g.fillStyle(c, 1).fillPoints(
        ps.map(([u, v]) => pt(u, v)),
        true,
      );
    face(0x3b453e, [
      [-3, -3],
      [1, -4],
      [16, -3],
      [17, 0.3],
      [0.5, 1.4],
      [-3.4, 0.6],
    ]);
    face(gold ? 0xe8a342 : 0xc18751, [
      [-4, -2],
      [0.8, -3],
      [16, -2.6],
      [16, -0.8],
      [0.6, 0.1],
      [-4, 0.1],
    ]);
    face(0x875b3d, [
      [-4, -2],
      [-0.5, -2.4],
      [-0.5, 0.7],
      [-4, 0.8],
    ]);
    if (kind === "wood") {
      face(0x2e4c59, [
        [12, -6],
        [16, -7],
        [19, -3],
        [20, 0],
        [24, 4],
        [23.5, 9],
        [18, 12],
        [14, 8],
        [15, 3],
        [12, 0],
      ]);
      face(gold ? 0xffcb58 : 0x7cb8bf, [
        [12.8, -5],
        [15.6, -6],
        [18, -3],
        [18.5, -0.2],
        [23, 4.4],
        [22.4, 7.2],
        [17.7, 8.5],
        [15.5, 5.8],
        [16, 2.4],
        [13.3, -0.5],
      ]);
      face(gold ? 0xffe8a1 : 0xe2f5ec, [
        [15.5, 5.8],
        [18.7, 7.6],
        [23, 4.4],
        [23.1, 7.8],
        [18, 10.5],
        [15, 8.6],
      ]);
    } else {
      face(0x28485b, [
        [11, -6],
        [16, -10],
        [24, -13],
        [20, -7],
        [16.5, -4],
        [18, 0.2],
        [19, 6],
        [18, 12],
        [15, 15],
        [15, 7],
        [13, 2.4],
        [12, -1.5],
      ]);
      face(gold ? 0xffcf6d : 0x99c8cf, [
        [12, -5.7],
        [16, -8.6],
        [23, -12],
        [19.3, -7.1],
        [15, -4.5],
        [17.1, -0.3],
        [18.2, 6],
        [16.4, 11],
        [16.1, 6.4],
        [13.7, 1],
        [12, -1.6],
      ]);
      face(0xe7eee1, [
        [16, -8.6],
        [23, -12],
        [19.3, -7.1],
        [18.9, -8],
      ]);
    }
    const r = pt(14, -2);
    g.fillStyle(gold ? 0xad7329 : 0x546971, 1).fillCircle(r.x, r.y, 1.15 * sz);
  }
  private renderTools(m: Shift, v: Extract) {
    const nodes = v.nodes ?? [],
      strikes = v.strikes ?? [],
      levels = v.toolLevels ?? { wood: 0, coal: 0 };
    const g = this.gear,
      t = m.age;
    for (const kind of ["wood", "coal"] as const) {
      const n = Math.min(3, levels[kind] ?? 0);
      if (n) {
        const r = kind === "wood" ? 29 : 36,
          speed = kind === "wood" ? 3.8 : -3.3;
        for (let i = 0; i < n; i++) {
          const a =
            t * speed + (i * Math.PI * 2) / n + (kind === "wood" ? 0 : 1.6);
          const x = m.x + Math.cos(a) * r,
            y = m.y - 9 + Math.sin(a) * r * 0.54;
          for (let j = 1; j <= 5; j++) {
            const b = a - Math.sign(speed) * (j - 1) * 0.063,
              c = b - Math.sign(speed) * 0.063;
            g.lineStyle(
              1.6,
              kind === "wood" ? 0xffc472 : 0xb1edf0,
              0.55 * (1 - j / 6),
            ).lineBetween(
              m.x + Math.cos(b) * r,
              m.y - 9 + Math.sin(b) * r * 0.54,
              m.x + Math.cos(c) * r,
              m.y - 9 + Math.sin(c) * r * 0.54,
            );
          }
          this.tool(g, x, y, a + Math.sign(speed) * 0.74, kind, 0.77, true);
        }
      }
    }
    const hit = [...strikes]
      .reverse()
      .find(
        (e) =>
          t - e.age < 0.58 &&
          t >= e.age &&
          !(levels[e.resource] ?? 0) &&
          Math.hypot((e.actorX ?? m.x) - m.x, (e.actorY ?? m.y) - m.y) < 22,
      );
    const next = nodes
      .filter((q) => q.hp > 0 && !levels[q.resource])
      .sort(
        (a, b) =>
          Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y),
      )[0];
    const near = next && Math.hypot(next.x - m.x, next.y - m.y) < 52;
    const node = hit ?? (near ? next : undefined);
    if (!node) return;
    const left = node.x < m.x ? -1 : 1,
      hx = m.x + left * 10,
      hy = m.y - 25;
    const angle = Math.atan2(node.y - 14 - hy, node.x - hx);
    const dt = hit ? t - hit.age : 1,
      chop =
        dt < 0.14
          ? 1 - dt / 0.14
          : dt < 0.48
            ? -0.72 * Math.sin(((dt - 0.14) * Math.PI) / 0.34)
            : -0.55;
    this.tool(g, hx, hy, angle + left * chop, node.resource, 1.04, false);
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
      this.chips.fillStyle(0x456979, 0.15).fillEllipse(x, y + 4, 10, 3.5);
      this.item(
        this.chips,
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
      const g = this.signs;
      if (p.key === "axe" || p.key === "pick") {
        this.badge(g, x, y - 1, 0x28665d, 8.5);
        this.tool(
          g,
          x - 2,
          y + 2,
          -0.63,
          p.key === "axe" ? "wood" : "coal",
          0.34,
          true,
        );
      } else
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
      const hasRecipe = (m as Shift & Extract).recipeAt?.(p.site)?.length ?? 0;
      const isTool = p.key === "axe" || p.key === "pick";
      tag.setVisible((close || !!order) && (isTool || !hasRecipe));
      if ((close || order) && (isTool || !hasRecipe)) {
        const st = sites.find((s) => s.id === p.site)!,
          dir = p.x < st.x ? -1 : 1;
        tag.setPosition(x + dir * 11, y + 15);
        const price = p.label.match(/(\d+)\s*(?:жет\.?|монет|₽)/i)?.[1];
        const count = order
          ? order.progress + "/" + order.total
          : (price ?? "");
        const shortName =
          p.key === "axe" ? "Топоры" : p.key === "pick" ? "Кирки" : "";
        const msg = (close && shortName ? shortName + " · " : "") + count;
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
      if (id === "wood" || id === "coal") {
        const g = this.goalArrow;
        this.badge(g, wx + nx * 13, wy + ny * 13, 0x486c72, 7);
        this.tool(g, wx + nx * 13 - 2, wy + ny * 13 + 2, -0.63, id, 0.28, true);
      }
    }
  }
  private renderPlayer(m: Shift, moving: boolean) {
    const dx = m.x - this.previousPosition.x;
    if (moving && Math.abs(dx) > 0.025) this.facingLeft = dx < 0;
    this.previousPosition = { x: m.x, y: m.y };
    // Player and carried stack stay in front even inside a tall canopy or roof.
    this.actor.setPosition(m.x, m.y).setDepth(1800);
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
          side * (12 + col * 5),
          -22 - row * 4 - Math.abs(step) * 2 + col,
          k,
          0.88,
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
        x = Phaser.Math.Linear(x, depot.x - (i % 2 ? 199 : 381), ease);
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
    // A semaphore attached to the entrance explains availability without covering
    // the queue or the player's face. Shape is redundant with colour for accessibility.
    const admission = (m as Shift & Extract).admission;
    const near = Math.hypot(m.x - hall.x, m.y - hall.y) < 154;
    const portrait = this.scene.scale.width < this.scene.scale.height;
    const sx = hall.x + (portrait ? 60 : 93),
      sy = hall.y - 46,
      ready = admission?.ready ?? false;
    this.queueLabel
      .setVisible(!evacuating && near)
      .setPosition(sx + 14, sy - 5);
    if (!evacuating) {
      const g = this.signs,
        c = ready
          ? 0x16825f
          : admission?.reason === "empty"
            ? 0x6c8392
            : 0xbe6148;
      g.lineStyle(2.8, 0x38606b, 1).lineBetween(sx, sy + 3, sx, sy + 11);
      this.badge(g, sx, sy, c, 10);
      if (ready) {
        g.lineStyle(2.1, 0xf4ffe3)
          .beginPath()
          .moveTo(sx - 4, sy)
          .lineTo(sx - 1.4, sy + 3)
          .lineTo(sx + 4.2, sy - 3.1)
          .strokePath();
        for (let q = 0; q < 2; q++) {
          const yy = hall.y + 9 + q * 6;
          g.lineStyle(1.5, 0x55bf81, 0.8)
            .beginPath()
            .moveTo(hall.x - 4, yy + 1.8)
            .lineTo(hall.x, yy - 1)
            .lineTo(hall.x + 4, yy + 1.8)
            .strokePath();
        }
      } else if (admission?.reason === "cold") {
        for (let i = 0; i < 6; i++) {
          const th = (i * Math.PI) / 3,
            x1 = sx + Math.cos(th) * 5.5,
            y1 = sy + Math.sin(th) * 5.5;
          g.lineStyle(1.1, 0xf4ffff).lineBetween(sx, sy, x1, y1);
          const bx = sx + Math.cos(th) * 3,
            by = sy + Math.sin(th) * 3;
          g.lineBetween(
            bx,
            by,
            bx + Math.cos(th - 0.65) * 2.5,
            by + Math.sin(th - 0.65) * 2.5,
          );
        }
      } else if (admission?.reason === "repair") {
        g.lineStyle(2.1, 0xfff0ce)
          .lineBetween(sx - 3.3, sy + 4, sx + 2.0, sy - 2.8)
          .lineBetween(sx - 0.6, sy - 4, sx + 4.2, sy - 0.6);
      } else {
        g.lineStyle(1.6, 0xf0f7ee)
          .strokeCircle(sx, sy, 4.6)
          .lineBetween(sx, sy, sx, sy - 2.7)
          .lineBetween(sx, sy, sx + 2.5, sy + 1.1);
      }
      const n = String(
        ready ? (admission?.slots ?? 0) : (admission?.queue ?? m.queue),
      );
      if (this.queueLabel.text !== n) this.queueLabel.setText(n);
    }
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
      if (worker.returning && worker.job !== "cook" && worker.load > 0) {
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
      const hall = sites.find((s) => s.id === "hall")!;
      const ox = hall.x - 588,
        oy = hall.y - 210;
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
            ox +
            pos.x +
            (pos.x < 590 ? -1 : 1) * Math.floor(i / bases.length) * 28,
          y = oy + pos.y;
        this.battlement(x, y);
      }
      for (let i = 0; i < Math.min(4, battle.gates); i++) {
        const x = ox + 490 + (i % 2) * 197,
          y = oy + 302 - Math.floor(i / 2) * 143;
        this.detail
          .fillStyle(0x536b6a)
          .fillRoundedRect(x - 15, y - 28, 30, 33, 2);
        this.detail.lineStyle(3, 0xc8d8cb).strokeRect(x - 12, y - 25, 24, 30);
        this.detail
          .lineStyle(2, 0x7b9b97)
          .strokeLineShape(new Phaser.Geom.Line(x, y - 23, x, y + 3));
      }
      for (let i = 0; i < Math.min(4, battle.towers); i++) {
        const x = ox + 478 + (i % 2) * 226,
          y = oy + 230 - Math.floor(i / 2) * 82;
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
        const x = ox + (i % 2 ? 660 : 512) + 8 * Math.sin(t * 0.7 + i),
          y = oy + 245 + Math.floor(i / 2) * 22;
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
        const st = (id: Place) => sites.find((x) => x.id === id)!;
        const path = [
          st("store"),
          st("wood"),
          st("coal"),
          st("yardCart"),
          st("store"),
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
        this.floor
          .fillStyle(0xffbc61, flash * 0.15)
          .fillCircle(ox + 590, oy + 240, 245);
        this.detail
          .lineStyle(3, 0xffd99c, flash)
          .strokeCircle(ox + 590, oy + 240, 35 + (1 - flash) * 250);
      }
      for (const monster of battle.monsters) {
        enemyIds.add(monster.id);
        const image =
          this.enemies.get(monster.id) ??
          this.image("beast", monster.x, monster.y, 0.85);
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
      // Most feedback is already physical (flight, cut, impact). Keep only money.
      if (/пассажир/i.test(m.notice) && /\+?6|жетон/i.test(m.notice))
        label = "+6";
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
          clamp(this.rewardOrigin.x, 80, WORLD.width - 80),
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
    for (let i = 0; i < 154; i++) {
      const x = (i * 89.7 + t * (14 + (i % 3) * 7)) % WORLD.width;
      const y = (i * 37.13 + t * (7 + (i % 5) * 3)) % WORLD.height;
      const toStove = Math.hypot(x - POINTS.stove.x, y - POINTS.stove.y);
      if (m.fuelled && toStove < m.heat * 0.85) continue;
      this.weather
        .fillStyle(0xffffff, 0.28 + (i % 4) * 0.13)
        .fillCircle(x, y, 1.1 + (i % 3) * 0.55);
    }
  }
}
