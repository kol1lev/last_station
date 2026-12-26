import type {AlphaShift} from "./alpha.ts";
const kinds=["stoker","cook","porter","mechanic","archer","freight"] as const;
type Kind=(typeof kinds)[number];
export type HireRoster=Record<Kind,number>;
export type HireMessage={text:string;icon:string;kind:Kind};
// Slot in the actual scene pool (crew, tower archers, or freight worker).
// A second porter is not necessarily the second entry in the full crew.
export type HireMarker=Pick<HireMessage,"kind"|"text">&{slot:number;born:number};
export const HIRE_MARKER_SECONDS=2.6;
const words:Record<Kind,{text:string;icon:string}>={
 stoker:{text:"+Кочегар",icon:"crew"},cook:{text:"+Повар",icon:"crew"},
 porter:{text:"+Носильщик",icon:"crew"},mechanic:{text:"+Ремонтник",icon:"wrench"},
 archer:{text:"+Лучник",icon:"bow"},freight:{text:"+Грузчик",icon:"crew"},
};
export function hireRoster(m:AlphaShift):HireRoster{
 return {stoker:m.crew.filter(w=>w.job==="stoker").length,cook:m.crew.filter(w=>w.job==="cook").length,
  porter:m.crew.filter(w=>w.job==="porter").length,mechanic:m.crew.filter(w=>w.job==="mechanic").length,
  archer:m.battle?.archers.length??0,freight:Number(!!m.battle?.cart)};
}
/** Observe actual completed hires, not text notices (which a guest or fuel
 * transfer can overwrite in the same tick). Reset to the restored roster,
 * so reload, repeat-phase and restart cannot replay old hire messages. */
export class HireFeedbackFeed{
 private previous?:HireRoster;
 private queue:HireMessage[]=[];
 readonly markers:HireMarker[]=[];
 until=0;
 reset(m:AlphaShift){this.previous=hireRoster(m);this.queue=[];this.markers.length=0;this.until=0;}
 active(age:number){return age<this.until;}
 observe(m:AlphaShift){
  const now=hireRoster(m);
  if(!this.previous){this.reset(m);return;}
  for(let i=this.markers.length-1;i>=0;i--)if(m.age-this.markers[i].born>=HIRE_MARKER_SECONDS)this.markers.splice(i,1);
  for(const kind of kinds)for(let i=this.previous[kind];i<now[kind];i++){
   const event={...words[kind],kind};this.queue.push(event);
   const slot=kind==="archer"?i:kind==="freight"?0:m.crew.indexOf(m.crew.filter(w=>w.job===kind)[i]);
   // World markers start immediately, independently of the serial HUD feed.
   this.markers.push({kind,text:event.text,slot,born:m.age});
  }
  this.previous=now;
  if(this.active(m.age))return;
  const next=this.queue.shift();
  if(next)this.until=m.age+2;
  return next;
 }
}
