import { FORT_SITES, PREVIOUS_FORT_SITES, FORT_REVISION, WALL_HP, GATE_HP, blankFort, fortContact, mergedFortId, fortById, insideFort, nearestFort, type Fort, type FortId, type FortKind } from "./perimeter.ts";

import { hireFreight,type FreightWorker } from "./freight.ts";
import { ARCHER_TOWER } from "./layout.ts";
import type { MoneyCost } from "./physical.ts";
import { B } from "./balance.ts";
import { enemyEntryRoute,validEnemyEntryStep } from "./enemy-entry.ts";
import {STRUCTURES,structurePoint,structureOnPath,damageableStructureId,PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS,type StructureId} from "./structures.ts";
/** Railway siege: deterministic waves, mobile fantasy enemies and a final evacuation. No timers outside Shift.tick. */
/** Increasing opening progression, then an endless twenty-four-enemy increment.
 * An active saved wave keeps its already assigned pending count. */
export const WAVE_ENEMY_COUNTS=[8,16,36,52,68,88,112] as const;
export const waveEnemyCount=(wave:number)=>WAVE_ENEMY_COUNTS[wave-1]??(WAVE_ENEMY_COUNTS.at(-1)!+24*(wave-WAVE_ENEMY_COUNTS.length));
export const MAX_ACTIVE_ENEMIES=36;
// Only this receiving platform contributes to overall integrity; the
// station building now has its own independent HP.
export {PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS} from "./structures.ts";
const FORT_ATTACK_RADIUS=18;
export const ENEMY_DAMAGE_FACTOR=.8;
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
  entryStep?:number;
}
export interface Defence extends MoneyCost {name:string;}
export const blueprints: Record<string, Defence> = {
  wall: { name: "Длинная стена", wood: 6, scrap: 0, coins: 12 },
  gate: { name: "Ворота", wood: 2, scrap: 1, coins: 8 },
  archerTower: {name:"Башня лучников",wood:4,scrap:4,coins:12},
  archer: {name:"Лучник",wood:0,scrap:0,coins:12},
  patch: { name: "Ремонт ограды", wood: 2, scrap: 1, coins: 0 },
  rebuild: { name: "Ремонт постройки", wood: 2, scrap: 1, coins: 0 },
  cart: { name: "Грузчик", wood: 3, scrap: 2, coins: 14 },
};
export const trainParts = [
  "Ходовая рама",
  "Каркас котла",
  "Паровой котёл",
  "Кабина и первый вагон",
  "Тормоза и сцепка",
];
/** Legacy pricing used solely to migrate already paid in-flight orders. */
export const legacyPartCost = (i:number):Defence=>({
  name:trainParts[i]??"Рейс готов",wood:2+Math.floor(i/2),scrap:2+i,coins:7+3*i,
});
/** The immediately previous recipe is used only to credit old paid materials. */
const PREVIOUS_TRAIN_RECIPES=[
  {wood:8,scrap:7,coal:8},{wood:10,scrap:9,coal:10},{wood:12,scrap:12,coal:12},
  {wood:14,scrap:15,coal:15},{wood:16,scrap:17,coal:20},
] as const;
export const previousPartCost=(i:number):Defence=>({
  name:trainParts[i]??"Рейс готов",...(PREVIOUS_TRAIN_RECIPES[i]??{wood:0,scrap:0,coal:0}),coins:0,
});
// Keep the exact v0.7.85–108 price solely for validating previously paid
// train ledgers. The new campaign costs half: 90 wood, 90 scrap, 98 coal.
// Alternate rounding for the four odd metal requirements so the whole
// train is exactly half-priced, while the sole half coal rounds to 98.
export const expensivePartCost=(i:number):Defence=>{
  const p=PREVIOUS_TRAIN_RECIPES[i];
  return {name:trainParts[i]??"Рейс готов",wood:(p?.wood??0)*3,scrap:(p?.scrap??0)*3,coal:(p?.coal??0)*3,coins:0};
};
export const TRAIN_RECIPES=[
  {wood:12,scrap:11,coal:12},{wood:15,scrap:13,coal:15},
  {wood:18,scrap:18,coal:18},{wood:21,scrap:23,coal:23},
  {wood:24,scrap:25,coal:30},
] as const;
export const partCost=(i:number):Defence=>({
  name:trainParts[i]??"Рейс готов",...(TRAIN_RECIPES[i]??{wood:0,scrap:0,coal:0}),coins:0,
});
export const ARCHER_CAP=3, ARCHER_RANGE=230, ARCHER_DAMAGE=12, ARCHER_INTERVAL=.66;
/** Hired archers are immortal allies: position/aim/cooldown only.
 * Monsters damage structures, fortifications and the platform; neither
 * contact nor a damaged workplace can remove an archer from this roster. */
export type Archer={id:number;x:number;y:number;cooldown:number;aimX?:number;aimY?:number};
export type ArrowShot={x:number;y:number;toX:number;toY:number;time:number};
const ARCHER_POSTS=[{x:1142,y:687},{x:1363,y:617},{x:1395,y:793}] as const;
export const meleeRange=(level:number)=>level?55+level*7:40;
export class Battle {
  fortLayoutVersion=FORT_REVISION;
  archerTower=false;
  archers:Archer[]=[];
  arrows:ArrowShot[]=[];
  private stepArchers(dt:number){
    for(const a of this.archers){
      a.cooldown=Math.max(0,a.cooldown-dt);
      const e=this.monsters.filter(e=>e.hp>0&&Math.hypot(a.x-e.x,a.y-e.y)<=ARCHER_RANGE)
        .sort((e,f)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(a.x-f.x,a.y-f.y))[0];
      if(e){
        a.aimX=e.x;a.aimY=e.y;
        if(a.cooldown<=0){
          a.cooldown=ARCHER_INTERVAL;
          this.arrows.push({x:a.x,y:a.y-27,toX:e.x,toY:e.y-16,time:this.aliveTime});
          this.hit(e,ARCHER_DAMAGE,"archer");
        }
      }else{
        delete a.aimX;delete a.aimY;
        const p=ARCHER_POSTS[a.id-1],dx=p.x-a.x,dy=p.y-a.y,d=Math.hypot(dx,dy),step=Math.min(d,80*dt);
        if(d>.001){a.x+=dx/d*step;a.y+=dy/d*step;}
      }
    }
    this.arrows=this.arrows.filter(a=>this.aliveTime-a.time<.35);
  }

  boarding = false;
  boardingAt=-1;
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
  freight?:FreightWorker;
  cartPhase = 0;
  cartTrips = 0;
  departure = -1;
  won = false;
  failed = false;
  monsters: IceBeast[] = [];
  forts: Partial<Record<FortId,Fort>> = {};
  // A missing entry is a fully intact structure, including in older saves.
  structures: Partial<Record<StructureId,number>>={};
  getStructure(id:StructureId){const maxHp=STRUCTURES[id].maxHp;return {hp:damageableStructureId(id)?this.structures[id]??maxHp:maxHp,maxHp};}
  structureRepairable(id:StructureId){if(!damageableStructureId(id))return false;const f=this.getStructure(id);return f.hp<f.maxHp-.001;}
  restoreStructure(id:StructureId){if(!damageableStructureId(id)){delete this.structures[id];return;}const f=this.getStructure(id);this.structures[id]=Math.min(f.maxHp,f.hp+45);}
  private damageStructure(id:StructureId,damage:number){if(damageableStructureId(id))this.structures[id]=Math.max(0,this.getStructure(id).hp-damage);}
  private chooseStructure(e:IceBeast,to:{x:number;y:number},inside:boolean,present:(id:StructureId)=>boolean){
    return structureOnPath(e,to,id=>present(id)&&this.getStructure(id).hp>0,inside);
  }
  private moveTo(e:IceBeast,p:{x:number;y:number},radius:number,dt:number){
    const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy);
    if(d<=radius)return true;
    const step=Math.min(d-radius+.01,e.speed*dt);
    e.x+=dx/d*step;e.y+=dy/d*step;return false;
  }
  private stepStructure(e:IceBeast,dt:number,present:(id:StructureId)=>boolean){
    const id=e.structureTarget;
    if(!id||e.structureHandled)return false;
    // An old in-progress attack may still point at the now-indestructible
    // loading cart. Release it in place and resume the physical fort route.
    if(!damageableStructureId(id)||!present(id)){delete e.structureTarget;return false;}
    if(this.getStructure(id).hp<=0){
      e.structureHandled=true;delete e.structureTarget;return false;
    }
    if(this.moveTo(e,structurePoint(id),STRUCTURES[id].radius,dt)){
      this.damageStructure(id,dt*(7.4+this.wave*.75)*ENEMY_DAMAGE_FACTOR);
      this.#damaging.add(e.id);
    }
    return true;
  }
  meleeClock = 0;
  hits: {id:number;x:number;y:number;time:number;source:"player"|"archer"}[] = [];
  getFort(id:FortId) { return this.forts[id] ?? blankFort(); }
  localRepairable(id:FortId) { const f=this.getFort(id);return f.maxHp>0 && f.hp<f.maxHp-.001; }
  private hit(e:IceBeast, damage:number, source:"player"|"archer") {
    if(e.hp<=0)return;
    e.hp-=damage;
    this.hits.push({id:e.id,x:e.x,y:e.y,time:this.aliveTime,source});
    if(this.hits.length>48)this.hits.shift();
  }
  melee(dt:number,x:number,y:number,level:number) {
    this.meleeClock=Math.max(0,this.meleeClock-dt);
    if(this.meleeClock>0)return;
    const range=meleeRange(level);
    const targets=this.monsters.filter(m=>m.hp>0 && Math.hypot(m.x-x,m.y-y)<=range)
      .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y));
    if(!targets.length)return;
    this.meleeClock=level ? Math.max(.18,.43-level*.06) : .68;
    for(const e of targets.slice(0,level ? 1+level : 1)) this.hit(e,level ? 6+level*2 : 5,"player");
    this.monsters=this.monsters.filter(e=>e.hp>0);
  }
  // Render-only evidence of damage in the latest simulation step. Do not
  // persist it: after a reload, the next real attack establishes it again.
  readonly #damaging=new Set<number>();
  get damagingMonsters(){return this.monsters.filter(e=>this.#damaging.has(e.id)&&!!this.attackTarget(e));}
  private nextId = 0;
  private pending = 0;
  private spawnDelay = 0;
  private engaged = false;
  lampCooldown = 0;
  flash = 0;
  lastHit = 0;
  get underAttack() { return this.departure<0&&this.lastHit>0 && this.aliveTime-this.lastHit<.26; }
  attackTarget(e:IceBeast):{x:number;y:number;kind:"fort"|"structure"|"platform";site?:StructureId}|undefined {
    if(e.hp<=0||this.departure>=0||validEnemyEntryStep(e.id,e.entryStep))return;
    if(damageableStructureId(e.structureTarget)&&!e.structureHandled){
      const id=e.structureTarget,p=structurePoint(id);
      if(this.getStructure(id).hp>0&&Math.hypot(e.x-p.x,e.y-p.y)<=STRUCTURES[id].radius)
        return {...p,kind:"structure",site:id};
      return;
    }
    const site=fortById(e.fort);
    if(!e.passed&&site){
      const f=this.getFort(site.id);
      const p=fortContact(site,e.x,e.y);
      if(f.hp>0&&(f.wall||f.gate)&&Math.hypot(e.x-p.x,e.y-p.y)<=FORT_ATTACK_RADIUS)
        return {...p,kind:"fort"};
      return;
    }
    if(e.structureHandled&&insideFort(e.x,e.y)&&Math.hypot(e.x-PLATFORM_ATTACK_POINT.x,e.y-PLATFORM_ATTACK_POINT.y)<=PLATFORM_ATTACK_RADIUS)
      return {...PLATFORM_ATTACK_POINT,kind:"platform"};
  }
  get maxHP() {
    return 100 + this.walls * 56 + this.gates * 15;
  }
  get between() {
    return !this.engaged;
  }
  get clearedWaves(){return Math.max(0,this.wave-Number(this.engaged));}
  get boardingRemaining(){return this.boarding&&this.boardingAt>=0?Math.max(0,B.boardingSec-(this.aliveTime-this.boardingAt)):B.boardingSec;}
  get canBoard() {
    return this.repair===trainParts.length&&!this.boarding&&!this.failed&&!this.won&&this.departure<0;
  }
  beginBoarding(){
    if(!this.canBoard)return false;
    this.boarding=true;this.boardingAt=this.aliveTime;
    // Boarding is independent of an ongoing storm or its next countdown.
    return true;
  }
  get embarkable() {
    return this.boarding&&this.boardingRemaining<=1e-6&&this.repair>=trainParts.length&&this.departure<0&&!this.failed&&!this.won;
  }
  build(k: string, id?: FortId) {
    if(k==="archerTower"){if(!this.archerTower)this.archerTower=true;return;}
    if(k==="archer"){
      if(!this.archerTower||this.archers.length>=ARCHER_CAP)return;
      const id=this.archers.length+1;
      this.archers.push({id,x:ARCHER_TOWER.x+20+(id-1)*10,y:ARCHER_TOWER.y+15,cooldown:id*.16});return;
    }
    if(!id&&(k==="wall"||k==="gate"))id=FORT_SITES.find(s=>s.kind===k&&!this.getFort(s.id)[k])?.id;
    if(id&&fortById(id)){
      const f=this.forts[id]??(this.forts[id]=blankFort());
      if(k==="patch"){f.hp=Math.min(f.maxHp,f.hp+60);return;}
      if((k!=="wall"&&k!=="gate")||fortById(id)!.kind!==k||f[k])return;
      f[k]=true;f.hp=f.maxHp=k==="wall"?WALL_HP:GATE_HP;
      if(k==="wall"){this.walls++;this.integrity=Math.min(this.maxHP,this.integrity+56);}
      else{this.gates++;this.integrity=Math.min(this.maxHP,this.integrity+15);}
      return;
    }
    if(k==="patch")this.integrity=Math.min(this.maxHP,this.integrity+40);
    else if(k==="cart"&&!this.cart){this.cart=true;this.freight=hireFreight();}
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
    const f=PREVIOUS_FORT_SITES[order[i % order.length]];
    const route=enemyEntryRoute(i);
    const [x,y]=route[0];
    let hp = 16 + this.wave * 4;
    this.monsters.push({
      id: i,
      x,
      y,
      hp,
      maxHp: hp,
      speed: 36 + this.wave * 2 + (i % 3) * 2,
      fort:mergedFortId(f.id), passed:false,
      ...(route.length>1?{entryStep:1}:{}),
    });
  }
  tick(
    dt: number,
    onWave: (msg: string, reward: number) => void,
    _legacyDeliver: () => void,
    present:(id:StructureId)=>boolean=()=>true,
  ) {
    this.#damaging.clear();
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
    if (!this.engaged) {
      this.rest -= dt;
      if (this.rest <= 0) {
        this.engaged = true;
        this.wave++;
        this.pending = waveEnemyCount(this.wave);
        this.spawnDelay = 0;
        onWave(
          "Волна " + this.wave + " · твари на подходе!",
          0,
        );
      }
    }
    if (this.engaged && this.pending > 0) {
      this.spawnDelay = Math.max(0,this.spawnDelay-dt);
      // Large later waves retain every pending spawn. Only the number of
      // simultaneously live actors is limited for rendering and save size.
      if (this.spawnDelay <= 0 && this.monsters.length<MAX_ACTIVE_ENEMIES) {
        this.spawn();
        this.pending--;
        this.spawnDelay = 2.25;
      }
    }
    const {x:ax,y:ay}=PLATFORM_ATTACK_POINT;
    // Distinct hired bowmen move physically to their posts and locally fire.
    this.stepArchers(dt);
    this.monsters=this.monsters.filter(e=>e.hp>0);
    let priority: IceBeast | undefined,
      nearest = Infinity;
    for (let m of this.monsters) {
      if(validEnemyEntryStep(m.id,m.entryStep)){
        const route=enemyEntryRoute(m.id),[x,y]=route[m.entryStep];
        if(this.moveTo(m,{x,y},.75,dt)){
          if(++m.entryStep>=route.length)delete m.entryStep;
        }
        continue; // Only physical movement, never attack before arrival.
      }
      // A monster can hit one nearby structure along its physical approach,
      // then breach its real local barrier and reach the receiving platform.
      if(!m.passed&&!m.fort&&!insideFort(m.x,m.y))m.fort=nearestFort(m.x,m.y).id;
      const s=fortById(m.fort);
      const f=s && this.getFort(s.id);
      if(!m.passed && s) {
        if(!m.approachChecked){
          m.approachChecked=true;
          if(!m.structureHandled){const target=this.chooseStructure(m,s,false,present);if(target)m.structureTarget=target;}
        }
        if(this.stepStructure(m,dt,present))continue;
        if(!this.moveTo(m,fortContact(s,m.x,m.y),FORT_ATTACK_RADIUS,dt))continue;
        if(f && f.hp>0 && (f.wall||f.gate)){
          f.hp=Math.max(0,f.hp-dt*(4+this.wave*.7)*ENEMY_DAMAGE_FACTOR);this.#damaging.add(m.id);continue;
        }
        m.passed=true;
      }
      if(!m.structureHandled){
        if(!m.structureTarget){const target=this.chooseStructure(m,PLATFORM_ATTACK_POINT,true,present);if(target)m.structureTarget=target;}
        if(this.stepStructure(m,dt,present))continue;
        m.structureHandled=true;
      }
      const d=Math.hypot(ax-m.x,ay-m.y);
      if(!this.moveTo(m,PLATFORM_ATTACK_POINT,PLATFORM_ATTACK_RADIUS,dt)){}
      else if(this.attackTarget(m)?.kind==="platform"){
        this.integrity-=dt*(1.5+.18*this.wave)*ENEMY_DAMAGE_FACTOR;
        this.#damaging.add(m.id);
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
