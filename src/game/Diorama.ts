import Phaser from "phaser";
import { sites, source, type Place, type Site } from "./core";
import type { AlphaShift as Shift } from "./alpha";
import { automaticGuideGoal,guidanceGoal,isPurchasePadVisible,type AutomaticGuide } from "./guidance.ts";
import {padFootprint,padDiamond,diamondFootprint,serviceFoundation,goalServiceSite,destinationServiceSite,goalPurchasePad,endpointPad,approachArrow,guideArrowShape,clearGuidePrices,type GuidePriceRect} from "./world-markers.ts";
import { tutorialGoal, type TutorialGoal } from "./tutorial.ts";
import { PAYMENT_KEYS, costAmount, type Resource } from "./physical";
import {HIRE_MARKER_SECONDS,type HireMarker} from "./hire-feedback.ts";
import type { Job,Worker } from "./crew";
import { B } from "./balance";
import { FORT_SITES, fortById, nearestFort, type FortId } from "./perimeter.ts";
import {ARCHER_CAP,type Battle} from "./battle.ts";
import {PLATFORM_ATTACK_POINT,structureId,structurePoint,type StructureId} from "./structures.ts";
import { RESOURCE_FACES } from "./resource-figures.ts";
import { orbitTargets } from "./orbit.ts";
import type { PhaseCueFrame } from "./phase-cue.ts";
import { isUpgrade, isArchery, needsLongHold, UPGRADE_PADS } from "./upgrades.ts";
import { WORLD, POINTS, SPAWN, EXPANSION, MINE,PASSENGER_EXIT,ARCHER_TOWER } from "./layout";

const ART = {
  fir: [67, 92, 0x427968],
  spruce: [67, 92, 0x4c897e],
  stump: [38, 29, 0xb48055],
  shale: [60, 42, 0x445c70],
  slate: [60, 42, 0x587489],
  ore:[60,42,0x939da1], "ore-rich":[60,42,0xb5c0c4],"ore-chips":[42,21,0x909b9f],
  mine:[150,120,0x657c83],
  "shale-chips": [42, 21, 0x718999],
  yard: [WORLD.width, WORLD.height, 0xdce9e1],
  "water-tower": [90, 132, 0xbd7753],
  archerTower:[90,132,0x8f7956],"archer-tower-base":[90,132,0x9b8772],
  archer:[52,66,0x6a8f73],"archer-east":[52,66,0x6a8f73],"archer-north":[52,66,0x6a8f73],
  bow:[48,48,0xbda16b],
  freight:[52,66,0xc29155],"freight-east":[52,66,0xc29155],"freight-north":[52,66,0xc29155],
  "wall-flat-140":[152,44,0x9e7650],"wall-flat-170":[182,44,0x9e7650],"gate-flat-80":[92,44,0x9e7650],
  "wall-side-210":[52,250,0x9e7650],"wall-side-49":[52,89,0x9e7650],"gate-side-76":[52,116,0x9e7650],
  "platform-bench": [76, 47, 0x926f51],
  baggage: [62, 51, 0xc69251],
  worksite: [145, 87, 0x90a9ae],
  coal: [112, 104, 0x405562],
  wood: [112, 104, 0xb79667],
  scrap: [112, 104, 0x64838b],
  stove: [132, 126, 0x35575e],
  "stove-cold": [132, 126, 0x35575e],
  "stove-base": [132, 126, 0x9c8d78],
  "stove-frame": [132, 126, 0x928273],
  hall: [196, 151, 0xa8795b],
  "hall-cold":[196,151,0x546f83],"hall-glow":[196,151,0xe6b253],
  "ruined-hall":[196,151,0x91847b],
  "ruined-stove":[132,126,0x88756a],
  "ruined-workshop":[164,128,0x8c8078],
  workshop: [164, 128, 0x546d79],
  store: [164, 128, 0x8c7058],
  canteen: [164, 128, 0xcc8a65],
  "resource-coal":[48,48,0x2f424c],
  "resource-wood":[48,48,0xb68d60],"resource-scrap":[48,48,0x899ba6],
  train: [224, 112, 0x385b68],
  "train-stage-0":[224,112,0x385b68],"train-stage-1":[224,112,0x385b68],"train-stage-2":[224,112,0x385b68],
  "train-stage-3":[224,112,0x385b68],"train-stage-4":[224,112,0x385b68],
  coach: [180, 94, 0xa97955],
  siding: [112, 104, 0x9f9f88],
  yardCart: [112, 104, 0x8e745d],
  keeper: [52, 66, 0xe67941],
  guest: [52, 66, 0xa86b65],
  helper: [52, 66, 0x6da398],
  beast: [72, 68, 0x8bc9d2],
  "keeper-north":[52,66,0xe67941], "keeper-east":[52,66,0xe67941],
  "guest-north":[52,66,0xa86b65], "guest-east":[52,66,0xa86b65],
  "helper-north":[52,66,0x6da398], "helper-east":[52,66,0x6da398],
  mechanic:[52,66,0x81d4da],"mechanic-north":[52,66,0x81d4da],"mechanic-east":[52,66,0x81d4da],
  wrench:[48,48,0x7e9eaf],
  "food-cart-icon":[48,48,0xd3ad70],
  "food-cart":[74,58,0xba925b],"food-cart-east":[74,58,0xba925b],"food-cart-north":[74,58,0xba925b],
  "resource-coin":[48,48,0xffd35f],
  guard:[52,66,0x547b84], "guard-north":[52,66,0x547b84], "guard-east":[52,66,0x547b84],
  "beast-north":[72,68,0x8bc9d2], "beast-east":[72,68,0x8bc9d2],
  "tower-local":[84,116,0x547b84],
  "wall-flat":[112,44,0x9e7650],"gate-flat":[112,44,0x9e7650],
  "wall-side":[52,140,0x9e7650],"gate-side":[52,140,0x9e7650],
  axe:[48,48,0x7bcdd9],
  backpack:[48,48,0xbd9056],
  upgrade:[48,48,0xb5e6b7],
  sword:[48,48,0x7bcdd9],
  pickaxe:[48,48,0x7bcdd9],

} as const;
type ArtKey = keyof typeof ART;
type Point = { x: number; y: number };
type Ore = "wood" | "coal" | "scrap";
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
  toolLevels?: Record<"wood"|"coal", number>;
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
  boardingAt?:number;
  aliveTime?:number;
  boardingRemaining?:number;
};
type SiteView = {
  site: Site;
  image: Phaser.GameObjects.Image;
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
  private readonly dropViews = new Map<number,{image:Phaser.GameObjects.Image;texture:Phaser.Textures.CanvasTexture;key:string;pile:number}>();
  private readonly recipeTexts = new Map<string, Phaser.GameObjects.Text>();
  private readonly resources = new Map<number, Phaser.GameObjects.Image>();
  private readonly closeProps: Phaser.GameObjects.Image[] = [];
  private readonly chips: Phaser.GameObjects.Graphics;
  private readonly gear: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Graphics;
  private readonly signs: Phaser.GameObjects.Graphics;
  private readonly places: SiteView[] = [];
  private readonly guests: Phaser.GameObjects.Image[] = [];
  private readonly guestIds:number[]=[];
  private readonly helpers: Phaser.GameObjects.Image[] = [];
  private readonly workerTools:Phaser.GameObjects.Image[]=[];
  private readonly cookCarts:Phaser.GameObjects.Image[]=[];
  private readonly cartMeals:Phaser.GameObjects.Graphics[]=[];
  private readonly cartOffsets=new WeakMap<Phaser.GameObjects.Image,Point>();
  private readonly coaches: Phaser.GameObjects.Image[] = [];
  private readonly boarders:Phaser.GameObjects.Image[]=[];
  private readonly directionPos=new WeakMap<Phaser.GameObjects.Image,Point>();
  private readonly fortViews=new Map<FortId,{fence:Phaser.GameObjects.Graphics; tiles:Phaser.GameObjects.Image[]}>();
  private readonly archerViews:Phaser.GameObjects.Image[]=[];
  private readonly freightView:Phaser.GameObjects.Image;
  private readonly freightCargo:Phaser.GameObjects.Graphics;
  private orbitTime=-1;
  private orbitOpacity={wood:0,coal:0,sword:0};

  private readonly swords:Phaser.GameObjects.Image[]=[];
  private readonly enemies = new Map<number, Phaser.GameObjects.Image>();
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly detail: Phaser.GameObjects.Graphics;
  private readonly weather: Phaser.GameObjects.Graphics;
  private readonly labelMeasure=document.createElement("canvas").getContext("2d");
  private readonly hallGlow:Phaser.GameObjects.Image;
  private lastRenderedCue?:PhaseCueFrame["kind"];
  private readonly reducedMotion=typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly reward: Phaser.GameObjects.Text;
  private readonly hireLabels=new Map<HireMarker,Phaser.GameObjects.Text>();
  private readonly hireBadges:Phaser.GameObjects.Graphics;
  private readonly rewardCoin:Phaser.GameObjects.Image;
  private readonly handCargo: Phaser.GameObjects.Graphics;
  private readonly goalTag: Phaser.GameObjects.Text;
  private readonly tutorialAccent: Phaser.GameObjects.Graphics;
  private readonly orderTag: Phaser.GameObjects.Text;
  private readonly sourceStacks: Phaser.GameObjects.Graphics;
  private readonly piles = new Map<Place, Phaser.GameObjects.Graphics>();
  private readonly padLabels = new Map<string, Phaser.GameObjects.Text>();
  private readonly guidePriceRects:GuidePriceRect[]=[];
  private readonly repairRecipeRects:(GuidePriceRect&{site:Place})[]=[];
  repairRecipeSiteAt(x:number,y:number):Place|undefined{
    return this.repairRecipeRects.find(r=>x>=r.x&&x<=r.x+r.width&&y>=r.y&&y<=r.y+r.height)?.site;
  }
  private readonly padIcons=new Map<string,Phaser.GameObjects.Image>();
  private readonly padPriceIcons=new Map<string,Phaser.GameObjects.Image>();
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
      ["platform-bench", 780, 502, 0.7],
      ["platform-bench", 805, 462, 0.68],
    ] as const)
      this.closeProps.push(this.image(name, x+EXPANSION.x, y+EXPANSION.y, size).setDepth(y+EXPANSION.y-1));
    this.image("yard", 0, 0, 1).setOrigin(0).setDepth(-30);
    this.floor = scene.add.graphics().setDepth(-3);
    this.detail = scene.add.graphics().setDepth(1650);
    this.sourceStacks = scene.add.graphics().setDepth(1615);
    this.weather = scene.add.graphics().setDepth(1780);
    this.hallGlow=this.image("hall-glow",POINTS.hall.x,POINTS.hall.y-9,1.05).setDepth(POINTS.hall.y-9.5).setVisible(false);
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
      if(site.id==="defense")continue;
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
        fortById(site.id) ? "worksite" : site.id==="scrap"?"mine":site.id==="train"?"train-stage-0":site.id as ArtKey,
        site.x,
        site.id==="scrap"?MINE.portalY:site.y - (isTrain ? 20 : 9),
        scale,
      )
        .setDepth((site.id==="scrap"?MINE.portalY:site.y)-10)
        .setVisible(false);
      if (isTrain) image.setRotation(0.041);
      if (source(site.id))
        this.piles.set(site.id, scene.add.graphics().setDepth(site.y - 4));
      this.places.push({ site, image });
      const fort=fortById(site.id);
      if(fort){
        const key=(fort.kind+"-"+(fort.axis==="x"?"flat":"side")+"-"+fort.span) as ArtKey;
        const origin=fort.axis==="x"?37/44:(fort.span/2+32)/(fort.span+40);
        this.fortViews.set(fort.id,{
          fence:scene.add.graphics().setDepth(fort.y-1),
          tiles:[this.image(key,fort.x,fort.y,1).setOrigin(.5,origin).setDepth(fort.y-2).setVisible(false)],
        });
      }
    }

    for (let i = 0; i < 25; i++) {
      const guest = this.image("guest", 0, 0, 0.75).setVisible(false);
      this.guests.push(guest);
    }
    for(let i=0;i<12;i++)this.boarders.push(this.image("guest",0,0,.75).setVisible(false));
    for (let i = 0; i < 6; i++) {
      const helper = this.image("helper", 0, 0, 0.87).setVisible(false);
      this.helpers.push(helper);
      this.workerTools.push(this.image("wrench",0,0,.44).setOrigin(.5).setDepth(1656).setVisible(false));
      this.cookCarts.push(this.image("food-cart",0,0,.84).setVisible(false));
      this.cartMeals.push(scene.add.graphics().setVisible(false));
    }

    this.freightView=this.image("freight",0,0,.9).setVisible(false);
    this.freightCargo=scene.add.graphics().setVisible(false);
    for(let i=0;i<3;i++)this.archerViews.push(this.image("archer",0,0,.87).setVisible(false));
    this.keeper = this.image("keeper", 0, 0, 0.94);
    this.handCargo = scene.add.graphics();
    for(let i=0;i<3;i++)this.swords.push(this.image("sword",0,0,.67).setOrigin(.5).setDepth(1821).setVisible(false));
    // Removing this image from the main display list is handled by Container.
    this.actor = scene.add
      .container(SPAWN.x, SPAWN.y, [this.keeper, this.handCargo])
      .setDepth(1800);
    this.hireBadges=scene.add.graphics().setDepth(1830);
    this.rewardCoin=this.image("resource-coin",0,0,.62).setOrigin(.5).setDepth(1791).setVisible(false);
    this.reward = scene.add
      .text(0, 0, "", {
        fontFamily: "Nunito, system-ui, sans-serif",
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
    // Above the highlighted resource, below shop figures, queue meters,
    // moving keeper and physical tools. No new images or per-frame objects.
    this.tutorialAccent = scene.add.graphics().setDepth(1632.5);
    this.goalTag = scene.add
      .text(0, 0, "", {
        fontFamily: "Nunito, system-ui, sans-serif",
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
        fontFamily: "Nunito, system-ui, sans-serif",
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
      this.goalTag,
      this.orderTag,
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
    const image=this.scene.add
      .image(x, y, this.ensureTexture(name))
      .setOrigin(0.5, 0.91)
      .setDisplaySize(width * scale, height * scale);
    // Phaser 4.2.1 may corrupt overlapping transparent character quads in a
    // shared WebGL batch. Isolate the few moving characters; keep scenery batched.
    if(this.scene.sys.game.renderer.type===Phaser.WEBGL&&(["guest","helper","beast","archer","mechanic","freight"] as ArtKey[]).includes(name)){
      const step=image.renderWebGLStep;
      image.renderWebGLStep=function(...args:Parameters<typeof step>){
        const nodes=args[0].renderNodes;
        nodes.finishBatch();
        step.apply(this,args);
        nodes.finishBatch();
      };
    }
    return image;
  }

  render(m: Shift, moving: boolean, frozen: boolean, dest?: Point,cue:PhaseCueFrame={elapsed:0,strength:0,reveal:1}): void {
    const t = m.age;
    const battle = (m as Shift & { battle?: BattleView }).battle;
    // Update a freshly created shift even when it starts on a pause screen.
    if (frozen && t === this.lastTime && m.noticeId === this.lastNotice&&cue.kind===this.lastRenderedCue) return;
    this.lastRenderedCue=cue.kind;
    if (t < this.lastTime || m.phase < this.lastPhase) {
      this.lastNotice = -1;
      this.rewardStart = -10;
      this.facingLeft = false;
      this.previouslyVisible.clear();
      this.revealTime.clear();
    }
    this.lastTime = t;
    this.lastPhase = m.phase;
    const active = m.near()?.id;
    const lesson = tutorialGoal(m);
    const objective = lesson ?? guidanceGoal(m);
    const autoGuide=automaticGuideGoal(m,objective);
    const targetService=dest?destinationServiceSite(dest):autoGuide?goalServiceSite(autoGuide):undefined;
    const available = new Set(m.visible().map((s) => s.id));
    const repairPadSites=new Set(m.pads.filter(p=>p.key==="rebuild"||p.key==="patch").map(p=>p.site));
    this.floor.clear();
    this.guidePriceRects.length=0;
    this.repairRecipeRects.length=0;
    this.detail.clear();
    this.chips.clear();
    this.gear.clear();
    this.signs.clear();
    this.labels.clear();
    for (const tag of this.recipeTexts.values()) tag.setVisible(false);
    this.sourceStacks.clear();
    this.tutorialAccent.clear();
    this.goalTag.setVisible(false);
    this.orderTag.setVisible(false);
    this.weather.clear();
    this.hallGlow.setVisible(false);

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
        .setVisible(!!battle && (battle.repair >= 4+i || !!battle.boarding) && this.inView(x,y,190));
    }
    const nearestPlot=nearestFort(m.x,m.y);
    for (const view of this.places) {
      const { site, image } = view;
      const shown = available.has(site.id);
      // Canvas otherwise submits small props in distant districts on every frame.
      const visualX=site.x+(site.id==="train"?trainTravel:0),visualY=site.y+(site.id==="train"?trainTravel*.041:0);
      if(!this.inView(visualX,visualY,230)){
        image.setVisible(false);this.piles.get(site.id)?.clear();continue;
      }
      if(fortById(site.id)){
        image.setVisible(false);
        // Compact sections are adjacent. Only the closest actual build pad
        // shows a full recipe; nearby sections retain their simple ground +.
        if(shown&&nearestPlot.id===site.id&&Math.hypot(m.x-site.x,m.y-site.y)<35)this.recipeMarker(m,extract,view,repairPadSites);
        continue;
      }
      // The old lumber and mine delivery racks are replaced by individual living nodes.
      if ((site.id === "wood" || site.id === "coal") && extract.nodes?.length) {
        image.setVisible(false);
        this.piles.get(site.id)?.clear();
        continue;
      }
      // Empty crew lots have no ghost, cast shadow or ruined model. The open
      // ground and purchase tiles remain usable, independently of the artwork.
      const present=shown&&m.hasBuilding(site.id);
      const preview=m.phase>1&&!shown&&["train","siding","yardCart"].includes(site.id);
      image.setVisible(present||preview).setAlpha(shown?1:.29);
      const structural=present&&structureId(site.id)&&m.battle?m.battle.getStructure(site.id):undefined;
      const ruined=!!structural&&structural.hp<=0;
      const normal=site.id as ArtKey;
      const trainStage=battle?.repair??Number(m.trainFrameBuilt);
      const desired:ArtKey=site.id==="train"?(trainStage>=5?"train":`train-stage-${trainStage}` as ArtKey):site.id==="archerTower"?(m.battle?.archerTower?"archerTower":"archer-tower-base"):ruined?(site.id==="hall"?"ruined-hall":site.id==="stove"?"ruined-stove":"ruined-workshop"):site.id==="hall"&&m.phase===1?"hall-cold":normal;
      if ((shown||site.id==="train"&&preview) && site.id !== "stove" && site.id!=="scrap" && image.texture.key !== tex(desired)) {
        image
          .setTexture(tex(desired))
          .setDisplaySize(ART[normal][0] * 1.05, ART[normal][1] * 1.05);
        this.revealTime.set(site.id, t);
      }
      if (shown && !this.previouslyVisible.has(site.id))
        this.previouslyVisible.add(site.id);
      // Shallow directional cast shadows sit on the ground behind all feet.
      if (present) {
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
      if(present)this.fadeBehindKeeper(image,m.x,m.y);
      const progress=present&&!this.reducedMotion?m.buildingProgress(site.id):1;
      if(progress<1)this.buildCrewHouse(image,progress);
      else if(image.isCropped)image.setCrop();
      if(shown&&site.id==="hall"&&m.phase>=2&&!ruined){
        // Overlay uses the exact original SVG origin and follows any keeper
        // occlusion fade. The windows and lamps belong to the building.
        const glow=cue.kind==="development"?.25+.75*cue.reveal:1;
        this.hallGlow.setVisible(true).setPosition(image.x,image.y).setDepth(image.depth+.5).setAlpha(image.alpha*glow);
      }
      const x = site.x,
        y = site.y;
      if (site.id === "stove") {
        const parts = m.stoveBuild.wood + m.stoveBuild.scrap;
        const key = tex(
          ruined ? "ruined-stove" : !m.fixed
            ? parts === 0
              ? "stove-base"
              : "stove-frame"
            : m.fuelled && m.heat > 0
              ? "stove"
              : "stove-cold",
        );
        if (image.texture.key !== key)
          image.setTexture(key).setDisplaySize(132 * 1.06, 126 * 1.06);
        if (m.fuelled && m.heat > 0) {
          const glow = 0.05 + (m.heat / 100) * 0.13;
          this.floor.fillStyle(0xfcb66e, glow).fillEllipse(x, y - 5, 114, 78);
          this.floor.fillStyle(0xffcd7d, glow).fillEllipse(x, y - 5, 78, 52);
          if(!ruined)this.smoke(x+4,y-111,t,.78,6);
        }
      } else if (site.id === "train") {
        const dep = battle?.departure ?? -1;
        const travel = trainTravel;
        image
          .setPosition(x + travel, y - 20 + travel * 0.041)
          .setDepth(y + travel * 0.041);
        if (dep < 0 && battle) {
          for (let part = 0; part < 5; part++) {
            const px = x - 18 + part * 9;
            this.detail
              .fillStyle(part < battle.repair ? 0xe2a457 : 0x779495)
              .fillRoundedRect(px, y - 8, 6, 5, 2);
          }
        }
        if(battle?.boarding&&dep<0&&(battle.boardingRemaining??0)>0){
          this.figure("train.boarding",site.x,site.y-142,Math.ceil(battle.boardingRemaining!)+"с","#315c4d",12);
          this.dockMeter(site.x,site.y-127,1-battle.boardingRemaining!/B.boardingSec);
        }
        if ((battle?.repair ?? 0) >= 5 || dep >= 0) {
          this.smoke(image.x + 28, image.y - 73, t, 1.15, 7);
        }
      }
      if (!shown) {
        if (["workshop", "store", "canteen", "train"].includes(site.id))
          this.recipeMarker(m, extract, view,repairPadSites);
        continue;
      }
      if(structural&&structural.hp<structural.maxHp-.01&&structureId(site.id))
        this.renderStructureDamage(site.id,image,structural.hp,structural.maxHp,t,m);
      this.recipeMarker(m, extract, view,repairPadSites);
      const order = m.construction.find((c) => c.site === site.id && (c.key!=="mechanic"||m.phase>=3));
      const isStove = site.id === "stove" && !m.fixed && (m.phase>1||objective.site==="stove"||active==="stove");
      const isObjective = site.id===targetService;
      const selected = site.id === active;
      const workPad =
        !!order ||
        isStove ||
        (!source(site.id) && m.phase > 1 && site.id !== "hall"&&site.id!=="archerTower");
      const singlePurchaseTile=site.id==="train"||site.id==="archerTower"||repairPadSites.has(site.id);
      const foundation=site.id==="hall"||site.id==="stove"?serviceFoundation(site.id):undefined;
      // These two stone aprons are the visible service squares. While they
      // are the guide target its outline is drawn once below; otherwise the
      // normal local feedback follows the same existing paving geometry.
      if (!singlePurchaseTile&&(workPad || selected || isObjective)&&!(foundation&&isObjective)) {
        const marker=foundation??{x,y:y+1,w:selected||isObjective?35:29,h:selected||isObjective?14:11};
        this.pad(
          marker.x,
          marker.y,
          marker.w,
          marker.h,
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
      if (!singlePurchaseTile&&(order || isStove)) {
        const total = order?.total ?? 3,
          n = order?.progress ?? m.stoveBuild.wood + m.stoveBuild.scrap,
          k = clamp(n / Math.max(1, total));
        this.dockMeter(x, y + 8, k);
      }
      if (source(site.id)) this.piles.get(site.id)?.clear();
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
      const z=Math.max(.1,this.scene.cameras.main.zoom);
      this.floor.lineStyle(1.7/z,0x456976,.68);
      // A bounded, uniform trail in the requested direction, not an
      // unbounded string stretched all the way across the map.
      for(let i=0;i<6;i++){
        const step=(25+i*24)/z;if(step>=distance-16)break;
        this.floor.strokeCircle(m.x+((dest.x-m.x)*step)/distance,m.y+((dest.y-m.y)*step)/distance,2.5/z);
      }
      const pad=endpointPad(m.pads,dest),service=destinationServiceSite(dest);
      const outline=pad?padFootprint(pad,5):service?diamondFootprint(serviceFoundation(service),3):undefined;
      if(outline)this.floor.lineStyle(2.7,0xd78a45,.9).strokePoints(outline.map(p=>new Phaser.Math.Vector2(p.x,p.y)),true);
      else this.floor.lineStyle(2,0xd78a45,.9).strokeEllipse(dest.x,dest.y,25+5*Math.sin(t*3),12);
    }

    for (const prop of this.closeProps) {prop.setVisible(this.inView(prop.x,prop.y,155));this.fadeBehindKeeper(prop,m.x,m.y);}
    this.renderNodes(m, extract);
    this.renderDrops(m, extract);
    this.renderQueue(m, battle);
    this.renderHelpers(m);
    this.renderBattle(m.battle, t);
    this.renderPlayer(m, moving);
    this.renderTools(m, extract);
    this.renderFeedback(m);
    this.renderDevelopmentGlow(cue);
    this.renderWeather(m,cue);
    this.renderTransfers(m);
    this.purchasePads(m,cue);
    if(autoGuide&&!dest&&!(m.battle&&m.battle.departure>=0))this.renderTutorial(m,autoGuide);
  }

  departureRoof(){
    const locomotive=this.places.find(v=>v.site.id==="train")?.image;
    if(!locomotive?.visible)return;
    const bounds=locomotive.getBounds();
    return {x:locomotive.x,y:bounds.top-4};
  }
  private inView(x:number,y:number,margin=100) {
    const v=this.scene.cameras.main.worldView;
    return !v.width || (x>=v.left-margin&&x<=v.right+margin&&y>=v.top-margin&&y<=v.bottom+margin);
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
    const view=this.scene.cameras.main.worldView;
    const hitByNode=new Map(strikes.map(e=>[e.node,e]));
    for (const node of nodes) {
      if(view.width>0 && (node.x<view.left-110 || node.x>view.right+110 || node.y<view.top-130||node.y>view.bottom+130)){
        this.resources.get(node.id)?.setVisible(false);continue;
      }
      const wood = node.resource === "wood",
        dead = node.hp <= 0;
      const k: ArtKey = node.resource==="scrap" ? dead?"ore-chips":node.id%2?"ore-rich":"ore" : wood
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
      const last = hitByNode.get(node.id);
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
          k % 2 ? (wood ? 0xffcf86 : e.resource==="scrap"?0xdfe5e6:0x54636a) : wood ? 0xcb9053 : e.resource==="scrap"?0x83959d:0x293b45,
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
  private labelWidth(text:string,size:number){
    const c=this.labelMeasure;if(!c)return text.length*size*.66;
    c.font=`700 ${size}px Nunito,system-ui,sans-serif`;return c.measureText(text).width;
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
          fontFamily: "Nunito, system-ui, sans-serif",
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
  /** Ground piles have at most 13 visible pieces, but may store any quantity.
   * Rasterize their unchanged geometry once per visible-count change instead
   * of submitting hundreds of identical polygon fills per pile each frame. */
  private paintPile(texture:Phaser.Textures.CanvasTexture,resource:Ore,pile:number,id:number){
    const c=texture.context;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,texture.width,texture.height);
    c.setTransform(2,0,0,2,56,76);
    c.fillStyle="rgba(84,125,134,.2)";
    c.beginPath();c.ellipse(0,3,(24+Math.min(8,pile))/2,(10+Math.min(6,pile))/2,0,0,Math.PI*2);c.fill();
    const salt=id*.754;
    const stroke=resource==="wood"?0x91623e:resource==="scrap"?0x516471:0x182b37;
    c.lineJoin="round";c.strokeStyle="#"+stroke.toString(16).padStart(6,"0");
    for(let i=0;i<pile;i++){
      const row=Math.floor(i/4),angle=salt+(i%4)*Math.PI/2;
      const x=Math.cos(angle)*(resource==="wood"?8:6),y=Math.sin(angle)*3.2-row*4.2,s=resource==="wood"?.88:1.08;
      const factor=(resource==="coal"?.37:.44)*s;c.lineWidth=.78*s;
      for(const face of RESOURCE_FACES[resource]){
        c.beginPath();
        for(const [j,[u,v]] of face.points.entries()){
          const px=x+(u-24)*factor,py=y+(v-25)*factor;
          if(j===0)c.moveTo(px,py);else c.lineTo(px,py);
        }
        c.closePath();c.fillStyle="#"+face.fill.toString(16).padStart(6,"0");c.fill();c.stroke();
      }
    }
    c.setTransform(1,0,0,1,0,0);
    texture.refresh();
  }
  private renderDrops(m:Shift,v:Extract){
    const alive=new Set<number>();
    for(const d of v.drops??[]){
      if(!d.count)continue;
      alive.add(d.id);
      if(!this.inView(d.x,d.y,100)){this.dropViews.get(d.id)?.image.setVisible(false);continue;}
      let cache=this.dropViews.get(d.id);
      if(!cache){
        const key="station.drop."+d.id,texture=this.scene.textures.createCanvas(key,112,128);
        if(!texture)continue;
        const image=this.scene.add.image(d.x,d.y,key).setOrigin(.5,38/64).setDisplaySize(56,64).setDepth(1631);
        cache={image,texture,key,pile:0};this.dropViews.set(d.id,cache);
      }
      const pile=Math.min(13,d.count);
      if(pile!==cache.pile){this.paintPile(cache.texture,d.resource,pile,d.id);cache.pile=pile;}
      cache.image.setVisible(true).setPosition(d.x,d.y);
      if(d.count>=8&&Math.hypot(d.x-m.x,d.y-m.y)<126){
        const caption=String(d.count),width=Math.max(18,Math.ceil(this.labelWidth(caption,10))+7);
        this.labels.fillStyle(0x243f45,.9).fillRoundedRect(d.x+16-width*.5,d.y-14,width,13,4);
        this.figure("drop."+d.id,d.x+16,d.y-7,caption,"#f6f5d6",10);
      }
    }
    for(const [id,cache] of this.dropViews)if(!alive.has(id)){
      cache.image.destroy();
      this.scene.textures.remove(cache.key);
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
        sz * (k === "coin" ? 1.3 : k === "coal" ? 1.35 : .88),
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
      g.fillStyle(k === "crew" ? 0x548a8e : 0x547f92).fillRoundedRect(
        x - 6.3 * sz,
        y - 1 * sz,
        12.6 * sz,
        8 * sz,
        3 * sz,
      );
      g.fillStyle(0xe1aa73).fillCircle(x, y - 5.0 * sz, 3.8 * sz);
      if(k==="crew"){
        g.fillStyle(0xffc458).fillEllipse(x,y-8*sz,9.6*sz,6.4*sz);
        g.fillStyle(0xffda75).fillRoundedRect(x-6*sz,y-7.8*sz,12*sz,2.6*sz,1*sz);
        g.lineStyle(1.15*sz,0x375967).lineBetween(x-2.3*sz,y+1*sz,x-2.3*sz,y+6*sz)
          .lineBetween(x+2.3*sz,y+1*sz,x+2.3*sz,y+6*sz);
      }
    } else if(k==="meal"){
      // A warm canteen bowl, distinct from the stoker's flame.
      g.fillStyle(0x496b70).fillEllipse(x,y+5*sz,13*sz,4*sz)
        .fillStyle(0x6b9da0).fillEllipse(x,y+1*sz,13*sz,8*sz)
        .fillStyle(0xefd6a1).fillEllipse(x,y-1*sz,12*sz,4.5*sz)
        .lineStyle(1.3*sz,0x9b744b).lineBetween(x-2*sz,y-6*sz,x-2*sz,y-3*sz).lineBetween(x+2*sz,y-7*sz,x+2*sz,y-4*sz);
    } else if(k==="fire"){
      g.fillStyle(0xe46a30).fillTriangle(x-6*sz,y+3*sz,x+1*sz,y-8*sz,x+6*sz,y+3*sz).fillEllipse(x,y+3*sz,12*sz,9*sz)
        .fillStyle(0xffd76e).fillTriangle(x-3*sz,y+5*sz,x+1*sz,y-2*sz,x+3*sz,y+5*sz).fillEllipse(x,y+4*sz,6*sz,5*sz);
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

  private recipeMarker(m: Shift, v: Extract, view: SiteView,repairPadSites:ReadonlySet<Place>) {
    const site = view.site;
    if (!v.recipeAt) return;
    // Phase one is about one actual next task, not an inventory of later
    // building requirements. A player at the stove can still read its recipe.
    if(m.phase===1){if(site.id!=="stove")return;const g=tutorialGoal(m),near=Math.hypot(m.x-site.x,m.y-site.y)<68;
      if(g?.site!=="stove"&&!near)return;
    }
    const damaged=structureId(site.id)&&m.battle?.structureRepairable(site.id);
    if(damaged&&Math.hypot(m.x-site.x,m.y-site.y)>65)return;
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
    // Requirement plates live in world space. Ordinary camera travel and
    // zoom may clip them, never slide them independently off their building.
    const repair = site.id === "stove" && !m.fixed;
    const locked = !m.visible().some(q=>q.id===site.id);
    if ((locked || !!fortById(site.id)) && Math.hypot(m.x - site.x, m.y - site.y) > 178) return;
    const list = entries.filter(
      (e) => e.icon !== "repair" || entries.length === 1,
    );
    const anchorX=site.x;
    // Fixed-height plate also remains steady while the building itself grows
    // from a foundation into its completed/repairable structure.
    const anchorY=site.id==="archerTower"?site.y-136:fortById(site.id)?site.y-64:site.id==="stove"?site.y-140:site.y-((ART[site.id as ArtKey]?.[1]??125)*1.05*.91+25);
    const widths = list.map((e) =>
      Math.max(38, 29 + Math.ceil(this.labelWidth(e.current + "/" + e.needed,11))),
    );
    const width =
      widths.reduce((a, b) => a + b, 0) + 10 + (repair || locked ? 18 : 0);
    const h = 25,
      g = this.labels;
    if(!this.inView(anchorX,anchorY,Math.max(width*.5,28)))return;
    const tipX=anchorX;
    const left = anchorX - width * 0.5;
    if((damaged||fortById(site.id)&&m.battle?.localRepairable(fortById(site.id)!.id))&&repairPadSites.has(site.id))this.repairRecipeRects.push({site:site.id,x:left,y:anchorY-h/2,width,height:h+9});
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
        x + 24 + (w - 29) * 0.5,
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
    opacity=1,
  ) {
    const cs = Math.cos(a) * sz,
      sn = Math.sin(a) * sz;
    const pt = (u: number, v: number) =>
      new Phaser.Math.Vector2(x + cs * u - sn * v, y + sn * u + cs * v);
    const face = (c: number, ps: number[][]) =>
      g.fillStyle(c, opacity).fillPoints(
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
      // Smooth, curved double-ended steel head with tapered tips, like a real pickaxe.
      face(0x28485b, [[8,-16],[12,-14],[16,-11],[19,-7],[20.2,-3],[20.7,0],[20.2,3],[19,7],[16,11],[12,14],[8,16],[11,11],[13.5,7],[15,3.5],[15.5,0],[15,-3.5],[13.5,-7],[11,-11]]);
      face(gold ? 0xffcf6d : 0x99c8cf, [[9.8,-14],[13,-12.2],[16.5,-9.5],[18.2,-6],[19,-3],[19.5,0],[19,3],[18.2,6],[16.5,9.5],[13,12.2],[9.8,14],[12.3,10.6],[14.8,6.5],[16.3,2.5],[16.7,0],[16.3,-2.5],[14.8,-6.5],[12.3,-10.6]]);
      face(0xe7eee1, [[10,-14],[13,-12.2],[16.5,-9.5],[18.1,-6],[19,-3],[17.5,-3.6],[16.3,-7.5],[14.6,-9.8]]);

    }
    const r = pt(14, -2);
    g.fillStyle(gold ? 0xad7329 : 0x546971, opacity).fillCircle(r.x, r.y, 1.15 * sz);
  }
  private renderTools(m: Shift, v: Extract) {
    const nodes = v.nodes ?? [],
      strikes = v.strikes ?? [],
      levels = v.toolLevels ?? { wood: 0, coal: 0 };
    const g = this.gear,
      t = m.age;
    if(this.orbitTime>t||this.orbitTime<0)this.orbitOpacity={wood:0,coal:0,sword:0};
    const elapsed=this.orbitTime<0||this.orbitTime>t?0:Math.min(.08,t-this.orbitTime);
    this.orbitTime=t;
    const active=orbitTargets(m.x,m.y,levels,m.sword,nodes,m.battle?.monsters??[],this.orbitOpacity);
    for(const k of ["wood","coal","sword"] as const){
      const target=active[k]?1:0,step=elapsed/.18;
      this.orbitOpacity[k]=target?Math.min(1,this.orbitOpacity[k]+step):Math.max(0,this.orbitOpacity[k]-step);
    }
    for (const kind of ["wood", "coal"] as const) {
      const alpha=this.orbitOpacity[kind],n = Math.min(2, levels[kind] ?? 0);

      if (n&&alpha>.001) {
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
              alpha * 0.55 * (1 - j / 6),
            ).lineBetween(
              m.x + Math.cos(b) * r,
              m.y - 9 + Math.sin(b) * r * 0.54,
              m.x + Math.cos(c) * r,
              m.y - 9 + Math.sin(c) * r * 0.54,
            );
          }
          this.tool(g, x, y, a + Math.sign(speed) * 0.74, kind, 0.77, true,alpha);
        }
      }
    }
    // The sword appears only when a living enemy is in the melee lead-in range.
    for(let i=0;i<this.swords.length;i++){
      const im=this.swords[i],alpha=this.orbitOpacity.sword;im.setVisible(i<m.sword&&alpha>.001).setAlpha(alpha);
      if(i>=m.sword||alpha<=.001)continue;
      const a=t*10+i*Math.PI*2/m.sword, radius=43+m.sword*5;
      const x=m.x+Math.cos(a)*radius,y=m.y-12+Math.sin(a)*radius*.65;
      im.setPosition(x,y).setRotation(a+Math.PI*.25);
      for(let j=0;j<8;j++){
        const b=a-j*.12,c=b-.12;
        g.lineStyle(2.5,0xbfeaf4,alpha*.65*(1-j/8)).lineBetween(m.x+Math.cos(b)*radius,m.y-12+Math.sin(b)*radius*.65,m.x+Math.cos(c)*radius,m.y-12+Math.sin(c)*radius*.65);
      }
    }
    const lastHit=[...(m.battle?.hits??[])].reverse().find(h=>h.source==="player"&&m.battle!.aliveTime-h.time<.3);
    if(lastHit && !m.sword){
      const a=Math.atan2(lastHit.y-m.y,lastHit.x-m.x),f=(m.battle!.aliveTime-lastHit.time)/.3;
      g.lineStyle(3,0xffe3a4,1-f).beginPath();
      for(let j=0;j<11;j++){const angle=a-.7+j*.14;const px=m.x+Math.cos(angle)*37,py=m.y-14+Math.sin(angle)*26;if(j===0)g.moveTo(px,py);else g.lineTo(px,py);}
      g.strokePath();
    }
    const hit = [...strikes]
      .reverse()
      .find(
        (e) =>
          t - e.age < 0.58 &&
          t >= e.age &&
          !levels[e.resource==="wood"?"wood":"coal"] &&
          Math.hypot((e.actorX ?? m.x) - m.x, (e.actorY ?? m.y) - m.y) < 22,
      );
    const next = nodes
      .filter((q) => q.hp > 0 && !levels[q.resource==="wood"?"wood":"coal"])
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
    opacity=1,
  ) {
    const g = this.floor,
      vertices = diamondFootprint({x,y,w,h}).map(p=>[p.x,p.y]);
    g.fillStyle(color, (lit ? 0.27 : 0.11)*opacity).fillPoints(
      vertices.map(([x, y]) => new Phaser.Math.Vector2(x, y)),
      true,
    );
    g.lineStyle(lit ? 2.4 : 1.4, color, (lit ? 0.96 : 0.6)*opacity);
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
    // All material particles/requirements are the same faceted shapes as HUD SVGs.
    const factor=(resource==="coal"?.37:.44)*s;
    const stroke=resource==="wood"?0x91623e:resource==="scrap"?0x516471:0x182b37;
    for(const f of RESOURCE_FACES[resource]){
      const ps=f.points.map(([u,v])=>new Phaser.Math.Vector2(x+(u-24)*factor,y+(v-25)*factor));
      g.fillStyle(f.fill,1).fillPoints(ps,true).lineStyle(.78*s,stroke,1).strokePoints(ps,true);
    }
  }
  private renderTransfers(m:Shift){
    for(const e of m.transfers)for(let i=0;i<Math.min(5,e.particles??1);i++){
      const t=(m.age-e.age-i*.022)/.30;
      if(t<0||t>1)continue;
      const f=1-(1-t)*(1-t),arc=Math.sin(Math.PI*t);
      const x=Phaser.Math.Linear(e.fromX,e.toX,f)+arc*(i-2)*4,
        y=Phaser.Math.Linear(e.fromY,e.toY,f)-arc*(14+i*3);
      if(!this.inView(x,y,30))continue;
      this.chips.fillStyle(0x456979,.15).fillEllipse(x,y+4,10,3.5);
      this.item(this.chips,x,y,e.resource,.85+.18*arc);
    }
  }
  private purchasePads(m: Shift,cue:PhaseCueFrame) {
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
            placement?: string;
          }[];
        }
      ).pads ?? [];
    const seen = new Set<string>(),activePad=m.purchasePadAt(),lesson=m.phase===1?tutorialGoal(m):undefined;
    for (const p of pads) {
      const identity=p.site+":"+p.key+(p.placement?":"+p.placement:"");
      if(!this.inView(p.x,p.y,100))continue;
      // Always reveal a tile before the player can interact with it. In the
      // first phase other, distant upgrades do not distract from gathering
      // and repair; the tutorial target, pending payment and occupied pad
      // remain clearly visible.
      if(!isPurchasePadVisible(m,p,lesson))continue;
      seen.add(identity);
      const r = p.radius || 13,
        x = p.x,
        y = p.y;
      const selected =
        m.zoneSelection?.key === p.key && m.zoneSelection?.site === p.site;
      const close = Math.hypot(m.x - x, m.y - y) < 94,
        inside = activePad?.site===p.site&&activePad?.key===p.key&&activePad.x===p.x&&activePad.y===p.y;
      // New worker tiles fade in as the yard opens; the physical square
      // is already active and is always identifiable even on the first frame.
      const reveal=cue.kind==="development"&&["workshop","store","canteen","stove"].includes(p.site)? .5+.5*cue.reveal:1;
      if(isUpgrade(p.key)){
        // Large ground square under the marker; never lost behind the icon.
        const pts=padFootprint(p).map(q=>new Phaser.Math.Vector2(q.x,q.y));
        const active=inside||selected;
        this.floor.fillStyle(0x335c62,.25*reveal).fillPoints(pts.map(q=>new Phaser.Math.Vector2(q.x,q.y+2)),true);
        this.floor.fillStyle(active?0xffd78b:0xa0cdb9,(active?.85:.65)*reveal).fillPoints(pts,true)
          .lineStyle(3,active?0xbb8936:0x347a65,reveal).strokePoints(pts,true);
        const f=inside&&!m.orderAt(p.site,p.key)?m.purchaseHoldProgress:0;
        if(f>0){
          this.signs.fillStyle(0x244b51,.85).fillRoundedRect(x-r*.78,y+6,r*1.56,6,3)
            .fillStyle(0xffd268).fillRoundedRect(x-r*.78+1,y+7,(r*1.56-2)*f,4,2);
        }
      }else {
        this.pad(x,y,r*1.3,r*.65,inside||selected?0xffcf71:0x66bc93,inside||selected,reveal);
        const f=inside&&needsLongHold(p.key)&&!m.orderAt(p.site,p.key)?m.purchaseHoldProgress:0;
        if(f>0)this.signs.fillStyle(0x244b51,.95).fillRoundedRect(x-r*.82,y+9,r*1.64,7,3)
          .fillStyle(0xffd268).fillRoundedRect(x-r*.82+1,y+10,(r*1.64-2)*f,5,2);
      }
      const g = this.signs;
      if (isUpgrade(p.key) && !isArchery(p.key)) {
        const asset=UPGRADE_PADS[p.key].icon;
        this.badge(g,x,y-26,0xe9f6dc,17);
        let im=this.padIcons.get(identity);
        if(!im){im=this.image(asset,x,y,.55).setOrigin(.5).setDepth(1642);this.padIcons.set(identity,im);}
        im.setVisible(true).setPosition(x-5,y-28).setDisplaySize(26,26).setAlpha(reveal);
        // Two upward chevrons always mean an improvement, not a building or service.
        g.fillStyle(0x28775a).fillRoundedRect(x+8,y-37,15,20,4);
        for(let j=0;j<2;j++)g.lineStyle(2,0xf5f6df).beginPath()
          .moveTo(x+11,y-30+j*7).lineTo(x+15,y-34+j*7).lineTo(x+19,y-30+j*7).strokePath();
      } else if(!isArchery(p.key))
        g.fillStyle(0x1c745d, 0.92*reveal)
          .fillCircle(x, y, 8)
          .lineStyle(2.1, 0xfaf1bd, 0.98*reveal)
          .lineBetween(x - 4, y, x + 4, y)
          .lineBetween(x, y - 4, x, y + 4);
      const order = m.construction.find(
        (o) => o.key === p.key && o.site === p.site,
      );
      if (order)
        this.dockMeter(
          x,
          y + 5,
          clamp(order.progress / Math.max(1, order.total)),
        );
      let tag=this.padLabels.get(identity);
      if(!tag){
        tag=this.scene.add.text(0,0,"",{fontFamily:"Nunito, system-ui, sans-serif",fontSize:"11px",fontStyle:"bold",color:"#fff7d1",backgroundColor:"#285849",padding:{x:4,y:2}}).setOrigin(.5).setDepth(1643).setResolution(2);
        this.padLabels.set(identity,tag);
      }
      const cost=m.costFor(p.key),keys=cost?PAYMENT_KEYS.filter(k=>costAmount(cost,k)>0):[];
      const priceKey=keys.length===1?keys[0]:undefined;
      const isTool=isUpgrade(p.key),show=!!priceKey&&(close||!!order);
      tag.setVisible(show);
      let priceIcon=this.padPriceIcons.get(identity);
      const priceAsset:ArtKey|undefined=priceKey?priceKey==="coins"?"resource-coin":`resource-${priceKey}`:undefined;
      if(priceAsset){
        if(!priceIcon){priceIcon=this.image(priceAsset,0,0,.36).setOrigin(.5).setDepth(1644);this.padPriceIcons.set(identity,priceIcon);}
        else if(priceIcon.texture.key!==tex(priceAsset))priceIcon.setTexture(tex(priceAsset));
      }
      priceIcon?.setVisible(show);
      // Backpack tiers now require two actual materials. Their small strip
      // stays attached to this tile, not the nearby admission meter.
      if(p.key==="pack"&&cost&&keys.length>1&&(close||!!order)){
        const captions=keys.map(k=>{const need=costAmount(cost,k),paid=order?need-costAmount(order.remaining,k):0;return{k,text:order?paid+"/"+need:String(need)};});
        const widths=captions.map(c=>34+Math.ceil(this.labelWidth(c.text,11))),w=widths.reduce((a,b)=>a+b,0),cy=y+23;
        g.fillStyle(0x285849,.94).fillRoundedRect(x-w/2,cy-10,w,20,5);
        this.guidePriceRects.push({x:x-w/2,y:cy-10,width:w,height:20});
        let px=x-w/2;
        captions.forEach((c,i)=>{this.emblem(g,px+10,cy,c.k==="coins"?"coin":c.k,.83);this.figure("pack-price."+identity+"."+i,px+widths[i]/2+6,cy,c.text,"#fff7d1",11);px+=widths[i];});
      }
      if(show&&priceKey&&cost){
        const st=sites.find(s=>s.id===p.site)!,dir=p.x<st.x?-1:1;
        tag.setPosition(x+(isTool?0:dir*11),y+(isTool?23:18));
        // Show one canonical material/coin icon, never collapse mixed recipes
        // into a fictional price. A partially paid order shows real paid/total.
        const needed=costAmount(cost,priceKey),paid=order?Math.max(0,Math.min(needed,needed-costAmount(order.remaining,priceKey))):0;
        const count=order?paid+"/"+needed:String(needed);
        tag.setPadding(16,2,5,2);
        if(tag.text!==count)tag.setText(count);
        priceIcon?.setPosition(tag.x-tag.width/2+9,tag.y).setDisplaySize(16,16);
        this.guidePriceRects.push({x:tag.x-tag.width/2,y:tag.y-tag.height/2,width:tag.width,height:tag.height});
      }
    }
    // A roster marker, not an extra purchase pad: the final 3/3 remains
    // readable when the model no longer offers a fourth archer.
    const bx=ARCHER_TOWER.x+UPGRADE_PADS.archer.dx,by=ARCHER_TOWER.y+UPGRADE_PADS.archer.dy;
    if(m.phase===3&&m.battle&&this.inView(bx,by,100)){
      const id="archery.roster", n=m.battle.archers.length;
      seen.add(id);
      this.badge(this.signs,bx,by-26,0xe9f6dc,17);
      let im=this.padIcons.get(id);
      if(!im){im=this.image("bow",bx,by-28,.55).setOrigin(.5).setDepth(1642).setDisplaySize(26,26);this.padIcons.set(id,im);}
      im.setVisible(true);
      this.labels.fillStyle(0x284f47,.97).fillRoundedRect(bx-15,by-12,30,16,5);
      this.figure("archer.count",bx,by-4,n+"/"+ARCHER_CAP,"#fff7d1",12);
      this.guidePriceRects.push({x:bx-15,y:by-12,width:30,height:16});
    }
    for (const [k, v] of this.padLabels) if (!seen.has(k)) v.setVisible(false);
    for(const [k,v] of this.padIcons)if(!seen.has(k))v.setVisible(false);
    for(const [k,v] of this.padPriceIcons)if(!seen.has(k))v.setVisible(false);
  }
  private renderTutorial(m:Shift,goal:AutomaticGuide){
    if(m.lost||m.done||goal.strength<=0)return;
    const alpha=clamp(goal.strength),p=goal.point,t=m.age;
    const quiet=this.reducedMotion||goal.quiet===true,scale=goal.arrowScale??1;
    const wave=quiet?0:.5+.5*Math.sin(t*3.2);
    const isResource=goal.nodeId!==undefined||goal.dropId!==undefined;
    const atHall=goal.stage==="hall"||goal.stage.startsWith("earn-");
    const pad=goalPurchasePad(m.pads,goal),service=goalServiceSite(goal);
    const foundation=service?serviceFoundation(service):undefined;
    const visualCenter=foundation??p;
    const radius=atHall?36:pad?pad.radius*1.3+5:goal.stage==="repair"||goal.stage==="fuel"?40:isResource?30:32;
    if(this.inView(visualCenter.x,visualCenter.y,Math.max(90,(foundation?.w??0)+12))){
      const g=this.floor;
      if(pad||foundation){
        // The control destination can be below the building, but the
        // highlight always follows the actual baked stone face or buy pad.
        const gap=foundation?3:5;
        const points=(extra:number)=>(foundation?diamondFootprint(foundation,extra):padFootprint(pad!,extra)).map(q=>new Phaser.Math.Vector2(q.x,q.y));
        g.lineStyle(5,0x785134,.82*alpha).strokePoints(points(gap),true)
          .lineStyle(2.7,0xffd775,.99*alpha).strokePoints(points(gap),true);
        if(!quiet)g.lineStyle(2,0xf9aa41,(.12+.24*(1-wave))*alpha).strokePoints(points(gap+4+wave*5),true);
      }else{
        const y=p.y+3,w=radius*2,h=radius*.64;
        g.fillStyle(0xfebc4c,.12*alpha).fillEllipse(p.x,y,w+10,h+6)
          .lineStyle(5,0x785134,.68*alpha).strokeEllipse(p.x,y,w,h)
          .lineStyle(2.7,0xffd775,.97*alpha).strokeEllipse(p.x,y,w,h);
        if(!quiet)g.lineStyle(2,0xf9aa41,(.12+.24*(1-wave))*alpha).strokeEllipse(p.x,y,w+8+wave*13,h+4+wave*5);
      }
    }
    const cam=this.scene.cameras.main,z=Math.max(.1,cam.zoom),view=cam.worldView;
    const mark=foundation?{...foundation,w:foundation.w+3,h:foundation.h+3}:pad?padDiamond(pad,5):
      {x:p.x,y:p.y+3,w:radius,h:radius*.32};
    const arrow=approachArrow(m,goal,mark,!!(foundation||pad),z,scale);
    if(!arrow)return;
    const {center,bearing,fade}=arrow,margin=22*scale/z;
    if(view.width&&(center.x<view.left+margin||center.x>view.right-margin||center.y<view.top+margin||center.y>view.bottom-margin))return;
    if(!clearGuidePrices(center,z/scale,this.guidePriceRects))return;
    const points=guideArrowShape(center,bearing,z/scale).map(q=>new Phaser.Math.Vector2(q.x,q.y));
    const paint=this.tutorialAccent;
    paint.fillStyle(0xffd36c,(.87+.12*wave)*alpha*fade).fillPoints(points,true)
      .lineStyle(3*scale/z,0x765231,.96*alpha*fade).strokePoints(points,true);
  }
  private direct(im:Phaser.GameObjects.Image,name:"keeper"|"guest"|"helper"|"mechanic"|"archer"|"beast"|"freight",x:number,y:number){
    const old=this.directionPos.get(im);this.directionPos.set(im,{x,y});
    if(!old)return 0;
    const dx=x-old.x,dy=y-old.y,d=Math.hypot(dx,dy);
    if(d<.035)return 0;
    const key:ArtKey=Math.abs(dx)>Math.abs(dy)*.93 ? `${name}-east` : dy<0 ? `${name}-north` : name;
    if(im.texture.key!==tex(key)){const w=im.displayWidth,h=im.displayHeight;im.setTexture(tex(key)).setDisplaySize(w,h);}
    im.setFlipX(Math.abs(dx)>Math.abs(dy)*.93 && dx<0);
    return d;
  }
  private renderPlayer(m: Shift, moving: boolean) {
    if(moving){this.direct(this.keeper,"keeper",m.x,m.y);this.facingLeft=this.keeper.flipX;}
    else this.directionPos.set(this.keeper,{x:m.x,y:m.y});
    this.previousPosition = { x: m.x, y: m.y };
    // Player and carried stack stay in front even inside a tall canopy or roof.
    this.actor.setPosition(m.x, m.y).setDepth(1800);
    const step = moving ? Math.sin(m.age * 13) : Math.sin(m.age * 2) * 0.13;
    this.keeper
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
      for (let n = 0; n < Math.min(m.bag[k],5); n++, i++) {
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
    const departing=dep>=0;
    // Never disguise the live incoming queue as passengers already boarded.
    // The initial evacuation group is a separate visual procession of people
    // who have already been admitted; ongoing admissions remain visible.
    for (let i = 0; i < this.guests.length; i++) {
      const guest=this.guests[i],person=m.passengers[i];
      if(!person||departing){guest.setVisible(false);continue;}
      const x=person.x,y=person.y,walking=person.state!=="wait"&&(person.arrivalDelay??0)<=0;
      if(this.guestIds[i]!==person.id){this.guestIds[i]=person.id;this.directionPos.delete(guest);}
      this.direct(guest,"guest",x,y);
      guest.setVisible(this.inView(x,y,80))
        .setPosition(x,y-Math.abs(Math.sin(m.age*(walking?14:2.8)+i))*(walking?2:.4))
        .setDepth(person.state==="leave"&&x>=hall.x-105&&x<=hall.x+123&&y>=hall.y-13?Math.max(y+1,hall.y+3):y+1)
        .setAngle(Math.sin(m.age*2+i)*.9);
    }
    const elapsed=battle?.boarding&&battle.boardingAt!==undefined&&battle.boardingAt>=0
      ?(battle.aliveTime??0)-battle.boardingAt:-1;
    for(let i=0;i<this.boarders.length;i++){
      const guest=this.boarders[i],progress=(elapsed-i*.22)/5.4;
      if(departing||elapsed<0||i>=m.served||progress<0||progress>=1){guest.setVisible(false);continue;}
      const lane=(i%3-1)*7;
      const path=[{x:hall.x+84+lane,y:hall.y+45},
        ...PASSENGER_EXIT.map(p=>({x:p.x+lane,y:p.y})),
        {x:depot.x-(i%2?199:381)+lane,y:depot.y-25}];
      const lengths=path.slice(1).map((p,n)=>Math.hypot(p.x-path[n].x,p.y-path[n].y));
      let distance=lengths.reduce((a,b)=>a+b,0)*progress,n=0;
      while(n<lengths.length-1&&distance>lengths[n])distance-=lengths[n++];
      const frac=distance/Math.max(.01,lengths[n]),x=Phaser.Math.Linear(path[n].x,path[n+1].x,frac),y=Phaser.Math.Linear(path[n].y,path[n+1].y,frac);
      this.direct(guest,"guest",x,y);
      guest.setVisible(this.inView(x,y,80)).setPosition(x,y-Math.abs(Math.sin(m.age*14+i))*2).setDepth(Math.max(y+2,y>=hall.y-13&&y<=hall.y+55?hall.y+4:y+2)).setAngle(Math.sin(m.age*10+i)*1.4);
    }
    if (!departing && m.admission.ready) {
      for (let q = 0; q < 2; q++) {
        const yy = hall.y + 9 + q * 6;
        this.signs.lineStyle(1.5, 0x55bf81, 0.8).beginPath()
          .moveTo(hall.x - 4, yy + 1.8).lineTo(hall.x, yy - 1)
          .lineTo(hall.x + 4, yy + 1.8).strokePath();
      }
    }
  }

  private renderHelpers(m: Shift) {
    for (let i = 0; i < this.helpers.length; i++) {
      const worker = m.crew[i],
        image = this.helpers[i];
      const tool=this.workerTools[i];tool.setVisible(false);
      const cart=this.cookCarts[i],meals=this.cartMeals[i];cart.setVisible(false);meals.clear().setVisible(false);
      image.setVisible(!!worker);
      if (!worker) continue;
      const mechanic=worker.job==="mechanic",kind=mechanic?"mechanic":"helper";
      if(!image.texture.key.startsWith(tex(kind))){
        const w=image.displayWidth,h=image.displayHeight;image.setTexture(tex(kind)).setDisplaySize(w,h);image.setFlipX(false);
      }
      const moved = this.direct(image,kind,worker.x,worker.y)>.035;
      if(worker.job==="cook"&&m.cookCart)this.renderCookCart(worker,image,cart,meals,m.age,moved);
      if(!this.inView(worker.x,worker.y,90)){image.setVisible(false);continue;}
      const step = moved ? Math.sin(m.age * 10 + i * 0.9) : 0;
      image
        .setPosition(worker.x, worker.y - Math.abs(step) * 2.2)
        .setDepth(worker.y + 2)
        .setAngle(step * 2.7);
      this.floor
        .lineStyle(2, jobColor[worker.job], 0.9)
        .strokeEllipse(worker.x, worker.y, 27, 11);
      const color = jobColor[worker.job];
      if(mechanic){
        const task=worker.mechanicTask,work=!!task?.working;
        if(work){
          const swing=Math.sin(m.age*12);
          tool.setVisible(true).setPosition(worker.x+15,worker.y-24+2*swing).setRotation(swing*.65);
          const progress=m.orderAt(task!.site,task!.key);
          if(progress){
            const f=clamp(progress.progress/Math.max(1,progress.total));
            this.dockMeter(worker.x,worker.y+2,f);
          }
          // Small warm sparks from turning the wrench. No decorative floating text.
          for(let i=0;i<5;i++){
            const a=i*1.7+m.age*6,r=3+((m.age*24+i*3)%12);
            this.chips.fillStyle(i%2?0xffd58a:0xe6f0ea,.65).fillCircle(worker.x+16+Math.cos(a)*r,worker.y-26+Math.sin(a)*r,1.5);
          }
        }else{
          this.badge(this.signs,worker.x,worker.y-61,0xeaf3e8,9);
          tool.setVisible(true).setPosition(worker.x,worker.y-61).setDisplaySize(17,17).setRotation(0);
        }
        if(work)tool.setDisplaySize(25,25);
      }else this.detail.fillStyle(color,1).fillRoundedRect(worker.x-4,worker.y-50,8,6,2);
      if(worker.job==="porter"&&!worker.returning){
        const strike=m.strikes.find(s=>m.age-s.age<.4&&Math.hypot(s.actorX-worker.x,s.actorY-worker.y)<4&&s.resource===worker.cargo);
        if(strike)this.tool(this.detail,worker.x+(image.flipX?-12:12),worker.y-23,-.8+Math.sin((m.age-strike.age)*20)*.65,worker.cargo,.65,false);
      }
      if ((worker.returning||mechanic||worker.job==="porter") && worker.job !== "cook" && worker.load > 0) {
        const k =
          worker.job === "porter"
            ? worker.cargo
            : worker.job === "stoker"
              ? "coal"
              : worker.cargo;
        const expanded=worker.job==="stoker"&&m.stokerBoost;
        for (let j = 0; j < Math.min(expanded?10:4,worker.load); j++)
          this.item(
            this.detail,
            worker.x + (image.flipX ? 7 : -7)+(expanded?(j<5?-4:4):0),
            worker.y - 18 - (expanded?j%5:j) * 3,
            k,
            expanded?.49:.54,
          );
      }
    }
  }

  private renderCookCart(w:Worker,person:Phaser.GameObjects.Image,cart:Phaser.GameObjects.Image,meals:Phaser.GameObjects.Graphics,t:number,moving:boolean){
    const ready=!!w.cartReady,s=.84;
    const direction=ready?(person.texture.key.endsWith("-east")?"east":person.texture.key.endsWith("-north")?"north":"south"):"south";
    const left=direction==="east"&&person.flipX;
    const target=direction==="east"?{x:left?-30:30,y:4}:direction==="north"?{x:0,y:-26}:{x:0,y:26};
    let offset=this.cartOffsets.get(cart);
    if(!offset||!ready)offset={...target};
    else offset={x:Phaser.Math.Linear(offset.x,target.x,.24),y:Phaser.Math.Linear(offset.y,target.y,.24)};
    this.cartOffsets.set(cart,offset);
    const home=POINTS.canteen;
    const x=ready?w.x+offset.x:home.x+10,y=ready?w.y+offset.y:home.y+36;
    if(!this.inView(x,y,90))return;
    const key:ArtKey=direction==="east"?"food-cart-east":direction==="north"?"food-cart-north":"food-cart";
    if(cart.texture.key!==tex(key))cart.setTexture(tex(key)).setDisplaySize(74*s,58*s);
    const depth=!ready?y+3:direction==="north"?Math.min(w.y-.25,y+1):Math.max(w.y+3,y+3);
    const bounce=ready&&moving?Math.sin(t*12)*.65:0;
    cart.setVisible(true).setPosition(x,y+bounce).setFlipX(left).setDepth(depth);
    meals.setVisible(true).setDepth(depth+.1);
    const positions=direction==="east"?[[-13,-32],[2,-29],[16,-27]]:[[-14,-33],[0,-35],[15,-38]];
    const visible=Math.min(3,Math.max(0,w.mealLoad??0));
    for(let i=0;i<visible;i++){
      const [dx,dy]=positions[i],px=x+dx*s*(left?-1:1),py=y+dy*s+bounce;
      meals.fillStyle(0x5e6b67,.45).fillEllipse(px,py+2*s,11*s,5*s)
        .fillStyle(0xe8e0bd,1).fillEllipse(px,py,11*s,6*s)
        .fillStyle(0xc9924e,1).fillEllipse(px,py-1*s,8*s,4*s)
        .fillStyle(0xeed6a0,1).fillEllipse(px,py-2*s,6*s,3*s)
        .fillStyle(0x607d62,1).fillCircle(px+1.5*s,py-2*s,1.1*s);
    }
  }

  /** The cut follows the rising top of the structure. Planks and a little
   * sawdust give the build a physical edge; the final art never changes size. */
  private buildCrewHouse(im:Phaser.GameObjects.Image,t:number){
    const h=im.frame.realHeight,w=im.frame.realWidth;
    const rise=.04+.96*t,cut=Math.min(h-1,Math.round(h*(1-rise)));
    im.setCrop(0,cut,w,h-cut);
    const x=im.x,y=im.y+(cut/h-im.originY)*im.displayHeight;
    const width=im.displayWidth*(.20+.24*Math.sin(Math.PI*t));
    const alpha=Math.min(1,t*9,(1-t)*7)*im.alpha,g=this.detail;
    // The travelling scaffold lifts as the walls and roof are assembled.
    g.lineStyle(3,0x76523f,alpha).lineBetween(x-width,y+1,x+width,y+1)
      .lineStyle(1.5,0xf0ce91,alpha).lineBetween(x-width,y-1,x+width,y-1);
    for(let i=0;i<7;i++){
      const drift=(t*2.4+i*.37)%1,dx=(i-3)*width/3;
      g.fillStyle(i%2?0xe7ca94:0xf4ede0,alpha*(1-drift)*.8)
        .fillRect(x+dx+Math.sin(i+drift*3)*3,y+drift*drift*14,2,2);
    }
  }

  private renderStructureDamage(id:StructureId,image:Phaser.GameObjects.Image,hp:number,maxHp:number,t:number,m:Shift){
    const ratio=clamp(hp/maxHp),p=structurePoint(id),g=this.detail;
    if(ratio>0){
      const x=image.x+image.displayWidth*.18,y=image.y-image.displayHeight*.34;
      const n=Math.max(1,Math.ceil((1-ratio)*4));
      for(let i=0;i<n;i++){
        const u=x-i*image.displayWidth*.14,v=y-(i%2)*image.displayHeight*.17;
        g.lineStyle(2.2,0x3b3e41,.8).lineBetween(u-5,v-9,u+3,v)
          .lineBetween(u+3,v,u-2,v+11).lineBetween(u+3,v,u+9,v+4);
      }
      if(ratio<.55)this.smoke(p.x+15,p.y-image.displayHeight*.5,t,.52,3);
    }else{
      this.smoke(p.x+10,p.y-36,t,.9,5);
    }
    const x=p.x,y=hp<=0?p.y-38:p.y-34;
    g.fillStyle(0x3b4b51,.95).fillRoundedRect(x-28,y-5,56,10,3)
      .fillStyle(ratio>.38?0xe8ad58:0xe76d51).fillRoundedRect(x-26,y-3,52*ratio,6,2);
    this.figure("structure.hp."+id,x,y-11,Math.ceil(hp)+"/"+maxHp,"#9e3932",10);
    // Small fragments accumulate with lasting damage.
    const count=1+Math.floor((1-ratio)*5);
    for(let i=0;i<count;i++){
      const sx=p.x-32+i*13,sy=p.y+18+(i%2)*6;
      g.fillStyle(i%2?0xa88b73:0x7f8b90,.95).fillTriangle(sx-6,sy,sx+2,sy-7,sx+7,sy+2);
    }
  }
  private renderBattle(battle: Battle | undefined, t: number) {
    const enemyIds = new Set<number>();
    for(const site of FORT_SITES){
      const view=this.fortViews.get(site.id)!,g=view.fence;g.clear();
      for(const im of view.tiles)im.setVisible(false);
      if(!battle||!this.inView(site.x,site.y,site.span*.5+155))continue;
      const f=battle.getFort(site.id),ratio=f.maxHp?clamp(f.hp/f.maxHp):0;
      const start=site.axis==="x"?site.x-site.span*.5:site.y-site.span*.5;
      const at=(i:number)=>site.axis==="x"?{x:start+i,y:site.y}:{x:site.x,y:start+i};
      // A tiled fence is aligned with its actual map segment, including corner joins.
      const segments=Math.ceil(site.span/20),step=site.span/segments;
      const built=f.wall||f.gate;
      for(let i=0;i<segments;i++){
        const p=at(i*step+step/2);
        const b=at(i*step),e=at((i+1)*step);
        if(!built){
          if(i%2===0)g.lineStyle(1.7,0x70909b,.52).lineBetween(b.x,b.y,e.x,e.y);
          continue;
        }
        if(ratio<=0 || ((i*13)%segments)/segments>ratio+.04)
          g.fillStyle(0x927554).fillRoundedRect(p.x-4,p.y-4,9,5,1);
      }
      if(built)for(let i=0;i<view.tiles.length;i++)view.tiles[i]
        .setVisible(ratio>0 && (i===Math.floor(view.tiles.length/2) || ratio>.2+(i/view.tiles.length)*.6))
        .setAlpha(.62+.38*ratio);
      if(f.maxHp && ratio<.999){
        g.fillStyle(0x354f58).fillRoundedRect(site.x-21,site.y-42,42,6,2)
          .fillStyle(ratio>.3?0xd5aa58:0xc85c49).fillRoundedRect(site.x-20,site.y-41,40*ratio,4,2);
      }
    }
    this.freightView.setVisible(false);this.freightCargo.clear().setVisible(false);
    for(const im of this.archerViews)im.setVisible(false);
    if (battle) {
      for(let i=0;i<this.archerViews.length;i++){
        const im=this.archerViews[i],a=battle.archers[i];
        im.setVisible(!!a&&this.inView(a.x,a.y,80));if(!a||!im.visible)continue;
        const moving=this.direct(im,"archer",a.x,a.y)>.035;
        if(a.aimX!==undefined&&a.aimY!==undefined){
          const dx=a.aimX-a.x,dy=a.aimY-a.y;
          const key:ArtKey=Math.abs(dx)>Math.abs(dy)*.93?"archer-east":dy<0?"archer-north":"archer";
          if(im.texture.key!==tex(key)){const w=im.displayWidth,h=im.displayHeight;im.setTexture(tex(key)).setDisplaySize(w,h);}
          im.setFlipX(dx<0&&key==="archer-east");
        }
        im.setPosition(a.x,a.y-(moving?Math.abs(Math.sin(t*11+i))*2:0)).setDepth(a.y+4).setAngle(moving?Math.sin(t*10+i)*2:0);
      }
      for(const a of battle.arrows){
        const q=clamp((battle.aliveTime-a.time)/.23),x=a.x+(a.toX-a.x)*q,y=a.y+(a.toY-a.y)*q-16*Math.sin(q*Math.PI);
        const dx=a.toX-a.x,dy=a.toY-a.y,d=Math.max(1,Math.hypot(dx,dy));
        if(q<1&&this.inView(x,y,60)){
          this.chips.lineStyle(2.3,0x795335,1).lineBetween(x-dx/d*12,y-dy/d*12,x,y)
            .lineStyle(2.8,0xffdc91,1).lineBetween(x-dx/d*4,y-dy/d*4,x,y);
        }
      }
      // An actual breach is shown at the station entrance, not at the player.
      // Use a warm red pulse only while the station is genuinely being damaged.
      if(this.inView(PLATFORM_ATTACK_POINT.x,PLATFORM_ATTACK_POINT.y,150)&&battle.integrity<battle.maxHP-.01){
        const p=PLATFORM_ATTACK_POINT,ratio=clamp(battle.integrity/battle.maxHP);
        // Cracked tiles of the receiving apron are separate from the building.
        for(let i=0;i<Math.ceil((1-ratio)*6);i++){
          const x=p.x-42+i*15,y=p.y+(i%2)*8-5;
          this.floor.lineStyle(2.2,0x9e574c,.82).lineBetween(x-8,y-5,x,y+2).lineBetween(x,y+2,x+5,y-5);
        }
      }
      if(battle.departure<0&&battle.underAttack&&this.inView(PLATFORM_ATTACK_POINT.x,PLATFORM_ATTACK_POINT.y,150)){
        const pulse=.55+.35*Math.sin(t*13),p=PLATFORM_ATTACK_POINT;
        this.floor.fillStyle(0xe95c48,.11*pulse).fillEllipse(p.x,p.y,176,73);
        this.signs.lineStyle(3,0xf36c50,pulse).strokeEllipse(p.x,p.y,163,63);
      }
      const ox=POINTS.hall.x-588,oy=POINTS.hall.y-210;
      const freight=battle.freight,im=this.freightView,cargo=this.freightCargo;
      if(freight&&battle.cart&&this.inView(freight.x,freight.y,90)){
        const moving=this.direct(im,"freight",freight.x,freight.y)>.035;
        const bob=moving?Math.abs(Math.sin(t*11))*2.2:0;
        im.setVisible(true).setPosition(freight.x,freight.y-bob).setDepth(freight.y+3).setAngle(moving?Math.sin(t*11)*2:0);
        cargo.setVisible(true).setDepth(freight.y+3.5);
        this.floor.lineStyle(2,0xdcab66,.9).strokeEllipse(freight.x,freight.y,29,12);
        for(const k of ["wood","scrap"] as const){
          for(let i=0;i<freight[k];i++){
            this.item(cargo,freight.x+(k==="wood"?-12:12),freight.y-18-i*4-bob,k,.58);
          }
        }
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
      for(const hit of battle.hits){
        const f=(battle.aliveTime-hit.time)/.42;
        if(f<0||f>=1)continue;
        const color=hit.source==="player"?0xe6f9f2:0xffc96f;
        this.chips.lineStyle(2.3,color,1-f).lineBetween(hit.x-17*f,hit.y-20+9*f,hit.x+17*f,hit.y-29-8*f);
        this.chips.fillStyle(color,1-f).fillCircle(hit.x+(f-.5)*16,hit.y-36-12*f,2.2);
      }
      for (const monster of battle.monsters) {
        enemyIds.add(monster.id);
        const image =
          this.enemies.get(monster.id) ??
          this.image("beast", monster.x, monster.y, 0.85);
        this.enemies.set(monster.id, image);
        const moving=this.direct(image,"beast",monster.x,monster.y)>.035;
        image.setVisible(this.inView(monster.x,monster.y,90)&&battle.departure<.3).setAlpha(battle.departure<0?1:Math.max(0,1-battle.departure/.3));
        if(!image.visible)continue;
        const target=battle.departure<0?battle.attackTarget(monster):undefined;
        const dx=target?target.x-monster.x:0,dy=target?target.y-monster.y:0,d=Math.max(1,Math.hypot(dx,dy));
        const strike=target?Math.max(0,Math.sin(t*10+monster.id*1.7)):0;
        image
          .setPosition(
            monster.x+dx/d*strike*5,
            monster.y+dy/d*strike*5-(moving?Math.abs(Math.sin(t*8+monster.id))*2:0),
          )
          .setDepth(target?.kind==="platform"?Math.max(POINTS.hall.y+8,monster.y+3):target?.kind==="structure"?Math.max(target.y+20,monster.y+3):monster.y+3)
          .setAngle(target?dx/d*strike*9:moving?Math.sin(t*6+monster.id)*3:0);
        if(target&&strike>.45){
          const x=monster.x+dx*.55,y=monster.y+dy*.55-12;
          this.chips.lineStyle(2.5,0xffa67b,strike*.9)
            .lineBetween(x-8*dy/d,y+8*dx/d,x+8*dy/d,y-8*dx/d);
          this.chips.fillStyle(0xffd2a4,strike).fillCircle(x,y,2.6);
        }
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

  /** Bind each transient label to the newly hired individual's rendered body,
   * not the keeper, building, pad, camera or first worker of the same role. */
  renderHireMarkers(markers:readonly HireMarker[],age:number){
    if(!markers.length&&!this.hireLabels.size)return;
    const g=this.hireBadges.clear();
    for(const [event,text] of this.hireLabels)if(!markers.includes(event)){text.destroy();this.hireLabels.delete(event);}
    const cam=this.scene.cameras.main,z=cam.zoom,v=cam.worldView;
    const placed:{x:number;y:number;w:number;h:number}[]=[];
    for(const event of markers){
      const actor=event.kind==="archer"?this.archerViews[event.slot]:event.kind==="freight"?this.freightView:this.helpers[event.slot];
      let text=this.hireLabels.get(event);
      const bounds=actor?.visible?actor.getBounds():undefined;
      // Sprite culling has a generous margin; do not turn an off-screen
      // hire into a detached label pinned to the edge of the window.
      if(!bounds||bounds.right<=v.left||bounds.left>=v.right||bounds.bottom<=v.top||bounds.top>=v.bottom){
        text?.setVisible(false);continue;
      }
      if(!text){
        text=this.scene.add.text(0,0,event.text,{fontFamily:"Nunito, system-ui, sans-serif",fontSize:"15px",fontStyle:"bold",color:"#fff7cb"})
          .setOrigin(.5).setDepth(1831).setResolution(2);
        this.hireLabels.set(event,text);
      }
      const dt=Math.max(0,age-event.born),alpha=clamp((HIRE_MARKER_SECONDS-dt)/.42);
      const head=bounds.top;
      const w=(text.width+14)/z,h=(text.height+5)/z;
      const x=v.width>w+8/z?clamp(actor.x,v.left+w/2+3/z,v.right-w/2-3/z):actor.x;
      let bottom=Math.min(head,event.kind==="mechanic"?actor.y-72:head)-(6+(this.reducedMotion?0:Math.min(1,dt/.45)*4))/z;
      // Stack only genuinely conflicting notices; each keeps a tip to its own head.
      for(const r of [...placed].sort((a,b)=>b.y-a.y)){
        if(Math.abs(x-r.x)<(w+r.w)/2+2/z&&bottom>r.y-r.h/2-2/z&&bottom-h<r.y+r.h/2+2/z)bottom=r.y-r.h/2-3/z;
      }
      const y=bottom-h/2;
      placed.push({x,y,w,h});
      g.lineStyle(1.5/z,0x345f56,alpha).lineBetween(x,bottom,actor.x,head-1/z);
      g.fillStyle(0x284d44,.97*alpha).fillRoundedRect(x-w/2,y-h/2,w,h,6/z)
        .lineStyle(1.4/z,0xa8d6a4,alpha).strokeRoundedRect(x-w/2,y-h/2,w,h,6/z);
      text.setVisible(true).setAlpha(alpha).setScale(1/z).setPosition(x,y);
    }
  }

  private renderFeedback(m: Shift) {
    if (m.noticeId !== this.lastNotice) {
      this.lastNotice = m.noticeId;
      let label = "";
      // Most feedback is already physical (flight, cut, impact). Keep only money.
      const payment=/пассажир/i.test(m.notice)?m.notice.match(/\+([0-9]+)\s*жетон/i):null;
      if(payment)label="+"+payment[1];
      if (label) {
        this.rewardText = label;
        this.rewardStart = m.age;
        this.rewardOrigin = { x: m.x, y: m.y };
        this.reward.setText(label);
      }
    }
    const dt = m.age - this.rewardStart;
    this.reward.setVisible(!!this.rewardText && dt >= 0 && dt < 0.95);
    this.rewardCoin.setVisible(this.reward.visible);
    if (dt >= 0 && dt < 0.95) {
      this.reward
        .setPosition(
          clamp(this.rewardOrigin.x, 80, WORLD.width - 80)+10,
          this.rewardOrigin.y - 69 - 23 * dt,
        )
        .setAlpha(clamp((0.95 - dt) * 4));
      this.rewardCoin.setPosition(this.reward.x-this.reward.width*.5-10,this.reward.y).setDisplaySize(23,23).setAlpha(this.reward.alpha);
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

  private renderDevelopmentGlow(cue:PhaseCueFrame) {
    if(cue.kind!=="development"||cue.strength<=0)return;
    const {x,y}=POINTS.hall;
    if(!this.inView(x,y,245))return;
    const a=cue.strength;
    // Soft pools of warm light underneath the newly lit station. Not gameplay
    // heat: this presentation-only welcome spreads once and fades smoothly.
    this.floor.fillStyle(0xffbb5c,.15*a).fillEllipse(x,y-3,218,119);
    this.floor.fillStyle(0xffd78a,.21*a).fillEllipse(x,y-3,160,88);
    if(this.reducedMotion)return;
    const p=clamp(cue.elapsed/2.7),ease=1-Math.pow(1-p,2);
    if(p<1){
      const width=98+ease*270,height=width*.57,alpha=(1-p)*a;
      this.floor.lineStyle(9,0xffb756,.18*alpha).strokeEllipse(x,y-3,width,height);
      this.floor.lineStyle(3,0xffe19b,.9*alpha).strokeEllipse(x,y-3,width,height);
    }
    // Eight small sparks celebrate the first passengers, rather than a screen
    // overlay, and only live close to the station for a brief moment.
    for(let i=0;i<8;i++){
      const life=clamp((cue.elapsed-.14-i*.055)/2.0);
      if(life<=0||life>=1)continue;
      const angle=i*2.39996323,r=40+life*54;
      const px=x+Math.cos(angle)*r,py=y-55+Math.sin(angle)*r*.38-life*32;
      this.detail.fillStyle(0xffe9b7,(1-life)*a*.85).fillCircle(px,py,2.2+1.1*(1-life));
    }
  }

  private renderWeather(m: Shift,cue:PhaseCueFrame) {
    // Constant snow count across desktop/mobile. Updated positions are derived
    // from elapsed simulation time, so pausing or replaying never adds objects.
    const t = m.age;
    for (let i = 0; i < 154; i++) {
      const x = (i * 89.7 + t * (14 + (i % 3) * 7)) % WORLD.width;
      const y = (i * 37.13 + t * (7 + (i % 5) * 3)) % WORLD.height;
      if(!this.inView(x,y,12))continue;
      const toStove = Math.hypot(x - POINTS.stove.x, y - POINTS.stove.y);
      if (m.fuelled && toStove < m.heat * 0.85) continue;
      this.weather
        .fillStyle(0xffffff, 0.28 + (i % 4) * 0.13)
        .fillCircle(x, y, 1.1 + (i % 3) * 0.55);
    }
    // A single short gust at the start of the siege. It is viewport-local,
    // uses fixed inexpensive streaks rather than allocating particle objects,
    // and has a smooth envelope, not a flash or repeated pulse.
    if(cue.kind==="siege"&&cue.strength>0&&!this.reducedMotion){
      const v=this.scene.cameras.main.worldView;
      if(v.width>0&&v.height>0)for(let i=0;i<52;i++){
        const u=(i*.61803398875+cue.elapsed*.38)%1,w=(i*.41421356237+cue.elapsed*.19)%1;
        const x=v.left+u*v.width,y=v.top+w*v.height,len=7+i%4*3;
        this.weather.lineStyle(1.1+(i%3)*.3,0xeafaff,(.22+(i%4)*.11)*cue.strength)
          .lineBetween(x,y,x+len,y+len*.28);
      }
    }
  }
}
