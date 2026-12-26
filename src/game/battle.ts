import { FORT_SITES, blankFort, guardPosition, fortById, insideFort, nearestFort, type Fort, type FortId, type FortKind } from "./perimeter.ts";

import { B } from "./balance.ts";
import {STRUCTURES,structurePoint,structureOnPath,PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS,type StructureId} from "./structures.ts";
/** Railway siege: deterministic waves, mobile fantasy enemies and a final evacuation. No timers outside Shift.tick. */
export const WAVES = 7;
// Only this receiving platform contributes to overall integrity; the
// station building now has its own independent HP.
export {PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS} from "./structures.ts";
const FORT_ATTACK_RADIUS=18;
export interface IceBeast {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  fort?: FortId;
  passed?: boolean;
  structureTarget?: StructureId;
  approachChecked?: boolean;
  structureHandled?: boolean;
}
export interface Defence {
  name: string;
  wood: number;
  scrap: number;
  coins: number;
}
export const blueprints: Record<string, Defence> = {
  wall: { name: "Частокол", wood: 3, scrap: 0, coins: 6 },
  gate: { name: "Ворота", wood: 2, scrap: 1, coins: 8 },
  tower: { name: "Тепловая башня", wood: 2, scrap: 3, coins: 12 },
  guard: { name: "Дозорный", wood: 0, scrap: 0, coins: 12 },
  patch: { name: "Ремонт ограды", wood: 2, scrap: 1, coins: 0 },
  rebuild: { name: "Ремонт постройки", wood: 2, scrap: 1, coins: 0 },
  cart: { name: "Грузовая дрезина", wood: 3, scrap: 2, coins: 14 },
};
export const trainParts = [
  "Стрелочный перевод",
  "Северные рельсы",
  "Паровой котёл",
  "Сцепка вагонов",
  "Тормозная магистраль",
];
export const partCost = (i: number): Defence => ({
  name: trainParts[i] ?? "Рейс готов",
  wood: 2 + Math.floor(i / 2),
  scrap: 2 + i,
  coins: 7 + 3 * i,
});
export class Battle {
  boarding = false;
  wave = 0;
  rest: number = B.openingAlarmSec;
  inspectedWave = 0;
  aliveTime = 0;
  integrity = 90;
  walls = 0;
  gates = 0;
  towers = 0;
  guards = 0;
  repair = 0;
  cart = false;
  cartPhase = 0;
  cartTrips = 0;
  departure = -1;
  won = false;
  failed = false;
  monsters: IceBeast[] = [];
  forts: Partial<Record<FortId,Fort>> = {};
  // A missing entry is a fully intact structure, including in older saves.
  structures: Partial<Record<StructureId,number>>={};
  getStructure(id:StructureId){const maxHp=STRUCTURES[id].maxHp;return {hp:this.structures[id]??maxHp,maxHp};}
  structureRepairable(id:StructureId){const f=this.getStructure(id);return f.hp<f.maxHp-.001;}
  restoreStructure(id:StructureId){const f=this.getStructure(id);this.structures[id]=Math.min(f.maxHp,f.hp+45);}
  private damageStructure(id:StructureId,damage:number){this.structures[id]=Math.max(0,this.getStructure(id).hp-damage);}
  private chooseStructure(e:IceBeast,to:{x:number;y:number},inside:boolean){
    return structureOnPath(e,to,id=>this.getStructure(id).hp>0,inside);
  }
  private moveTo(e:IceBeast,p:{x:number;y:number},radius:number,dt:number){
    const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy);
    if(d<=radius)return true;
    const step=Math.min(d-radius+.01,e.speed*dt);
    e.x+=dx/d*step;e.y+=dy/d*step;return false;
  }
  private stepStructure(e:IceBeast,dt:number){
    const id=e.structureTarget;
    if(!id||e.structureHandled)return false;
    if(this.getStructure(id).hp<=0){
      e.structureHandled=true;delete e.structureTarget;return false;
    }
    if(this.moveTo(e,structurePoint(id),STRUCTURES[id].radius,dt))
      this.damageStructure(id,dt*(7.4+this.wave*.75));
    return true;
  }
  meleeClock = 0;
  hits: {id:number;x:number;y:number;time:number;source:"player"|"tower"|"guard"}[] = [];
  getFort(id:FortId) { return this.forts[id] ?? blankFort(); }
  localRepairable(id:FortId) { const f=this.getFort(id);return f.maxHp>0 && f.hp<f.maxHp-.001; }
  private hit(e:IceBeast, damage:number, source:"player"|"tower"|"guard") {
    if(e.hp<=0)return;
    e.hp-=damage;
    this.hits.push({id:e.id,x:e.x,y:e.y,time:this.aliveTime,source});
    if(this.hits.length>48)this.hits.shift();
  }
  melee(dt:number,x:number,y:number,level:number) {
    this.meleeClock=Math.max(0,this.meleeClock-dt);
    if(this.meleeClock>0)return;
    const range=level ? 55+level*7 : 40;
    const targets=this.monsters.filter(m=>m.hp>0 && Math.hypot(m.x-x,m.y-y)<=range)
      .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y));
    if(!targets.length)return;
    this.meleeClock=level ? Math.max(.18,.43-level*.06) : .68;
    for(const e of targets.slice(0,level ? 1+level : 1)) this.hit(e,level ? 6+level*2 : 5,"player");
    this.monsters=this.monsters.filter(e=>e.hp>0);
  }
  private nextId = 0;
  private pending = 0;
  private spawnDelay = 0;
  private engaged = false;
  lampCooldown = 0;
  flash = 0;
  lastHit = 0;
  get underAttack() { return this.lastHit>0 && this.aliveTime-this.lastHit<.26; }
  attackTarget(e:IceBeast):{x:number;y:number;kind:"fort"|"structure"|"platform";site?:StructureId}|undefined {
    if(e.hp<=0)return;
    if(e.structureTarget&&!e.structureHandled){
      const id=e.structureTarget,p=structurePoint(id);
      if(this.getStructure(id).hp>0&&Math.hypot(e.x-p.x,e.y-p.y)<=STRUCTURES[id].radius)
        return {...p,kind:"structure",site:id};
      return;
    }
    const site=fortById(e.fort);
    if(!e.passed&&site){
      const f=this.getFort(site.id);
      if(f.hp>0&&(f.wall||f.gate||f.tower)&&Math.hypot(e.x-site.x,e.y-site.y)<=FORT_ATTACK_RADIUS)
        return {x:site.x,y:site.y,kind:"fort"};
      return;
    }
    if(e.structureHandled&&insideFort(e.x,e.y)&&Math.hypot(e.x-PLATFORM_ATTACK_POINT.x,e.y-PLATFORM_ATTACK_POINT.y)<=PLATFORM_ATTACK_RADIUS)
      return {...PLATFORM_ATTACK_POINT,kind:"platform"};
  }
  get maxHP() {
    return 100 + this.walls * 28 + this.gates * 15;
  }
  get between() {
    return !this.engaged;
  }
  get clear() {
    return this.wave === WAVES && !this.engaged;
  }
  get canBoard() {
    return (
      this.wave === WAVES - 1 &&
      this.between &&
      this.repair === trainParts.length &&
      !this.boarding
    );
  }
  get embarkable() {
    return this.clear && this.repair >= trainParts.length && this.departure < 0;
  }
  build(k: string, id?: FortId) {
    // Pre-0.6 saves can assign old structures to the first available real plot.
    if(!id && ["wall","gate","tower","guard"].includes(k)) {
      id=FORT_SITES.find(s=>(k==="wall"||k==="gate"?s.kind===k:true) && !this.getFort(s.id)[k as FortKind])?.id;
    }
    if(id && fortById(id)) {
      const f=this.forts[id] ?? (this.forts[id]=blankFort());
      if(k==="patch"){ f.hp=Math.min(f.maxHp,f.hp+60); return; }
      if(!["wall","gate","tower","guard"].includes(k)||f[k as FortKind]) return;
      if(k==="wall"||k==="gate"){if(fortById(id)!.kind!==k)return;}
      f[k as FortKind]=true;
      if(k!=="guard"){const amount=k==="tower"?65:k==="wall"?95:75;f.hp+=amount;f.maxHp+=amount;}
    }
    if (k === "wall") {
      this.walls++;
      this.integrity = Math.min(this.maxHP, this.integrity + 35);
    } else if (k === "gate") {
      this.gates++;
      this.integrity = Math.min(this.maxHP, this.integrity + 20);
    } else if (k === "tower") this.towers++;
    else if (k === "guard") this.guards++;
    else if (k === "patch")
      this.integrity = Math.min(this.maxHP, this.integrity + 40);
    else if (k === "cart") this.cart = true;
  }
  beam() {
    if (this.lampCooldown > 0 || this.monsters.length === 0) return false;
    this.lampCooldown = 7;
    this.flash = 0.65;
    for (let m of this.monsters) m.hp -= 13;
    this.monsters = this.monsters.filter((m) => m.hp > 0);
    return true;
  }
  private spawn() {
    let i = this.nextId++;
    // Shifting approach sectors make every side relevant, without a teleport.
    const order=[2,17,7,13,3,18,8,12,0,19,6,15,5,16,9,10,1,11,4,14];
    const f=FORT_SITES[order[i % order.length]];
    const offset=f.side==="north"||f.side==="west"?-80:80;
    // Several routes through the outer service buildings give every part of the
    // station a genuine local risk. Other attackers keep short compact approaches.
    const districtApproach:Partial<Record<FortId,{x:number;y:number}>>={
      "fort-10":{x:980,y:1180},"fort-15":{x:1700,y:1230},
      "fort-9":{x:1960,y:970},"fort-16":{x:610,y:575},"fort-17":{x:850,y:450},
    };
    const {x,y}=districtApproach[f.id]??{x:f.x+(f.axis==="y"?offset:0),y:f.y+(f.axis==="x"?offset:0)};
    let hp = 16 + this.wave * 4;
    this.monsters.push({
      id: i,
      x,
      y,
      hp,
      maxHp: hp,
      speed: 36 + this.wave * 2 + (i % 3) * 2,
      fort:f.id, passed:false,
    });
  }
  tick(
    dt: number,
    onWave: (msg: string, reward: number) => void,
    deliver: () => void,
  ) {
    if (this.won || this.failed) return;
    this.aliveTime += dt;
    this.hits=this.hits.filter(h=>this.aliveTime-h.time<.42);
    this.flash = Math.max(0, this.flash - dt);
    this.lampCooldown = Math.max(0, this.lampCooldown - dt);
    if (this.departure >= 0) {
      this.departure = Math.min(1, this.departure + dt / 9);
      if (this.departure === 1) this.won = true;
      return;
    }
    if (this.cart) {
      this.cartPhase += dt / 28;
      if (this.cartPhase >= 1) {
        this.cartPhase -= 1;
        this.cartTrips++;
        deliver();
      }
    }
    if (
      !this.engaged &&
      !this.clear &&
      (this.wave < WAVES - 1 || this.boarding)
    ) {
      this.rest -= dt;
      if (this.rest <= 0) {
        this.engaged = true;
        this.wave++;
        this.pending = 3 + this.wave;
        this.spawnDelay = 0;
        onWave(
          "Метель " + this.wave + " / " + WAVES + " · твари на подходе!",
          0,
        );
      }
    }
    if (this.engaged && this.pending > 0) {
      this.spawnDelay -= dt;
      if (this.spawnDelay <= 0) {
        this.spawn();
        this.pending--;
        this.spawnDelay = 2.25;
      }
    }
    const {x:ax,y:ay}=PLATFORM_ATTACK_POINT;
    // Active towers fire only at enemies within their own radius. Guards
    // patrol a strip beside their building plot and strike nearby invaders.
    for(const s of FORT_SITES){
      const f=this.forts[s.id];if(!f)continue;
      if(f.tower && f.hp>0) {
        const e=this.monsters.filter(e=>e.hp>0&&Math.hypot(s.x-e.x,s.y-e.y)<220)
          .sort((a,b)=>Math.hypot(s.x-a.x,s.y-a.y)-Math.hypot(s.x-b.x,s.y-b.y))[0];
        if(e){e.hp-=dt*12; if(Math.floor((this.aliveTime-dt)*5)!==Math.floor(this.aliveTime*5))this.hit(e,0,"tower");}
      }
      if(f.guard){
        const p=guardPosition(s,this.aliveTime);
        const e=this.monsters.filter(e=>e.hp>0&&Math.hypot(p.x-e.x,p.y-e.y)<104)
          .sort((a,b)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(p.x-b.x,p.y-b.y))[0];
        if(e){e.hp-=dt*8; if(Math.floor((this.aliveTime-dt)*4)!==Math.floor(this.aliveTime*4))this.hit(e,0,"guard");}
      }
    }
    this.monsters=this.monsters.filter(e=>e.hp>0);
    let priority: IceBeast | undefined,
      nearest = Infinity;
    for (let m of this.monsters) {
      // A monster can hit one nearby structure along its physical approach,
      // then breach its real local barrier and reach the receiving platform.
      if(!m.passed&&!m.fort&&!insideFort(m.x,m.y))m.fort=nearestFort(m.x,m.y).id;
      const s=fortById(m.fort);
      const f=s && this.getFort(s.id);
      if(!m.passed && s) {
        if(!m.approachChecked){
          m.approachChecked=true;
          if(!m.structureHandled){const target=this.chooseStructure(m,s,false);if(target)m.structureTarget=target;}
        }
        if(this.stepStructure(m,dt))continue;
        if(!this.moveTo(m,s,FORT_ATTACK_RADIUS,dt))continue;
        if(f && f.hp>0 && (f.wall||f.gate||f.tower)){
          f.hp=Math.max(0,f.hp-dt*(4+this.wave*.7));continue;
        }
        m.passed=true;
      }
      if(!m.structureHandled){
        if(!m.structureTarget){const target=this.chooseStructure(m,PLATFORM_ATTACK_POINT,true);if(target)m.structureTarget=target;}
        if(this.stepStructure(m,dt))continue;
        m.structureHandled=true;
      }
      const d=Math.hypot(ax-m.x,ay-m.y);
      if(!this.moveTo(m,PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS,dt)){}
      else if(this.attackTarget(m)?.kind==="platform"){
        this.integrity-=dt*(1.5+.18*this.wave);
        this.lastHit=this.aliveTime;
      }
      if (d < nearest) {
        nearest = d;
        priority = m;
      }
    }
    if (priority && nearest < 195) {
      let power =
        nearest < 70 ? 1.8 : 0;
      priority.hp -= dt * power;
      this.monsters = this.monsters.filter((m) => m.hp > 0);
    }
    if (this.integrity <= 0) {
      this.integrity = 0;
      this.failed = true;
      return;
    }
    if (this.engaged && !this.pending && !this.monsters.length) {
      this.engaged = false;
      this.rest = B.waveRestSec;
      onWave("Отбой! В бригаде пополнение запасов.", 5 + this.wave);
    }
  }
}
