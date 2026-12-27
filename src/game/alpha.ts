import { FREIGHT_LOAD,FREIGHT_SPEED,FREIGHT_STORE,hireFreight,freightPath,freightTarget,walkFreight } from "./freight.ts";
import { FORT_SITES, fortById } from "./perimeter.ts";
import { mechanicWorkPoint } from "./mechanic.ts";
import {STRUCTURE_IDS,structureId,structurePoint} from "./structures.ts";
import { walkWorker, type Worker, type MechanicTask } from "./crew.ts";
import { POINTS } from "./layout.ts";
import { units,costAmount,PAYMENT_KEYS,type Construction, type MoneyCost } from "./physical.ts";
import { B } from "./balance.ts";
import { Shift } from "./model.ts";
import {advanceTutorial} from "./tutorial.ts";
import { sites, type Place, type Source } from "./core.ts";
import {
  ARCHER_CAP,
  Battle,
  blueprints,
  trainParts,
  partCost,
  type Defence,
} from "./battle.ts";
const abbreviated = (p: Defence) =>
  [
    p.wood ? p.wood + " дос." : "",
    p.scrap ? p.scrap + " мет." : "",
    p.coal ? p.coal + " уг." : "",
    p.coins ? p.coins + " жет." : "",
  ]
    .filter(Boolean)
    .join(" / ");
export class AlphaShift extends Shift {
  runId: string =
    globalThis.crypto?.randomUUID?.() ??
    Math.random().toString(36).slice(2) + "-" + Date.now().toString(36);
  battle: Battle | undefined;
  // A phase replay has a new analytics attempt, but restores the world clock
  // used by arrival, heat and wave timing.
  attemptStartAge = 0;
  tutorialDone=false;
  tutorialUpgradeAt=-1;
  tutorialUpgradeBaseline=-1;
  tutorialSwordDone=false;
  override get title(): string {
    return this.phase < 3 ? super.title : "03 / ПОСЛЕДНИЙ РЕЙС";
  }
  /** A paid frame and all rescued-worker prerequisites may arrive in either
   * order. Award the opening supplies and begin the siege exactly once. */
  private beginDefenseAfterFrame() {
    if(!this.trainFrameBuilt||!this.trainPrerequisites.ready||this.phase!==2||this.battle)return;
    this.phase = 3;
    this.battle = new Battle();
    this.battle.repair=1;
    this.stock.wood += 6;
    this.stock.scrap += 5;
    this.coins += 12;
    this.say(
      "Глава III · Рама поезда готова! В депо есть аварийный запас. Защити вокзал!",
    );
  }
  override visible() {
    if (this.phase < 3)
      return super
        .visible()
        .filter((s) => s.id !== "siding" && s.id !== "yardCart");
    return sites.filter(s=>s.id!=="defense");
  }
  override get goal(): string {
    let b = this.battle;
    if (!b) return super.goal;
    if (b.departure >= 0) return "Посадка окончена. Поезд отправляется!";
    if (b.canBoard)
      return "Поезд собран. Посадка начинается автоматически.";
    if (b.embarkable)
      return "Посадка окончена. Отправь поезд из депо!";
    if (b.boarding)
      return "Посадка идёт · "+Math.ceil(b.boardingRemaining)+" с. Защити вокзал до отправления.";
    if (!b.archerTower) return "Метель близко! Построй башню лучников слева от перрона.";
    if(!b.archers.length)return "Найми лучников у готовой башни.";
    if (b.integrity < 45) return this.crew.some(w=>w.job==="mechanic")?"Перрон повреждён. Механик чинит его из запасов склада.":"Перрон повреждён. Найми механика в мастерской.";
    if (b.repair < trainParts.length)
      return "Собери часть поезда: «" + trainParts[b.repair] + "».";
    return "Депо готово. Удержи вокзал до отправления.";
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
      return "Ледяные твари разрушили приёмный перрон. Нанимай лучников и строй стены с воротами заранее, ремонтируй ограду между атаками.";
    if (this.done)
      return (
        "Поезд увёз пассажиров за линию метели. За смену согрето: " +
        this.served +
        ". Отбито волн: " +
        this.battle?.clearedWaves +
        "."
      );
    return super.ending;
  }
  private available(k: Source) {
    return this.stock[k] + this.bag[k];
  }
  canAfford(p: MoneyCost) {
    return (
      this.available("wood") >= p.wood &&
      this.available("scrap") >= p.scrap &&
      this.bag.coal+Math.max(0,this.stock.coal-B.trainCoalReserve)>=(p.coal??0) &&
      this.coins >= p.coins
    );
  }
  protected override actionPreviouslyCompleted(key:string){
    if(key==="archer")return (this.battle?.archers.length??0)>0;
    if(key==="repair")return (this.battle?.repair??0)>0;
    // A completed repair kit can repeat only when pads() still offers the
    // same genuinely damaged structure. Fully repaired objects disappear.
    if(key==="patch"||key==="rebuild")return !!this.battle;
    return super.actionPreviouslyCompleted(key);
  }
  protected override price(key: string): MoneyCost | undefined {
    const b = this.battle;
    if (!b) return key==="repair"&&this.canBuildTrainFrame?partCost(0):super.price(key);
    if (key === "repair" && b.repair < trainParts.length)
      return partCost(b.repair);
    if(key==="archerTower"&&!b.archerTower)return blueprints[key];
    if(key==="archer"&&b.archerTower&&b.archers.length<ARCHER_CAP)return blueprints[key];
    if(key!=="archerTower"&&key!=="archer"&&blueprints[key]) return blueprints[key];
    return super.price(key);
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
    if (!b) {
      const a=super.actions(id);
      if(id==="train"&&this.canBuildTrainFrame){const p=partCost(0);a.push({key:"repair",label:"Собрать: "+p.name+" · "+abbreviated(p)});}
      return a;
    }
    if (b.departure >= 0) return [];
    let a = super.actions(id).filter((v) => v.key !== "dispatch");
    if (this.inspection && id === this.inspection)
      a.push({
        key: "inspect",
        label: "Осмотреть линию · +2 металла",
      });
    if(structureId(id) && this.hasBuilding(id) && (b.structureRepairable(id)||this.orderAt(id,"rebuild")))
      a.unshift({key:"rebuild",label:blueprints.rebuild.name+" · "+abbreviated(blueprints.rebuild)});
    const fort = fortById(id);
    if(fort){
      const local=b.getFort(fort.id);
      for(const key of [fort.kind,"patch"] as const){
        const enabled=key==="patch" ? b.localRepairable(fort.id) || !!this.orderAt(fort.id,key) : !local[key];
        if(!enabled)continue;
        const p=blueprints[key];a.push({key,label:p.name+" · "+abbreviated(p)});
      }
    }
    if(id==="archerTower"){
      const key=!b.archerTower?"archerTower":b.archers.length<ARCHER_CAP?"archer":undefined;
      if(key){const p=blueprints[key];a.push({key,label:p.name+(key==="archer"?" "+(b.archers.length+1)+"/"+ARCHER_CAP:"")+" · "+abbreviated(p)});}
    }
    // The station's structural repair is mechanic-only. The legacy defense
    // key survives solely as an automatic repair ledger, not as a shop.
    if(id==="defense")return [];
    if (id === "train") {
      if (b.repair < trainParts.length) {
        let p = partCost(b.repair);
        a.push({
          key: "repair",
          label: "Собрать: " + p.name + " · " + abbreviated(p),
        });
      }
      if (b.embarkable) a.push({ key: "depart", label: "Дать отправление!" });
    }
    if (id === "yardCart" && !b.cart) {
      let p = blueprints.cart;
      a.push({ key: "cart", label: "Нанять грузчика · " + abbreviated(p) });
    }
    return a;
  }
  protected override performPurchase(key: string, site?: Place) {
    let b = this.battle;
    if (!b) {
      if(key==="repair"&&site==="train"&&this.canBuildTrainFrame){
        this.trainFrameBuilt=true;
        this.say("Рама поезда готова · работяги "+this.trainPrerequisites.guests+"/"+B.unlockTrainGuests);
        this.beginDefenseAfterFrame();
        return;
      }
      return super.performPurchase(key,site);
    }
    if (key === "inspect") {
      b.inspectedWave = b.wave;
      this.stock.scrap += 2;
      this.say("Обход завершён: запас металла +2");
      return;
    }
    if (key === "repair") {
      if(b.repair>=trainParts.length)return;
      b.repair++;
      if(!this.beginBoardingIfReady())this.say("Поезд · собрано " + b.repair + " / " + trainParts.length);
      return;
    }
    if(key==="board")return; // retired manual boarding action
    if (key === "depart") {
      if (b.embarkable) {
        b.departure = 0;
        this.say("Отправление! Держитесь крепче.");
      }
      return;
    }
    if(key==="rebuild"&&structureId(site)){
      b.restoreStructure(site);this.say("Постройка восстановлена");return;
    }
    const d = blueprints[key];
    if (d) {
      b.build(key,fortById(site)?.id);
      this.say(d.name + " · готово");
      return;
    }
    return super.performPurchase(key,site);
  }
  override recipeAt(id:Place){
    if(id==="train"&&this.phase===2&&this.trainFrameBuilt)
      return [{icon:"guest",current:this.trainPrerequisites.guests,needed:B.unlockTrainGuests}];
    if(id==="archerTower"&&this.battle){
      const b=this.battle,key=b.archerTower?"archer":"archerTower",cost=this.price(key),c=this.orderAt(id,key);
      if(!cost)return [];
      return PAYMENT_KEYS.filter(k=>costAmount(cost,k)>0).map(k=>({icon:k==="coins"?"coin":k,current:costAmount(cost,k)-(c?costAmount(c.remaining,k):costAmount(cost,k)),needed:costAmount(cost,k)}));
    }

    if(this.battle&&structureId(id)&&this.hasBuilding(id)&&(this.battle.structureRepairable(id)||this.orderAt(id,"rebuild"))){
      const cost=blueprints.rebuild,c=this.orderAt(id,"rebuild");
      return (["wood","scrap"] as const).map(k=>({icon:k,current:cost[k]-(c?.remaining[k]??cost[k]),needed:cost[k]}));
    }
    return super.recipeAt(id);
  }
  // A destroyed workplace slows its automation. Manual emergency work and
  // service remain available so a damaged stove/warehouse cannot soft-lock a run.
  protected override automatedWorkFactor(w:Worker){
    const id=w.job==="porter"?"store":w.job==="stoker"?"stove":w.job==="cook"?"canteen":undefined;
    if(!id||!this.battle)return 1;
    return this.battle.getStructure(id).hp<=0?.55:1;
  }
  protected override extraWork(id: Place) {
    super.extraWork(id);
    if (id === "siding" && this.battle) {
      const before = this.bag.wood + this.bag.scrap;
      this.bag.wood = Math.min(this.capacityFor("wood"), this.bag.wood + 1);
      this.bag.scrap = Math.min(this.capacityFor("scrap"), this.bag.scrap + 1);
      if (before < this.bag.wood + this.bag.scrap)
        this.say("Разъезд · +материал в рюкзак");
    }
  }
  /** Mechanics share the actual construction ledger with the player. They
   * contribute ONLY common-stock materials; no invisible charge to coins/bag. */
  private mechanicCost(t:MechanicTask) {
    const b=this.battle;
    if(!b || b.departure>=0)return;
    if(t.key==="repair"){
      if(b.repair!==t.part||b.repair>=trainParts.length)return;
      return partCost(b.repair);
    }
    if(t.key==="rebuild"){
      if(!structureId(t.site)||!this.hasBuilding(t.site)||!b.structureRepairable(t.site))return;
      return blueprints.rebuild;
    }
    if(t.site==="defense"){
      if(b.integrity>=b.maxHP-.01)return;
    }else{
      const f=fortById(t.site);if(!f||!b.localRepairable(f.id))return;
    }
    return blueprints.patch;
  }
  private mechanicAvailable(t:MechanicTask,actor:Worker,k:"wood"|"scrap"|"coal"){
    let reserved=k==="coal"?B.trainCoalReserve:0;
    const ledgers=new Set<string>();
    for(const w of this.crew){
      if(w===actor)continue;
      const other=w.mechanicTask;
      if(!other||(other.site===t.site&&other.key===t.key))continue;
      // Train work is incremental: a large assembly must not reserve an entire
      // stockpile against an urgent structural repair. Shared train tasks use
      // one ledger, never two material reservations.
      if(other.key==="repair"&&t.key!=="repair")continue;
      const id=other.site+":"+other.key;if(ledgers.has(id))continue;ledgers.add(id);
      const cost=this.mechanicCost(other);if(!cost)continue;
      reserved+=costAmount(this.orderAt(other.site,other.key)?.remaining??cost,k);
    }
    if(t.key==="repair"&&k!=="coal"&&this.battle&&(!this.battle.between||this.hasRepairDamage)){
      // Coal still follows its independent heating reserve. Preserve one
      // repair kit against automatic train payments, even while only one
      // of its two material types has arrived at the warehouse.
      reserved=Math.max(reserved,costAmount(blueprints.rebuild,k));
    }
    return Math.max(0,this.stock[k]-reserved);
  }
  get hasRepairDamage(){
    const b=this.battle;
    return !!b&&(b.integrity<b.maxHP-.01||FORT_SITES.some(s=>b.localRepairable(s.id))||STRUCTURE_IDS.some(id=>this.hasBuilding(id)&&b.structureRepairable(id)));
  }
  private mechanicNeeded(t:MechanicTask,actor:Worker) {
    const cost=this.mechanicCost(t);if(!cost)return false;
    const order=this.orderAt(t.site,t.key),left=order?.remaining??cost;
    if(order&&units(left)===0)return true;
    // A large train repair receives incremental contributions from available
    // common materials, even when the other types are missing. Emergency
    // structural repairs still reserve their full existing recipe.
    if(t.key==="repair")return (["wood","scrap","coal"] as const).some(k=>costAmount(left,k)>0&&this.mechanicAvailable(t,actor,k)>0);
    return left.wood+left.scrap>0&&this.mechanicAvailable(t,actor,"wood")>=left.wood&&this.mechanicAvailable(t,actor,"scrap")>=left.scrap;
  }
  private mechanicSlot(w:Worker){return Math.max(0,this.crew.filter(u=>u.job==="mechanic").indexOf(w));}
  private mechanicPosition(t:MechanicTask,w:Worker){
    const p=mechanicWorkPoint(t),slot=this.mechanicSlot(w);
    return t.key==="repair"?{x:p.x+slot*30,y:p.y+slot*14}:p;
  }
  private mechanicSafe(t:MechanicTask,w:Worker) {
    const dest=this.mechanicPosition(t,w);
    return !this.battle!.monsters.some(e=>Math.hypot(e.x-dest.x,e.y-dest.y)<40);
  }
  private mechanicOccupied(t:MechanicTask,w:Worker,earlierOnly=false){
    if(t.key==="repair")return false; // Two physical work positions, one train order.
    const i=this.crew.indexOf(w);
    return this.crew.some((u,n)=>u!==w&&(!earlierOnly||n<i)&&u.mechanicTask?.site===t.site&&u.mechanicTask.key===t.key);
  }
  private chooseRepairTask(w:Worker,minDamage:number):MechanicTask|undefined{
    const b=this.battle;if(!b)return;
    const task=(site:Place,key:"patch"|"rebuild"):MechanicTask=>({site,key,part:-1,clock:0,working:false});
    const free=(t:MechanicTask)=>!this.mechanicOccupied(t,w)&&this.mechanicNeeded(t,w)&&this.mechanicSafe(t,w);
    // The evacuation platform is the first priority, then completely ruined
    // workplaces. For other damage compare real severity, not site type.
    const critical=task("defense","patch");
    if(b.maxHP-b.integrity>=minDamage&&free(critical))return critical;
    const repairs=[
      ...STRUCTURE_IDS.filter(id=>b.structureRepairable(id)).map(id=>({...b.getStructure(id),task:task(id,"rebuild"),point:structurePoint(id)})),
      ...FORT_SITES.filter(s=>b.localRepairable(s.id)).map(s=>({...b.getFort(s.id),task:task(s.id,"patch"),point:s}))
    ].filter(v=>v.maxHp-v.hp>=minDamage).sort((a,c)=>{
      const ruin=(v:typeof a)=>v.task.key==="rebuild"&&v.hp<=0?0:1;
      return ruin(a)-ruin(c)||a.hp/a.maxHp-c.hp/c.maxHp||
        Math.hypot(w.x-a.point.x,w.y-a.point.y)-Math.hypot(w.x-c.point.x,w.y-c.point.y);
    });
    return repairs.find(v=>free(v.task))?.task;
  }
  private chooseMechanicTask(w:Worker):MechanicTask|undefined{
    const b=this.battle;if(!b)return;
    const urgent=this.chooseRepairTask(w,b.between?0:12);
    if(urgent)return urgent;
    const train:MechanicTask={site:"train",key:"repair",part:b.repair,clock:0,working:false};
    if(this.mechanicNeeded(train,w)&&this.mechanicSafe(train,w))return train;
    return this.chooseRepairTask(w,0);
  }
  repairStatus(site:Place,key:"patch"|"rebuild"):string{
    const task:MechanicTask={site,key,part:-1,clock:0,working:false},cost=this.mechanicCost(task);
    if(!cost)return "";
    const mechanics=this.crew.filter(w=>w.job==="mechanic");
    if(!mechanics.length)return "Найми механика в мастерской.";
    const assigned=mechanics.find(w=>w.mechanicTask?.site===site&&w.mechanicTask.key===key);
    if(assigned)return assigned.mechanicTask!.working?"Механик сейчас чинит этот объект.":"Механик уже идёт к этой постройке.";
    const remaining=this.orderAt(site,key)?.remaining??cost;
    const wood=Math.max(0,remaining.wood-this.stock.wood),scrap=Math.max(0,remaining.scrap-this.stock.scrap);
    if(wood||scrap)return "Для механика не хватает на складе: "+[wood?wood+" дос.":"",scrap?scrap+" мет.":""].filter(Boolean).join(" и ")+".";
    if(mechanics.every(w=>!this.mechanicSafe(task,w)))return "Механик ждёт, пока враги отойдут от постройки.";
    return "Механик возьмёт ремонт после более срочных работ.";
  }
  protected override stepMechanic(w:Worker,dt:number) {
    const b=this.battle;
    const slot=this.mechanicSlot(w),home={x:POINTS.workshop.x+12+26*slot,y:POINTS.workshop.y+12+12*slot};
    if(this.phase<3||!b){w.mechanicTask=undefined;walkWorker(w,home.x,home.y,dt,B.mechanicSpeed);return;}
    if(b.departure>=0)return;
    // A v0.7-or-older save may have one last load from the previous role.
    // Physically return it to storage exactly once; never gather another.
    if(w.load>0){
      w.mechanicTask=undefined;
      if(walkWorker(w,POINTS.store.x+10,POINTS.store.y+10,dt,B.mechanicSpeed)){
        this.stock[w.cargo]+=w.load;
        this.fly(w.cargo,w.x,w.y-24,POINTS.store.x,POINTS.store.y-16);
        w.load=0;w.returning=false;
      }
      return;
    }
    let t=w.mechanicTask;
    if(t && (!this.mechanicNeeded(t,w)||!this.mechanicSafe(t,w)||this.mechanicOccupied(t,w,true)))t=undefined;
    // A frame assembly can take dozens of material transfers. Do not wait
    // for that whole order to finish before taking real urgent repairs.
    // Its paid ledger stays in construction and resumes without recharging.
    if(t?.key==="repair"){
      const urgent=this.chooseRepairTask(w,b.between?0:12);
      if(urgent)t=urgent;
    }
    // An urgent attack on the station supersedes even a lower-priority repair.
    if(t&&!(t.key==="patch"&&t.site==="defense")&&b.integrity<40){
      const urgent:MechanicTask={site:"defense",key:"patch",part:-1,working:false,clock:0};
      if(!this.mechanicOccupied(urgent,w)&&this.mechanicNeeded(urgent,w)&&this.mechanicSafe(urgent,w))t=urgent;
    }
    t??=this.chooseMechanicTask(w);w.mechanicTask=t;
    if(!t){walkWorker(w,home.x,home.y,dt,B.mechanicSpeed);return;}
    const p=this.mechanicPosition(t,w);
    if(!walkWorker(w,p.x,p.y,dt,B.mechanicSpeed)){t.working=false;return;}
    t.working=true;
    const cost=this.mechanicCost(t);
    if(!cost){w.mechanicTask=undefined;return;}
    let order=this.orderAt(t.site,t.key);
    if(!order){
      order={site:t.site,key:t.key,label:t.key==="repair"?"Сборка: "+trainParts[t.part]:blueprints[t.key].name,
        total:units(cost),remaining:{wood:cost.wood,scrap:cost.scrap,coins:cost.coins,...(cost.coal?{coal:cost.coal}:{})},progress:0,playerApproved:false};
      this.construction.push(order);
    }
    t.clock+=dt;
    if(t.clock<B.mechanicWorkSec)return;
    t.clock=0;
    // A manual payment may have changed the same order during this frame.
    for(const k of ["wood","scrap","coal"] as const){
      const due=costAmount(order.remaining,k);if(!due||this.mechanicAvailable(t,w,k)<=0)continue;
      this.stock[k]--;order.remaining[k]=due-1;order.progress++;
      this.fly(k,w.x,w.y-23,p.x+8,p.y-8);
      break;
    }
    if(this.completeOrder(order)){w.trips++;w.mechanicTask=undefined;return;}
    if(order.remaining.wood+order.remaining.scrap+(order.remaining.coal??0)===0){w.trips++;w.mechanicTask=undefined;}
  }
  private stepFreight(dt:number){
    const b=this.battle;if(!b?.cart||b.departure>=0)return;
    const w=b.freight??(b.freight=hireFreight());
    if(w.wait>0){w.wait=Math.max(0,w.wait-dt);return;}
    const speed=FREIGHT_SPEED; // Cargo carriers and their carts are never damaged by enemies.
    // Retain the exact current waypoint list during a trip. If a node was
    // exhausted by the player or porter, choose another living node only
    // after reaching the existing destination; there is no teleport.
    if(w.route.length){walkFreight(w,dt,speed);return;}
    const target=freightTarget(w,this.nodes);
    if(!target){w.wait=.6;return;}
    if(Math.hypot(target.point.x-w.x,target.point.y-w.y)>1){
      w.targetNode=target.node;
      w.route=freightPath(w,target.point);
      if(!w.route.length)w.wait=.45;
      else walkFreight(w,dt,speed);
      return;
    }
    if(w.stage==="store"){
      // Both stacks really arrived; no periodic shipment or remote credit.
      for(const k of ["wood","scrap"] as const){if(w[k]>0){
        this.stock[k]+=w[k];this.fly(k,w.x,w.y-26,POINTS.store.x,POINTS.store.y-15,w[k]);w[k]=0;
      }}
      b.cartTrips++;b.cartPhase=0;w.stage="wood";w.targetNode=undefined;w.wait=.45;
      return;
    }
    const k=w.stage,n=this.gatherAt(w.x,w.y,k,1,53,false);
    if(n>0){w[k]+=n;w.wait=.42;}
    else{w.targetNode=undefined;w.wait=.42;}
    if(w[k]>=FREIGHT_LOAD){
      w.stage=k==="wood"?"scrap":"store";
      w.targetNode=undefined;
    }
    b.cartPhase=(w.wood+w.scrap)/8;
  }
  private beginBoardingIfReady(){
    if(!this.battle?.beginBoarding())return false;
    this.say("Поезд готов! Люди идут к вагонам. Через 8 секунд можно отправить поезд.");
    return true;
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
    const previousBattle=this.battle;
    super.tick(dt, dx, dy);
    if(!this.done&&!this.lost)this.beginDefenseAfterFrame();
    advanceTutorial(this);
    let b = this.battle;
    if (this.done || this.lost || !b) return;
    // Capture the stable phase entry with the entire opening alarm intact,
    // before the separate camera tour starts.
    if(!previousBattle)return;
    // Older fully built saves can resume with no boarding flag. Begin once
    // on the first real simulation tick, without altering active waves.
    this.beginBoardingIfReady();
    this.stepFreight(dt);
    b.melee(dt,this.x,this.y,this.sword);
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
      () => {},
      id=>this.hasBuilding(id),
    );
    if (b.failed) this.lost = true;
  }
  get battleHUD() {
    let b = this.battle;
    if (!b) return "";
    const countdown=b.departure>=0?"Отправление":b.between?"До волны "+Math.max(0,Math.ceil(b.rest))+"с":"Атака!";
    return (
      "Волна "+(b.between?b.wave+1:Math.max(1,b.wave))+
      " · "+countdown+
      " · Щит " +
      Math.ceil(b.integrity) +
      "/" +
      b.maxHP +
      " · Поезд " +
      b.repair +
      "/5" +
      (b.boarding&&!b.embarkable&&b.departure<0?" · Посадка "+Math.ceil(b.boardingRemaining)+"с":"") +
      (this.inspection
        ? " · Обход: " + sites.find((s) => s.id === this.inspection)?.name
        : "")
    );
  }
}
