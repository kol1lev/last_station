import { FORT_SITES, type FortId } from "./perimeter.ts";
import { WORLD, SPAWN, POINTS, ARCHER_TOWER, PASSENGER_EXIT, PASSENGER_ARRIVAL } from "./layout.ts";
import {
  createNodes,
  harvestRadius,
  harvestInterval,
  regrowNodes,
  type GatherNode,
  type Strike,
  type HarvestResource,
  toolGroup, type ToolGroup,
  type GroundDrop,
} from "./harvest.ts";
import { B } from "./balance.ts";
import {
  walkPassenger,
  type Passenger,
  type Transfer,
  type Resource,
} from "./physical.ts";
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
  | "archerTower"
  | "yardCart"
  | FortId;
export type Site = { id: Place; name: string; x: number; y: number };
export const sites: Site[] = [
  { id: "coal", name: "Карьер", ...POINTS.coal },
  { id: "wood", name: "Лес", ...POINTS.wood },
  { id: "scrap", name: "Шахта", ...POINTS.scrap },
  { id: "stove", name: "Печь", ...POINTS.stove },
  { id: "hall", name: "Вокзал", ...POINTS.hall },
  { id: "workshop", name: "Мастерская", ...POINTS.workshop },
  { id: "store", name: "Склад", ...POINTS.store },
  { id: "canteen", name: "Столовая", ...POINTS.canteen },
  // Internal legacy key for automatic platform maintenance; never a visible site.
  { id: "defense", name: "Приёмный перрон", ...POINTS.defense },
  { id: "train", name: "Депо", ...POINTS.train },
  { id: "siding", name: "Разъезд", ...POINTS.siding },
  { id: "yardCart", name: "Грузовой двор", ...POINTS.yardCart },
  {id:"archerTower",name:"Башня лучников",...ARCHER_TOWER},
  ...FORT_SITES,
];
export const source = (id: Place): id is Source =>
  id === "wood" || id === "coal" || id === "scrap";
export class CoreShift {
  layoutVersion: number = WORLD.revision;
  x: number = SPAWN.x;
  y: number = SPAWN.y;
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
  stoveBuild = { wood: 0, scrap: 0 };
  // Legacy save field; all three materials now come from independently depleted nodes.
  sourcePiles = { wood: 9, coal: 9, scrap: 9 };
  nodes: GatherNode[] = createNodes();
  drops: GroundDrop[] = [];
  private pickupClock = 0;
  private leaveDrop(n: GatherNode) {
    // One stable pile per node: never remove resources for performance or age.
    const pile = this.drops.find((p) => p.id === n.id);
    if (pile) {
      pile.count += 1;
      return;
    }
    this.drops.push({
      id: n.id,
      resource: n.resource,
      x: n.x + 12,
      y: n.y + 9,
      count: 1,
    });
  }
  private collectDrops(dt: number) {
    this.pickupClock += dt;
    if (this.pickupClock < 0.1) return;
    this.pickupClock = 0;
    // Count is conserved: every picked unit is removed from exactly one ground pile.
    for (const pile of this.drops) {
      if (
        pile.count <= 0 ||
        this.bag[pile.resource] >= this.capacityFor(pile.resource) ||
        Math.hypot(pile.x - this.x, pile.y - this.y) >
          62 + this.toolLevelFor(pile.resource) * 9
      )
        continue;
      const n = Math.min(
        pile.count,
        this.capacityFor(pile.resource) - this.bag[pile.resource],
        2,
      );
      if (n > 0) {
        pile.count -= n;
        this.bag[pile.resource] += n;
        this.fly(pile.resource, pile.x, pile.y - 4, this.x, this.y - 15);
        this.say(
          "+" + n + " · " + (pile.resource === "wood" ? "Доски" : pile.resource==="coal"?"Уголь":"Металл"),
        );
      }
      // Pick up from at most one stack per step so each has a visible transfer.
      if (n > 0) break;
    }
    this.drops = this.drops.filter((p) => p.count > 0);
  }

  toolLevels: Record<ToolGroup, number> = { wood: 0, coal: 0 };
  strikes: Strike[] = [];
  private strikeSeq = 0;
  private miningClock = 0;
  toolLevelFor(k:HarvestResource){return this.toolLevels[toolGroup(k)];}
  capacityFor(k: Source) {
    return this.capacity + this.toolLevelFor(k) * 3;
  }
  get admission() {
    const readyPassengers = this.passengers.filter(
      (p) => p.state === "wait",
    ).length;
    const cost = B.passengerHeat, minimum = cost + B.admissionReserve;
    const reason = !this.fixed
      ? "repair"
      : !this.fuelled ? "fuel"
      : this.heat < minimum ? "cold"
      : !readyPassengers ? "empty"
      : "ready";
    return {
      ready: reason === "ready",
      reason,
      queue: this.queue,
      waiting: readyPassengers,
      current: Math.floor(this.heat), minimum, cost,
      slots:
        reason === "ready"
          ? Math.min(readyPassengers, Math.floor((this.heat - B.admissionReserve) / cost))
          : 0,
    } as const;
  }
  private attackNode(n: GatherNode, x: number, y: number) {
    n.hp = Math.max(0, n.hp - 1);
    if (n.hp === 0) n.regrow = n.resource === "wood" ? 10 : 9;
    this.strikes.push({
      seq: ++this.strikeSeq,
      age: this.age,
      node: n.id,
      resource: n.resource,
      x: n.x,
      y: n.y,
      actorX: x,
      actorY: y,
    });
    while (this.strikes.length > 20) this.strikes.shift();
    // The strike animation is independent of whether the collector has inventory space.
  }
  gatherAt(
    x: number,
    y: number,
    resource: HarvestResource,
    count: number,
    range = 52,
    toGround = true,
  ): number {
    const candidates = this.nodes
      .filter(
        (n) =>
          n.resource === resource &&
          n.hp > 0 &&
          Math.hypot(n.x - x, n.y - y) <= range,
      )
      .sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      );
    let taken = 0;
    for (let n of candidates.slice(0, count)) {
      this.attackNode(n, x, y);
      if (toGround) this.leaveDrop(n);
      else this.fly(n.resource, n.x, n.y - 22, x, y - 18);
      taken++;
    }
    return taken;
  }
  private gather(dt: number, moving: boolean) {
    const chosen = this.nodes
      .filter(
        (n) =>
          n.hp > 0 &&
          Math.hypot(n.x - this.x, n.y - this.y) <=
            harvestRadius(this.toolLevelFor(n.resource)),
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - this.x, a.y - this.y) -
          Math.hypot(b.x - this.x, b.y - this.y),
      )[0];
    if (!chosen) {
      this.miningClock = 0;
      return;
    }
    const k = chosen.resource,
      level = this.toolLevelFor(k);
    // Hand tools are swung when the keeper stops next to the node.
    // Orbital tools keep working while walking; returning for ground piles
    // with a hand tool does not create new drops before reaching them.
    if (level === 0 && moving) {
      this.miningClock = 0;
      return;
    }
    this.miningClock += dt;
    if (this.miningClock < harvestInterval(level)) return;
    this.miningClock = 0;
    this.gatherAt(this.x, this.y, k, 1 + level, harvestRadius(level), true);
  }

  transfer?: Transfer;
  transfers: Transfer[] = [];
  private transferId = 0;
  // The two initial people already have reservations, but are visibly
  // approaching from the western gate rather than appearing in the queue.
  passengers: Passenger[] = [
    {id:1,...PASSENGER_ARRIVAL[0],state:"arrive",arrivalStep:1},
    {id:2,x:1080,y:778,state:"arrive",arrivalStep:0,arrivalDelay:.6},
  ];
  private nextPassenger = 3;
  private arrivalSpawnClock=0;
  resetPassengerIds() {
    this.nextPassenger = Math.max(0, ...this.passengers.map((p) => p.id)) + 1;
  }
  fly(
    resource: Resource,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    particles=1,
  ) {
    this.transfer = {
      fromX,
      fromY,
      toX,
      toY,
      resource,
      particles,
      seq: ++this.transferId,
      age: this.age,
    };
    this.transfers.push(this.transfer);
    if (this.transfers.length > 24) this.transfers.shift();
  }
  private crowd(dt: number) {
    this.passengers = this.passengers.filter(
      (p) => p.state !== "leave" || (p.leaveStep??0)<PASSENGER_EXIT.length,
    );
    let waiting = this.passengers.filter((p) => p.state !== "leave");
    this.arrivalSpawnClock=Math.max(0,this.arrivalSpawnClock-dt);
    // Normal reservations appear at the established phase interval. If a
    // very old save has only queue counts, reconstruct its visitors gradually.
    if (waiting.length < this.queue && this.passengers.length < 25 && this.arrivalSpawnClock<=0) {
      const p: Passenger = {
        id: this.nextPassenger++, ...PASSENGER_ARRIVAL[0],
        state: "arrive",arrivalStep:1,
      };
      this.passengers.push(p);waiting.push(p);this.arrivalSpawnClock=.5;
    }
    for (let [i, p] of waiting.entries()) {
      if(p.state==="arrive"&&(p.arrivalDelay??0)>0){p.arrivalDelay=Math.max(0,p.arrivalDelay!-dt);continue;}
      const waypoint=p.state==="arrive"?PASSENGER_ARRIVAL[p.arrivalStep??PASSENGER_ARRIVAL.length]:undefined;
      if(waypoint){
        if(walkPassenger(p,waypoint.x,waypoint.y,dt)){
          p.arrivalStep=(p.arrivalStep??0)+1;
          if(p.arrivalStep===PASSENGER_ARRIVAL.length){p.approachStep=0;p.approachSlot=i;}
        }
        continue;
      }
      const x = POINTS.hall.x + 32 + (i % 2) * 25,
        y = POINTS.hall.y + 27 + Math.floor(i / 2) * 23;
      p.arrivalStep=PASSENGER_ARRIVAL.length;
      if(p.state==="arrive"&&p.approachStep!==undefined){
        // Approach a free queue slot from its exposed edge. The far column
        // comes around the bottom of the occupied row rather than walking
        // through the passenger already waiting in the near column.
        if(p.approachSlot!==i){p.approachStep=0;p.approachSlot=i;}
        const left=POINTS.hall.x+10,right=POINTS.hall.x+83;
        const route=i%2?[{x:left,y:y+25},{x:right,y:y+25},{x:right,y},{x,y}]:[{x:left,y},{x,y}];
        const next=route[p.approachStep];
        if(next&&walkPassenger(p,next.x,next.y,dt))p.approachStep++;
        if(p.approachStep<route.length)continue;
        delete p.approachStep;delete p.approachSlot;
        p.state="wait";continue;
      }
      if (walkPassenger(p, x, y, dt)) p.state = "wait";
      else if (p.state === "wait") p.state = "arrive";
    }
    for (const p of this.passengers)if(p.state==="leave"){
      p.leaveStep??=0;
      const waypoint=PASSENGER_EXIT[p.leaveStep];
      // Older saves may contain a departing guest on the left side. Join
      // the new route from the open apron, preserving physical coordinates.
      if(p.leaveStep===0&&p.x<POINTS.hall.x&&p.y<POINTS.hall.y+25){
        walkPassenger(p,p.x,POINTS.hall.y+35,dt);continue;
      }
      if(waypoint&&walkPassenger(p,waypoint.x,waypoint.y,dt))p.leaveStep++;
    }
  }
  fuelled = false;
  done = false;
  lost = false;
  notice = "Добыча: подойди к дереву или камню.";
  noticeId = 1;
  say(s: string) {
    this.notice = s;
    this.noticeId++;
  }
  visible() {
    return sites.slice(0, 5);
  }
  near() {
    return this.visible()
      .filter((s) => Math.hypot(this.x - s.x, this.y - s.y) < B.reach)
      .sort(
        (a, b) =>
          Math.hypot(this.x - a.x, this.y - a.y) -
          Math.hypot(this.x - b.x, this.y - b.y),
      )[0];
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
      ? "Почини печь: доски " +
          this.stoveBuild.wood +
          "/2 · металл " +
          this.stoveBuild.scrap +
          "/1"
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
      this.x = Math.max(
        WORLD.left,
        Math.min(WORLD.right, this.x + (dx / Math.max(1, len)) * B.speed * dt),
      );
      this.y = Math.max(
        WORLD.top,
        Math.min(WORLD.bottom, this.y + (dy / Math.max(1, len)) * B.speed * dt),
      );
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
    regrowNodes(this.nodes, dt);
    this.gather(dt, len > 0.35);
    this.collectDrops(dt);
    this.crowd(dt);
    const site = this.near();
    if (site?.id !== this.last) {
      this.last = site?.id ?? "";
      this.work = 0;
    }
    if (!site) return;
    this.work += dt;
    if (
      this.work <
      (source(site.id) || site.id === "siding"
        ? B.pickupSec
        : site.id === "store" ? B.storeUnloadSec : site.id === "stove"
          ? (this.fixed?B.fuelUnloadSec:B.unloadSec)
          : B.actionSec)
    )
      return;
    this.work = 0;
    const id = site.id;
    // Resource sites use node strikes and conserved drops only.
    if (source(id)) return;
    if (id === "stove") {
      if (!this.fixed) {
        const material =
          this.stoveBuild.wood < 2 && this.bag.wood > 0
            ? "wood"
            : this.stoveBuild.scrap < 1 && this.bag.scrap > 0
              ? "scrap"
              : undefined;
        if (material) {
          this.bag[material]--;
          this.stoveBuild[material]++;
          this.fly(material, this.x, this.y - 22, site.x, site.y);
          if (this.stoveBuild.wood === 2 && this.stoveBuild.scrap === 1) {
            this.fixed = true;
            this.heat = B.repairHeat;
            this.say("Печь починена! Теперь ей нужен уголь.");
          } else
            this.say(
              "Ремонт печи: " +
                (this.stoveBuild.wood + this.stoveBuild.scrap) +
                "/3",
            );
        }
        return;
      }
      const fuel=Math.min(B.fuelBatch,this.bag.coal,Math.floor((100-this.heat)/B.coalHeat));
      if(fuel>0){
        this.bag.coal-=fuel;
        this.fly("coal",this.x,this.y-20,site.x,site.y-18,fuel);
        this.fuelled=true;this.heat=Math.min(100,this.heat+fuel*B.coalHeat);
        this.say("Огонь разгорелся · +"+fuel*B.coalHeat+" тепла");
      }
      return;
    }
    if (id === "hall") this.serve();
    else this.extraWork(id);
  }
  protected extraWork(_id: Place) {}
  serve() {
    if (!this.done && !this.lost && this.admission.ready) {
      const p = this.passengers.find((p) => p.state === "wait")!;
      p.state = "leave";p.leaveStep=0;delete p.arrivalStep;delete p.arrivalDelay;delete p.approachStep;delete p.approachSlot;
      this.fly("coin", p.x, p.y - 24, this.x, this.y - 32);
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
