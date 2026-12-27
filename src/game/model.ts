import { isUpgrade, isArchery, repeatPadAction,needsLongHold,manualPadAction,COAL_PICK_PAD,UPGRADE_PADS,SERVICE_PAD_OFFSETS } from "./upgrades.ts";
import { fortById } from "./perimeter.ts";
import { POINTS } from "./layout.ts";
import { toolPrice, type ToolGroup } from "./harvest.ts";
import { bill, units, costAmount,PAYMENT_KEYS,type PaymentKey, type MoneyCost, type Construction } from "./physical.ts";
import { CoreShift, sites, source, type Place, type Source } from "./core.ts";
import { B } from "./balance.ts";
import { hire, roles, stepWorker, walkWorker, type Job, type Worker } from "./crew.ts";
export { sites, source };
export type { Place, Source };
const CREW_BUILD_SECONDS=1.45;
const buildingJobs:Partial<Record<Place, Job>>={canteen:"cook",store:"porter",workshop:"mechanic"};
export class Shift extends CoreShift {
  // Only the roster is persistent; a restored crew already has its finished buildings.
  readonly #builtAt:Partial<Record<Place,number>>={};
  hasBuilding(site:Place){
    const job=buildingJobs[site];
    return !job||this.crew.some(w=>w.job===job);
  }
  buildingProgress(site:Place){
    const start=this.#builtAt[site];
    return start===undefined?1:Math.max(0,Math.min(1,(this.age-start)/CREW_BUILD_SECONDS));
  }
  phase = 1;
  stock = { wood: 0, coal: 0, scrap: 0 };
  crew: Worker[] = [];
  pack = 0;
  bottomless = false;
  sword = 0;
  cookCart=false;
  stokerBoost=false;
  construction: Construction[] = [];
  zoneSelection?: { site: Place; key: string };
  private buildClock = 0;
  private unloadBatch?:Record<Source,number>;
  /** A ready crew unlocks the depot. Twenty-four residents and a paid
   * frame together unlock the siege, at the first actual phase entry. */
  trainFrameBuilt=false;
  get trainPrerequisites(){
    const guests=Math.min(B.unlockTrainGuests,this.served),cook=this.crew.some(w=>w.job==="cook"),stoker=this.crew.some(w=>w.job==="stoker"),porter=this.crew.some(w=>w.job==="porter");
    const crewReady=cook&&stoker&&porter;
    return {guests,cook,stoker,porter,crewReady,ready:guests>=B.unlockTrainGuests&&crewReady};
  }
  get trainUnlocked(){return this.phase===2&&this.trainPrerequisites.crewReady;}
  get canBuildTrainFrame(){return this.trainUnlocked&&!this.trainFrameBuilt;}
  readonly padStateVersion=2;
  private heldPad?: string;
  private padClock = 0;
  private padLatched = false;
  private padCompleted = false;
  private heldPadX?:number;
  private heldPadY?:number;
  private heldPadRadius?:number;
  get pads() {
    const out: {
      site: Place;
      key: string;
      label: string;
      x: number;
      y: number;
      radius: number;
      progress: number;
      total: number;
      placement?: string;
    }[] = [];
    const visible=this.visible();
    for(const s of visible){
      const active=visible.includes(s);
      const choices = this.actions(s.id).filter(a=>(active||isUpgrade(a.key))&&(this.price(a.key)||["board","depart"].includes(a.key)));
      const local=this.construction.filter(c=>c.site===s.id&&((c.key!=="mechanic"&&c.key!=="mechanic2")||this.phase>=3));
      const add=(key:string,label:string,dx:number,dy:number,placement?:string)=>{
        const pending=this.orderAt(s.id,key),cost=this.price(key);
        out.push({site:s.id,key,label,placement,x:s.x+dx,y:s.y+dy,radius:isUpgrade(key)?B.upgradeRadius:fortById(s.id)?16:19,
          progress:pending?.progress??0,total:pending?.total??(cost?units(cost):0)});
      };
      // A purchase can be reached from more than one real tile, but its ledger belongs to site + key.
      for(const a of choices)if(isUpgrade(a.key)){
        const p=UPGRADE_PADS[a.key]; add(a.key,a.label,p.dx,p.dy);
        if(a.key==="pick")add(a.key,a.label,COAL_PICK_PAD.x-s.x,COAL_PICK_PAD.y-s.y,"coal-edge");
      }
      const pending=local.find(c=>!isUpgrade(c.key));
      // Damage can appear while a hire/build is partly paid at this same
      // physical square. Keep that ledger, but reveal the actual repair
      // instead of hiding it behind an unrelated pending purchase.
      const repair=local.find(c=>c.key==="rebuild"||c.key==="patch")??choices.find(a=>a.key==="rebuild"||a.key==="patch");
      const normal=active?(repair ?? pending ?? choices.find(a=>!isUpgrade(a.key))):undefined;
      if(normal){
        // The train's sole purchase square occupies the former ordinary
        // work-pad location (the centre in front of its locomotive).
        // Build, boarding and departure retain exactly the same position.
        const dx=fortById(s.id)||s.id==="train"?0:["hall","defense","yardCart"].includes(s.id)?-30:30;
        const offset=SERVICE_PAD_OFFSETS[s.id];
        add(normal.key,normal.label,offset?.dx??dx,offset?.dy??(fortById(s.id)?0:s.id==="train"?1:18));
      }
    }
    return out;
  }
  /** Actual paid and required material counts for diegetic build markers. */
  recipeAt(id: Place): { icon: string; current: number; needed: number }[] {
    if (id === "stove" && !this.fixed)
      return [
        {
          icon: "repair",
          current: this.stoveBuild.wood + this.stoveBuild.scrap,
          needed: 3,
        },
        { icon: "wood", current: this.stoveBuild.wood, needed: 2 },
        { icon: "scrap", current: this.stoveBuild.scrap, needed: 1 },
      ];
    if(id==="stove"&&this.fixed){
      const need=Math.floor((100-this.heat)/B.coalHeat);
      return need>0?[{icon:"coal",current:Math.min(this.bag.coal,need),needed:need}]:[];
    }
    if (id === "hall") return [];
    if (!this.visible().some((s) => s.id === id)) {
      if (["workshop", "store", "canteen"].includes(id))
        return [
          {
            icon: "guest",
            current: Math.min(B.firstGuests, this.served),
            needed: B.firstGuests,
          },
        ];
      if (id === "train") {
        const req=this.trainPrerequisites;
        return [{icon:"guest",current:req.guests,needed:B.unlockTrainGuests},
          ...(this.phase===2?[{icon:"meal",current:Number(req.cook),needed:1},{icon:"fire",current:Number(req.stoker),needed:1},{icon:"crew",current:Number(req.porter),needed:1}]:[])];
      }
      return [];
    }
    const pad = this.pads.find((p) => p.site === id && !isUpgrade(p.key));
    if (!pad) return [];
    const cost = this.price(pad.key);
    if (!cost) return [];
    let c = this.orderAt(id, pad.key),
      out: { icon: string; current: number; needed: number }[] = [];
    for (const k of PAYMENT_KEYS) {
      const n=costAmount(cost,k);if(!n)continue;
      out.push({
        icon: k === "coins" ? "coin" : k,
        current: n - (c?costAmount(c.remaining,k):n),
        needed: n,
      });
    }
    return out;
  }
  private holdSeconds(p:{site:Place;key:string}){
    const recipe=this.price(p.key);
    // Only a genuinely material-only recipe skips the purchase countdown.
    // A valid already-paid legacy coin upgrade still needs deliberate fresh
    // activation on its own tile; the saved payment is not charged again.
    if(recipe&&costAmount(recipe,"coins")===0)return 0;
    return needsLongHold(p.key)?B.upgradeHoldSec:.48;
  }
  get purchaseHoldProgress() {
    const p=this.purchasePadAt();
    if(!p||manualPadAction(p.key)||this.heldPad!==p.site+":"+p.key||this.padCompleted)return 0;
    const hold=this.holdSeconds(p);return hold<=0?0:this.padLatched?1:Math.min(1,this.padClock/hold);
  }
  get upgradeHoldProgress(){return this.purchaseHoldProgress;}
  private upgradeReady(site:Place,key:string) {
    return this.padLatched&&this.heldPad===site+":"+key;
  }
  private completedAtHeldTile(){
    if(!this.padCompleted||this.heldPadX===undefined||this.heldPadY===undefined||!this.heldPadRadius||!this.heldPad)return false;
    const key=this.heldPad.slice(this.heldPad.indexOf(":")+1);
    return this.padContains({x:this.heldPadX,y:this.heldPadY,radius:this.heldPadRadius,key});
  }
  private sameHeldTile(p:{site:Place;x:number;y:number;radius:number}){
    return this.heldPad?.startsWith(p.site+":")&&this.heldPadX===p.x&&this.heldPadY===p.y&&this.heldPadRadius===p.radius;
  }
  private rearmPad(p:{site:Place;key:string;x:number;y:number;radius:number}){
    this.heldPad=p.site+":"+p.key;this.heldPadX=p.x;this.heldPadY=p.y;this.heldPadRadius=p.radius;
    this.padClock=0;this.padLatched=false;this.padCompleted=false;this.buildClock=0;
  }
  protected actionPreviouslyCompleted(key:string){
    return key==="pack"?this.pack>0:key==="axe"?this.toolLevels.wood>0:
      key==="pick"?this.toolLevels.coal>0:key==="sword"?this.sword>0:false;
  }
  resetUpgradeHold(){
    // Pausing never converts one selected action into a different purchase.
    // A repeat will get its own fresh dwell only after simulation resumes.
    if(this.completedAtHeldTile())return;
    this.padClock=0;this.padLatched=false;this.padCompleted=false;this.buildClock=0;
  }
  private visitPad(dt:number,moving=false) {
    const p=this.purchasePadAt();
    if(!p){
      if(this.completedAtHeldTile())return;
      this.heldPad=undefined;this.heldPadX=this.heldPadY=this.heldPadRadius=undefined;this.padClock=0;this.padLatched=false;this.padCompleted=false;return;
    }
    const identity=p.site+":"+p.key;
    if(this.heldPad!==identity||!this.sameHeldTile(p)){
      const samePhysical=this.padCompleted&&this.sameHeldTile(p);
      const firstTrainRepair=samePhysical&&this.heldPad==="train:dispatch"&&identity==="train:repair";
      const firstArcherHire=samePhysical&&this.heldPad==="archerTower:archerTower"&&identity==="archerTower:archer";
      const prior=this.heldPad?.slice(this.heldPad.indexOf(":")+1);
      // A genuinely completed physical repair may reveal the next service at
      // this exact location. Start its own fresh payment clock, rather than
      // forcing the player to step away. Other unrelated transitions still
      // require deliberate selection; manual boarding/departure stay manual.
      const incomingRepair=samePhysical&&(p.key==="patch"||p.key==="rebuild");
      // Newly required material-only repairs are immediately actionable.
      // A previously interrupted paid hire (or optional second hire) is a
      // different purchase and only restarts on deliberate selection.
      const afterRepair=samePhysical&&(prior==="patch"||prior==="rebuild"||prior==="repair")&&
        !this.orderAt(p.site,p.key)&&p.key!=="mechanic2"&&p.key!=="porter2";
      if(samePhysical&&!firstTrainRepair&&!firstArcherHire&&!afterRepair&&!incomingRepair)return;
      this.rearmPad(p);
    }
    if(manualPadAction(p.key))return;
    if(this.holdSeconds(p)>0&&needsLongHold(p.key)&&moving){this.resetUpgradeHold();return;}
    if(this.padCompleted){
      if(!repeatPadAction(p.key)||!this.price(p.key)||!this.actionPreviouslyCompleted(p.key))return;
      this.rearmPad(p);
    }
    const pending=this.orderAt(p.site,p.key);
    // A mechanic can create an unapproved shared ledger while the player
    // occupies its tile. Re-entering is unnecessary: allow this exact
    // physical visit to approve material contributions to the same order.
    if(this.padLatched&&pending&&pending.playerApproved!==false)return;
    const hold=this.holdSeconds(p);
    this.padClock=Math.min(hold,this.padClock+dt);
    if(this.padClock+1e-9<hold)return;
    // Exactly one fully timed order starts, then payment continues while
    // standing on that tile. Missing funds can arrive without a second visit.
    const priced=!!this.price(p.key);
    const before=this.heldPad;
    this.padLatched=this.beginPurchase(p.key,p.site);
    if(this.padLatched&&!priced&&before===identity)this.padCompleted=true;
  }
  restoreUpgradeLatch(held:unknown,latched:unknown,completed?:unknown,version?:unknown,x?:unknown,y?:unknown,radius?:unknown){
    const p=this.purchasePadAt();
    if(!p||typeof held!=="string"||latched!==true||this.orderAt(p.site,p.key))return;
    const prior=held.slice(held.indexOf(":")+1),identity=p.site+":"+p.key;
    const sameSite=held.startsWith(p.site+":");
    const sameStoredTile=x===p.x&&y===p.y&&radius===p.radius;
    // The relocated aprons are new physical tiles, not a continuation of a
    // previous completed dwell saved at an old world position.
    if(version===2&&sameSite&&typeof x==="number"&&typeof y==="number"&&
      (x!==p.x||y!==p.y)&&["wood","coal","stove","hall","siding","workshop","store","canteen","archerTower"].includes(p.site))return;
    const compatibleOldTile=sameSite&&((!isUpgrade(p.key)&&!isUpgrade(prior))||(isArchery(p.key)&&isArchery(prior)));
    const legacyCompleted=completed===undefined&&isUpgrade(p.key)&&this.actionPreviouslyCompleted(p.key);
    if(!(completed===true||legacyCompleted)||!(held===identity||sameStoredTile&&sameSite||compatibleOldTile))return;
    let real=held;
    // Old revisions overwrote the completed identity with the next action
    // even if it had never been acquired. Recover the real completed tower
    // action; the first archer now gets its own automatic fresh dwell.
    if(version!==2&&held===identity&&p.key==="archer"&&!this.actionPreviouslyCompleted("archer"))real="archerTower:archerTower";
    if(version!==2&&held===identity&&p.key==="repair"&&!this.actionPreviouslyCompleted("repair"))real="train:dispatch";
    this.heldPad=real;this.heldPadX=p.x;this.heldPadY=p.y;this.heldPadRadius=p.radius;
    this.padLatched=true;this.padCompleted=true;this.padClock=0;
  }
  costFor(key: string) {
    return this.price(key);
  }

  protected price(key: string): MoneyCost | undefined {
    if (key === "axe" || key === "pick") {
      const lv = this.toolLevels[key === "axe" ? "wood" : "coal"];
      if(lv===0)return key==="axe"?bill(0,B.firstAxeWood):bill(0,0,B.firstPickScrap);
      if (lv < toolPrice.length) return bill(toolPrice[lv]);
    }
    if(key==="pack"&&this.pack<2&&!this.bottomless){const p=B.packRecipes[this.pack];return bill(0,p.wood,p.scrap);}
    if (key === "bottomless") return bill(B.bottomlessPrice);
    if(key==="stokerBoost"&&this.phase===3&&!this.stokerBoost&&this.crew.some(w=>w.job==="stoker"))return bill(B.stokerBoostPrice);
    if(key==="cookCart"&&this.phase===3&&!this.cookCart&&this.crew.some(w=>w.job==="cook"))return bill(B.cookCartPrice);
    if (key === "sword" && this.sword < 3) return bill([24,45,80][this.sword]);
    if(key==="mechanic2"&&this.phase===3&&this.crew.filter(w=>w.job==="mechanic").length===1)return bill(B.secondMechanicPrice);
    if(key==="porter2"&&this.phase>=2&&this.crew.filter(w=>w.job==="porter").length===1)return bill(B.secondPorterPrice);
    if (Object.hasOwn(roles, key)) return bill(roles[key as Job].cost);
  }
  protected pullResource(
    k: PaymentKey,
    amount: number,
  ): number {
    if (k === "coins") {
      const taken = Math.min(this.coins, amount);
      this.coins -= taken;
      return taken;
    }
    const a = Math.min(this.bag[k], amount);
    this.bag[k] -= a;
    // Train payment can consume carried coal freely but never depletes
    // the shared last stoker load meant for the working stove.
    const spare=k==="coal"?Math.max(0,this.stock.coal-B.trainCoalReserve):this.stock[k];
    const b = Math.min(spare, amount - a);
    this.stock[k] -= b;
    return a + b;
  }
  /** The exact rendered purchase square is a distinct interaction area.
   * Using service proximity here would select another nearby site, latch
   * without an order, and keep a stationary player stuck forever. */
  private padContains(p:{x:number;y:number;radius:number;key:string}){
    const dx=Math.abs(p.x-this.x),dy=Math.abs(p.y-this.y),r=p.radius;
    return isUpgrade(p.key)?dx/(r*1.28)+dy/(r*.7)<=1.015:Math.hypot(dx,dy)<=r;
  }
  purchasePadAt(){
    return this.pads.filter(p=>this.padContains(p)).sort((a,b)=>Math.hypot(a.x-this.x,a.y-this.y)-Math.hypot(b.x-this.x,b.y-this.y)||
      Number(isUpgrade(b.key))-Number(isUpgrade(a.key))||a.site.localeCompare(b.site))[0];
  }
  upgradePadAt() {const p=this.purchasePadAt();return p&&isUpgrade(p.key)?p:undefined;}
  purchaseSite(){
    const p=this.purchasePadAt();
    return p?sites.find(s=>s.id===p.site):this.near();
  }
  actionsForPlayer(){
    const p=this.purchasePadAt(),s=this.purchaseSite();
    return p&&isUpgrade(p.key)?this.actions(p.site).filter(a=>a.key===p.key):this.actions(s?.id).filter(a=>!isUpgrade(a.key));
  }
  private supplyOrder(dt: number) {
    const pad=this.purchasePadAt(),upgrade=pad&&isUpgrade(pad.key)?pad:undefined,site=this.purchaseSite();
    // Unfinished upgrades never draw a single coin outside their own pad.
    const eligible=(v:Construction)=>{
      if(v.playerApproved===false||((v.key==="mechanic"||v.key==="mechanic2")&&this.phase<3)||
        (v.site==="train"&&v.key==="repair"&&this.phase<3&&!this.canBuildTrainFrame))return false;
      if(pad&&(pad.key==="patch"||pad.key==="rebuild")&&v.site===pad.site&&v.key!==pad.key&&!isUpgrade(v.key))return false;
      const exact=!!pad&&pad.site===v.site&&pad.key===v.key&&this.upgradeReady(v.site,v.key);
      // Material-only work starts on its exact rendered square. A click near
      // a building can select the order but cannot drain supplies off-tile.
      if(isUpgrade(v.key)||v.padOnly||costAmount(v.remaining,"coins")===0)return exact;
      return !upgrade&&v.site===site?.id;
    };
    let c=this.construction.find(v=>eligible(v)&&v.key===this.zoneSelection?.key)??this.construction.find(eligible);
    if (!c) {
      this.buildClock = 0;
      return;
    }
    if(this.completeOrder(c))return;
    this.buildClock += dt;
    if (this.buildClock < B.purchaseSec) return;
    this.buildClock = 0;
    for (const k of PAYMENT_KEYS) {
      const due=costAmount(c.remaining,k);if(!due)continue;
      const n = this.pullResource(
        k,
        Math.min(due, k === "coins" ? 3 : 1),
      );
      if (n === 0) continue;
      c.remaining[k] = due-n;
      c.progress += n;
      const destination=pad??site!;
      this.fly(k === "coins" ? "coin" : k,this.x,this.y-25,destination.x,destination.y);
      this.completeOrder(c);
      break;
    }
  }
  protected completeOrder(c:Construction) {
    if(units(c.remaining)!==0 || !this.construction.includes(c) || (c.site==="train"&&c.key==="repair"&&this.phase<3&&!this.canBuildTrainFrame))return false;
    this.construction=this.construction.filter(v=>v!==c);
    if(this.heldPad===c.site+":"+c.key&&this.padLatched)this.padCompleted=true;
    this.buildClock=0;
    if(this.zoneSelection?.site===c.site&&this.zoneSelection.key===c.key)this.zoneSelection=undefined;
    this.performPurchase(c.key,c.site);
    return true;
  }
  orderAt(id: Place, key: string) {
    return this.construction.find((v) => v.site === id && v.key === key);
  }

  override get capacity() {
    return this.bottomless ? Infinity : B.capacity + this.pack * 2;
  }
  override get arrivalSec() {
    return this.phase===1?B.firstArrivalSec:this.phase===2?B.rushArrivalSec:B.siegeArrivalSec;
  }
  override get drain() {
    return this.phase===1?super.drain:this.phase===2?B.rushCold+Math.min(.18,Math.max(0,this.served-5)*.006):B.siegeCold+Math.min(.20,Math.max(0,this.served-14)*.005);
  }
  override get title() {
    return this.phase === 1 ? super.title : "02 / ЖИВОЙ ВОКЗАЛ";
  }
  override get goal() {
    if (this.phase === 1) return super.goal;
    const req=this.trainPrerequisites;
    if(!req.cook)return "Для открытия депо найми повара в столовой.";
    if(!req.stoker)return "Для открытия депо найми кочегара у печи.";
    if(!req.porter)return "Для открытия депо найми носильщика на складе.";
    if(this.trainFrameBuilt)return "Рама готова. До обороны согрей "+req.guests+" / "+B.unlockTrainGuests+" работяг.";
    return "Депо открыто! Собери раму поезда и согрей "+B.unlockTrainGuests+" работяг.";
  }
  override visible() {
    return this.phase === 1
      ? super.visible()
      : sites.filter(
          (s) =>
            s.id !== "defense" && s.id!=="archerTower" && !fortById(s.id) &&
            (s.id !== "train" || this.trainUnlocked),
        );
  }
  override actions(id?: Place) {
    let a: { key: string; label: string }[] = [];
    if (id === "wood" && this.toolLevels.wood < toolPrice.length)
      a.push({
        key: "axe",
        label:
          "Топоры " +
          (this.toolLevels.wood + 1) +
          " · " +
          (this.toolLevels.wood===0?B.firstAxeWood+" дос.":toolPrice[this.toolLevels.wood]+" жет."),
      });
    if (id === "coal" && this.toolLevels.coal < toolPrice.length)
      a.push({
        key: "pick",
        label:
          "Кирки " +
          (this.toolLevels.coal + 1) +
          " · " +
          (this.toolLevels.coal===0?B.firstPickScrap+" мет.":toolPrice[this.toolLevels.coal]+" жет."),
      });

    if (id === "hall" && this.pack < 2 && !this.bottomless)
      a.push({key:"pack",label:"Рюкзак +2 · "+B.packRecipes[this.pack].wood+" дос. / "+B.packRecipes[this.pack].scrap+" мет."});
    if (id === "hall" && this.pack >= 2 && !this.bottomless)
      a.push({ key: "bottomless", label: "Бездонный рюкзак · "+B.bottomlessPrice+" жет." });
    if(this.phase===3&&id==="stove"&&!this.stokerBoost&&this.crew.some(w=>w.job==="stoker"))
      a.push({key:"stokerBoost",label:"Ускорение кочегара · "+B.stokerBoostPrice+" жет."});
    if(this.phase===3&&id==="canteen"&&!this.cookCart&&this.crew.some(w=>w.job==="cook"))
      a.push({key:"cookCart",label:"Тележка повара · "+B.cookCartPrice+" жет."});
    if (this.phase >= 2 && id === "workshop" && this.sword < 3)
      a.push({ key: "sword", label: "Вращающийся меч · " + [24,45,80][this.sword] + " жет." });
    if (this.phase >= 2) {
      for (let j of Object.keys(roles) as Job[]) {
        let r = roles[j];
        if (r.home === id && (j!=="mechanic" || this.phase>=3) && !this.crew.some((w) => w.job === j))
          a.push({ key: j, label: r.name + " · " + r.cost + " жет." });
      }
      if(this.phase===3&&id==="workshop"&&this.crew.filter(w=>w.job==="mechanic").length===1)
        a.push({key:"mechanic2",label:"Второй механик · "+B.secondMechanicPrice+" жет."});
      if(id==="store"&&this.crew.filter(w=>w.job==="porter").length===1)
        a.push({key:"porter2",label:"Второй носильщик · "+B.secondPorterPrice+" жет."});
      if (id === "store")
        a.push({ key: "deposit", label: "Сдать груз на склад" });
    }
    return a;
  }
  override purchase(key:string){
    if(this.done||this.lost)return;
    const pad=this.purchasePadAt();
    if(pad?.key===key&&(key==="patch"||key==="rebuild"||
      (this.padCompleted&&this.sameHeldTile(pad)&&!manualPadAction(key)))){
      // An explicit repair click on this exact tile may follow a completed
      // hire or another action without leaving/re-entering the square.
      // Material-only payment starts on the next real simulation tick.
      if(this.heldPad!==pad.site+":"+key||!this.sameHeldTile(pad)||this.padCompleted)this.rearmPad(pad);
      if(key==="patch"||key==="rebuild"){
        // Explicit zero-hold selection creates/approves the shared ledger
        // immediately. Actual material transfer still occurs on the tick.
        this.padLatched=this.beginPurchase(key,pad.site);
      }
      return;
    }
    if(isUpgrade(key)||((key==="repair"||key==="dispatch")&&pad?.key===key)){
      if(!pad||pad.key!==key)return;
      // Explicit selection can choose the new unrelated action after a
      // completed build, but it still needs a fresh 0.9s on its own tile.
      if(this.padCompleted&&this.sameHeldTile(pad))this.rearmPad(pad);
      return;
    }
    this.beginPurchase(key);
  }
  private beginPurchase(key:string,explicitSite?:Place):boolean{
    if(this.done||this.lost)return false;
    const site=this.purchaseSite(), a=this.actionsForPlayer().find(v=>v.key===key);
    if(!site||!a||(explicitSite!==undefined&&site.id!==explicitSite))return false;
    if(key==="patch"||key==="rebuild"){
      // An unrelated partially paid hire on this shared square is paused,
      // never discarded. After repair it needs a new deliberate activation,
      // rather than silently draining coins through legacy near-site payment.
      for(const c of this.construction)if(c.site===site.id&&c.key!==key&&!isUpgrade(c.key)&&costAmount(c.remaining,"coins")>0){
        c.playerApproved=false;c.padOnly=true;
      }
    }
    const pending = this.orderAt(site.id, key);
    if (pending) {
      pending.playerApproved=true;
      if(key==="repair"&&explicitSite!==undefined)pending.padOnly=true;
      this.zoneSelection = { site: site.id, key };
      return true;
    }
    const cost = this.price(key);
    if (cost) {
      const c: Construction = {
        key,
        site: site.id,
        label: a.label.split(" · ")[0],
        progress: 0,
        total: units(cost),
        remaining: { ...cost },
        playerApproved:true,
        ...(key==="repair"&&explicitSite!==undefined?{padOnly:true}:{}),
      };
      this.construction.push(c);
      this.zoneSelection = { site: site.id, key };
      this.say("Площадка: стой рядом, чтобы вкладывать ресурсы.");
      return true;
    }
    this.performPurchase(key,site.id);return true;
  }
  protected performPurchase(key: string, _site?: Place) {
    if(key==="stokerBoost"){
      if(this.phase===3&&!this.stokerBoost&&this.crew.some(w=>w.job==="stoker")){
        // Existing cargo and destination remain untouched; extra capacity
        // becomes useful only when the next real load is collected.
        this.stokerBoost=true;this.say("Кочегар · скорость и груз");
      }
      return;
    }
    if(key==="cookCart"){
      const worker=this.crew.find(w=>w.job==="cook");
      if(this.phase===3&&!this.cookCart&&worker){
        this.cookCart=true;
        // The cook must physically return for the first load, wherever the
        // original worker was while the player purchased the trolley.
        worker.mealLoad=0;worker.cartReady=false;worker.returning=true;worker.wait=0;
        this.say("Тележка повара · 3 порции");
      }
      return;
    }
    if (key === "bottomless") { this.bottomless = true; this.say("Бездонный рюкзак · ∞"); return; }
    if (key === "sword") { this.sword++; this.say("Меч · " + this.sword); return; }
    if (key === "axe" || key === "pick") {
      const k: ToolGroup = key === "axe" ? "wood" : "coal";
      this.toolLevels[k] = Math.min(toolPrice.length, this.toolLevels[k] + 1);
      this.say(
        (k === "wood" ? "Топоры" : "Кирки") +
          ": " +
          this.toolLevels[k] +
          " · больше целей!",
      );
      return;
    }
    if (key === "pack") {
      this.pack++;
      this.say("Новый рюкзак · вместимость " + this.capacity);
      return;
    }
    if (key === "deposit") {
      this.say("Выгружаю припасы на склад");
      return;
    }
    // Retired dispatch action cannot bypass actual train assembly.
    if (key === "dispatch") return;
    if(key==="porter2"){
      if(this.phase<2||this.crew.filter(w=>w.job==="porter").length!==1)return;
      const w=hire("porter");w.x+=26;w.y+=12;this.crew.push(w);
      this.say("Второй носильщик выходит на смену!");return;
    }
    if(key==="mechanic2"){
      if(this.phase!==3||this.crew.filter(w=>w.job==="mechanic").length!==1)return;
      const w=hire("mechanic");w.x+=26;w.y+=12;this.crew.push(w);
      this.say("Второй механик выходит на смену!");return;
    }
    if (!(key in roles)) return;
    const job = key as Job;
    if(job==="mechanic" && this.phase<3)return;
    let r = roles[job];
    if(buildingJobs[r.home]===job&&!this.hasBuilding(r.home))this.#builtAt[r.home]=this.age;
    this.crew.push(hire(job));
    this.say(r.name + " выходит на смену!");
  }
  protected override extraWork(id: Place) {
    if (id === "store" && this.phase > 1) {
      if(!this.unloadBatch)this.unloadBatch={
        wood:Math.max(1,Math.ceil(this.bag.wood/B.storeUnloadBatches)),
        scrap:Math.max(1,Math.ceil(this.bag.scrap/B.storeUnloadBatches)),
        coal:Math.max(1,Math.ceil(this.bag.coal/B.storeUnloadBatches)),
      };
      let moved=0;
      (["coal","wood","scrap"] as const).forEach((k,i)=>{
        const n=Math.min(this.bag[k],this.unloadBatch![k]);
        if(n<=0)return;
        this.bag[k]-=n;this.stock[k]+=n;moved+=n;
        // Visual handfuls represent any size of batch; the economy conserves every unit.
        this.fly(k,this.x,this.y-25,POINTS.store.x-14+i*14,POINTS.store.y-16,Math.min(5,n));
      });
      if(moved)this.say("На склад +"+moved);
      if(!this.bag.coal&&!this.bag.wood&&!this.bag.scrap)this.unloadBatch=undefined;
    }
  }
  override onService() {
    if (this.phase === 1 && this.served >= B.firstGuests) {
      this.phase = 2;
      this.clock = 0;
      this.heat = Math.min(100, this.heat + B.phase2Heat);
      this.say(
        "Глава II · поезд привёз брикеты (+"+B.phase2Heat+" тепла). Открыты вакансии!",
      );
    }
  }
  override get ending() {
    return this.lost
      ? super.ending
      : "Линия восстановлена, вокзал снова работает.";
  }
  /** A stoker fetches real coal from storage first, or mines it when storage
   * is empty. Every carried unit is burnt only when a full heat unit fits. */
  private stepStoker(w:Worker,dt:number){
    const boost=this.phase===3&&this.stokerBoost;
    const speed=boost?B.stokerBoostSpeed:B.stokerSpeed;
    const carry=boost?B.stokerBoostCarry:B.stokerCarry;
    const mineCarry=boost?B.stokerBoostMineCarry:B.stokerMineCarry;
    if(w.wait>0){w.wait=Math.max(0,w.wait-dt);return;}
    if(w.returning||w.load>0){
      w.returning=true;
      if(!walkWorker(w,POINTS.stove.x+10,POINTS.stove.y+10,dt,speed))return;
      if(w.load<=0){w.returning=false;w.fuelSource=undefined;w.fuelFromStock=undefined;w.trips++;w.wait=.25;return;}
      const cap=w.fuelFromStock===false?B.stokerMineHeat:100;
      const n=Math.max(0,Math.min(B.fuelBatch,w.load,Math.floor((cap-this.heat)/B.coalHeat)));
      if(n>0){
        w.load-=n;this.heat=Math.min(100,this.heat+n*B.coalHeat);this.fuelled=true;
        this.fly("coal",w.x,w.y-22,POINTS.stove.x,POINTS.stove.y-17,Math.min(n,4));
        w.wait=B.fuelUnloadSec;
      }else w.wait=.25; // Wait with the unburnt fuel, never waste it.
      return;
    }
    w.fuelSource??=this.stock.coal>0?"store":"coal";
    const target=POINTS[w.fuelSource];
    if(!walkWorker(w,target.x+10,target.y+10,dt,speed))return;
    if(w.fuelSource==="store"){
      const n=Math.min(carry,this.stock.coal);
      if(!n){w.fuelSource="coal";return;}
      this.stock.coal-=n;w.load=n;w.fuelFromStock=true;
      this.fly("coal",POINTS.store.x,POINTS.store.y-16,w.x,w.y-20,Math.min(n,4));
    }else {w.fuelFromStock=false;w.load=this.gatherAt(w.x,w.y,"coal",mineCarry,86,false);}
    if(w.load>0){w.cargo="coal";w.returning=true;w.fuelSource=undefined;w.wait=.35;}
    else w.wait=.45;
  }

  private stepCartCook(w:Worker,dt:number){
    if(w.wait>0){w.wait=Math.max(0,w.wait-dt);return;}
    w.mealLoad??=0;
    if(w.mealLoad<=0)w.returning=true;
    if(w.returning){
      const home=POINTS.canteen;
      if(!walkWorker(w,home.x+10,home.y+10,dt,B.cookCartSpeed))return;
      w.cartReady=true;
      // The tray is filled one meal at a time at the kitchen, with unserved
      // food retained. The cook never creates a meal on the road.
      if(w.mealLoad<B.cookCartCapacity){
        w.mealLoad++;w.wait=B.cookLoadSec;
      }
      if(w.mealLoad===B.cookCartCapacity)w.returning=false;
      return;
    }
    const hall=POINTS.hall;
    if(!walkWorker(w,hall.x+10,hall.y+26,dt,B.cookCartSpeed))return;
    let served=0;
    // Reuse exactly the normal admission transaction: every guest requires
    // the real reserve/heat, leaves physically, and pays the usual coins.
    while(w.mealLoad>0 && served<B.cookCartCapacity && this.serve()){
      w.mealLoad--;served++;
    }
    if(served>0){w.returning=w.mealLoad===0;if(w.returning)w.trips++;w.wait=w.returning?.45:.32;if(served>1)this.say("Пассажиры в тепле · +"+served*B.passengerPay+" жетонов");}
    else w.wait=.32; // Still at the platform with all unused meals.
  }
  protected stepMechanic(_w:Worker,_dt:number){}
  protected automatedWorkFactor(_w:Worker){return 1;}
  override tick(dt: number, dx: number, dy: number) {
    // Phase II remains peaceful until both the frame and rescue quota are ready.
    const x0=this.x,y0=this.y;
    if(this.near()?.id!=="store")this.unloadBatch=undefined;
    super.tick(dt, dx, dy);
    if (this.lost || this.done) return;
    dt = Math.min(0.08, dt);
    this.visitPad(dt,Math.hypot(this.x-x0,this.y-y0)>dt*5);
    this.supplyOrder(dt);
    if (this.phase === 1) return;
    for (let w of this.crew) {
      if(w.job==="mechanic"){this.stepMechanic(w,dt);continue;}
      if(w.job==="stoker"){this.stepStoker(w,dt*this.automatedWorkFactor(w));continue;}
      if(w.job==="cook"&&this.phase===3&&this.cookCart){this.stepCartCook(w,dt*this.automatedWorkFactor(w));continue;}
      const porterSlot=w.job==="porter"?this.crew.filter(u=>u.job==="porter").indexOf(w):0;
      if(w.job==="porter"&&!w.returning&&!w.porterTarget){
        const destinations=["wood","scrap","coal"] as const;
        const reserved=new Set(this.crew.filter(u=>u!==w&&u.job==="porter"&&!u.returning).map(u=>u.porterTarget));
        const preferred=(w.trips+porterSlot)%destinations.length;
        w.porterTarget=[0,1,2].map(i=>destinations[(preferred+i)%destinations.length]).find(k=>!reserved.has(k))??destinations[preferred];
      }
      stepWorker(
        w,
        dt*this.automatedWorkFactor(w),
        (u) => {
          if (u.job === "porter") {
            this.stock[u.cargo] += u.load;
            this.fly(u.cargo, u.x, u.y - 20, u.x + 15, u.y + 8,Math.min(u.load,B.porterCarry));
          } else if (u.job === "cook") return this.serve();
        },
        (u,remaining) => {
          // Porters hit the actual nodes that supply the keeper, in short
          // visible work pulses. Capacity changes never create extra cargo.
          return this.gatherAt(u.x,u.y,u.cargo,Math.min(B.porterHarvestBatch,remaining),65,false);
        },porterSlot,
      );
    }
  }
}
