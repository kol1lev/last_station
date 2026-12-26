import {POINTS} from "./layout.ts";
import {isUpgrade} from "./upgrades.ts";
import type {TutorialGoal,TutorialPoint} from "./tutorial.ts";
type Pad={site:string;key:string;x:number;y:number;radius:number};
/** Actual ground diamond, expanded concentrically; the decorative shadow
 * below it is not its center or interaction region. */
export function padFootprint(p:Pad,gap=0):TutorialPoint[]{
 const w=p.radius*(isUpgrade(p.key)?1.28:1.3)+gap,
       h=p.radius*(isUpgrade(p.key)?.7:.65)+gap;
 return [{x:p.x-w,y:p.y},{x:p.x,y:p.y-h},{x:p.x+w,y:p.y},{x:p.x,y:p.y+h}];
}
export function goalPurchasePad<T extends Pad>(pads:T[],g:TutorialGoal):T|undefined{
 if(!g.action||g.nodeId!==undefined||g.dropId!==undefined)return;
 return pads.find(p=>p.site===g.site&&p.key===g.action);
}
export function endpointPad<T extends Pad>(pads:T[],p:TutorialPoint):T|undefined{
 return pads.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<.5);
}
/** Fixed anchor of the bottom of the station plate, not a player-dependent
 * screen position. Changing lesson height retains its pointer location. */
export const ADMISSION_ANCHOR={x:POINTS.hall.x+22,y:POINTS.hall.y-24} as const;
export function admissionBadgeRect(view:{left:number;top:number},zoom:number,w:number,h:number,lesson:boolean){
 const bw=Math.min(lesson?196:158,w-12),bh=lesson?80:52;
 const anchorX=(ADMISSION_ANCHOR.x-view.left)*zoom,anchorY=(ADMISSION_ANCHOR.y-view.top)*zoom;
 const x=anchorX-bw/2,y=anchorY-bh;
 return {x,y,w:bw,h:bh,anchorX,anchorY,visible:x>=0&&y>=0&&x+bw<=w&&y+bh<=h};
}
/** One normalized bearing and fixed screen-sized arrow: different target
 * distances and camera zoom cannot stretch the glyph or reverse its tip. */
export function guideBearing(origin:TutorialPoint,target:TutorialPoint){
 const dx=target.x-origin.x,dy=target.y-origin.y,d=Math.hypot(dx,dy);
 if(!d)return;
 return {ux:dx/d,uy:dy/d,nx:-dy/d,ny:dx/d,d};
}
export function guideArrowShape(center:TutorialPoint,b:{ux:number;uy:number;nx:number;ny:number},zoom:number){
 return [[18,0],[-1,14],[-1,6],[-18,6],[-18,-6],[-1,-6],[-1,-14]].map(([forward,side])=>({
  x:center.x+(b.ux*forward+b.nx*side)/zoom,
  y:center.y+(b.uy*forward+b.ny*side)/zoom,
 }));
}

export type GuidePriceRect={x:number;y:number;width:number;height:number};
/** Leave room for the full 36×28 arrow, including its outline, rather
 * than merely testing its center against the dynamic price label. */
export function clearGuidePrices(center:TutorialPoint,zoom:number,prices:GuidePriceRect[]){
 const margin=22/zoom;
 return !prices.some(r=>center.x+margin>r.x&&center.x-margin<r.x+r.width&&center.y+margin>r.y&&center.y-margin<r.y+r.height);
}
