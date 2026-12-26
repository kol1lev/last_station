import {harvestRadius,toolGroup,type GatherNode} from "./harvest.ts";
import {meleeRange,type IceBeast} from "./battle.ts";
/** Pure display activation; the actual harvesting and melee rules still run
 * independently. A tiny lead-in/hysteresis avoids blinking at an edge. */
export function orbitTargets(x:number,y:number,levels:{wood:number;coal:number},sword:number,nodes:GatherNode[],enemies:IceBeast[],previous={wood:0,coal:0,sword:0}){
 const flags={wood:false,coal:false,sword:false};
 for(const k of ["wood","coal"] as const){
   const r=harvestRadius(levels[k])+(previous[k]>.12?15:8);
   flags[k]=levels[k]>0&&nodes.some(n=>n.hp>0&&toolGroup(n.resource)===k&&Math.hypot(n.x-x,n.y-y)<=r);
 }
 flags.sword=sword>0&&enemies.some(e=>e.hp>0&&Math.hypot(e.x-x,e.y-y)<=meleeRange(sword)+(previous.sword>.12?15:8));
 return flags;
}
