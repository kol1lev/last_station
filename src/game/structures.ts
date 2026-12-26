import { POINTS } from "./layout.ts";
import { insideFort } from "./perimeter.ts";
export const STRUCTURES={
 hall:{maxHp:68,radius:38},stove:{maxHp:48,radius:30},
 workshop:{maxHp:58,radius:33},store:{maxHp:54,radius:33},
 canteen:{maxHp:50,radius:32},
 siding:{maxHp:42,radius:30},yardCart:{maxHp:44,radius:30},
} as const;
export type StructureId=keyof typeof STRUCTURES;
export function structureId(id:unknown):id is StructureId{return typeof id==="string"&&Object.hasOwn(STRUCTURES,id);}
// yardCart remains a typed historical site/HP record, but both transport
// trolleys are permanently usable. Only these six workplaces can be
// targeted, damaged, assigned repairs, or emit structural attack warnings.
export type DamageableStructureId=Exclude<StructureId,"yardCart">;
export function damageableStructureId(id:unknown):id is DamageableStructureId{return structureId(id)&&id!=="yardCart";}
export const DAMAGEABLE_STRUCTURE_IDS=(Object.keys(STRUCTURES) as StructureId[]).filter(damageableStructureId);
/** The existing gameplay iteration contract is specifically damageable structures. */
export const STRUCTURE_IDS=DAMAGEABLE_STRUCTURE_IDS;
// Foundations are drawn around the published site coordinates. The receiving
// platform is a separate, visible apron immediately in front of the station.
export const PLATFORM_ATTACK_POINT={x:POINTS.hall.x+2,y:POINTS.hall.y+43};
export const PLATFORM_ATTACK_RADIUS=34;
export function structurePoint(id:StructureId){
 const p=POINTS[id];
 return {x:p.x,y:p.y-12};
}
export function structureOnPath(from:{x:number;y:number},to:{x:number;y:number},eligible:(id:StructureId)=>boolean,inside:boolean){
 const vx=to.x-from.x,vy=to.y-from.y,base=Math.hypot(vx,vy),sq=Math.max(1,base*base);
 return STRUCTURE_IDS.filter(id=>{
   const p=structurePoint(id);
   if(!eligible(id)||insideFort(p.x,p.y)!==inside)return false;
   const t=Math.max(0,Math.min(1,((p.x-from.x)*vx+(p.y-from.y)*vy)/sq));
   const dist=Math.hypot(from.x+vx*t-p.x,from.y+vy*t-p.y);
   const detour=Math.hypot(from.x-p.x,from.y-p.y)+Math.hypot(to.x-p.x,to.y-p.y)-base;
   // An opportunistic nearby building, never a long tour of the full map.
   return dist<=(inside?105:76)&&detour<=(inside?165:110);
 }).sort((a,b)=>{
   const p=structurePoint(a),q=structurePoint(b);
   return Math.hypot(from.x-p.x,from.y-p.y)-Math.hypot(from.x-q.x,from.y-q.y);
 })[0];
}
