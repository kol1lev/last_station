import {POINTS,GROUND_FOUNDATIONS,SERVICE_APPROACHES,type ServiceSite} from "./layout.ts";
import {isUpgrade} from "./upgrades.ts";
import type {TutorialGoal,TutorialPoint} from "./tutorial.ts";
type Pad={site:string;key:string;x:number;y:number;radius:number};
/** Actual ground diamond, expanded concentrically; the decorative shadow
 * below it is not its center or interaction region. */
export function padFootprint(p:Pad,gap=0):TutorialPoint[]{
 return diamondFootprint(padDiamond(p,gap));
}
export function padDiamond(p:Pad,gap=0):GroundDiamond{
 return {x:p.x,y:p.y,w:p.radius*(isUpgrade(p.key)?1.28:1.3)+gap,h:p.radius*(isUpgrade(p.key)?.7:.65)+gap};
}
export type GroundDiamond={x:number;y:number;w:number;h:number};
export function diamondFootprint(d:GroundDiamond,gap=0):TutorialPoint[]{
 const w=d.w+gap,h=d.h+gap;
 return [{x:d.x-w,y:d.y},{x:d.x,y:d.y-h},{x:d.x+w,y:d.y},{x:d.x,y:d.y+h}];
}
export function serviceFoundation(site:ServiceSite):GroundDiamond{
 const [,dy,w,h]=GROUND_FOUNDATIONS.find(q=>q[0]===site)!;
 return {x:POINTS[site].x,y:POINTS[site].y+dy,w,h};
}
export function goalServiceSite(g:TutorialGoal):ServiceSite|undefined{
 if(g.action||g.nodeId!==undefined||g.dropId!==undefined)return;
 return g.site==="hall"||g.site==="stove"?g.site:undefined;
}
export function destinationServiceSite(p:TutorialPoint):ServiceSite|undefined{
 return (Object.keys(SERVICE_APPROACHES) as ServiceSite[]).find(site=>Math.hypot(SERVICE_APPROACHES[site].x-p.x,SERVICE_APPROACHES[site].y-p.y)<.5);
}
export function goalPurchasePad<T extends Pad>(pads:T[],g:TutorialGoal):T|undefined{
 if(!g.action||g.nodeId!==undefined||g.dropId!==undefined)return;
 return pads.find(p=>p.site===g.site&&p.key===g.action&&p.x===g.point.x&&p.y===g.point.y);
}
export function endpointPad<T extends Pad>(pads:T[],p:TutorialPoint):T|undefined{
 return pads.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<.5);
}
/** Fixed anchor of the bottom of the station plate, not a player-dependent
 * screen position. Changing lesson height retains its pointer location. */
export const ADMISSION_ANCHOR={x:POINTS.hall.x+22,y:POINTS.hall.y-24} as const;
export function admissionBadgeRect(view:{left:number;top:number},zoom:number,w:number,h:number,lesson:boolean){
 const bw=Math.min(lesson?196:176,w-12),bh=lesson?80:52;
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

/** All coordinates are already on the projected ground plane. Keep the cue
 * on one ray to the *highlight*, not a parallel ray from a free side slot.
 * If it no longer fits between the keeper and the ring, let the ring take
 * over. Distances used for the glyph and its fade are in screen pixels. */
export function approachArrow(player:TutorialPoint,goal:TutorialGoal,mark:GroundDiamond,diamond:boolean,zoom:number,scale=1){
 const b=guideBearing(player,mark);if(!b)return;
 const remaining=Math.hypot(player.x-goal.point.x,player.y-goal.point.y)-goal.reach;
 if(remaining<=0)return;
 const boundary=diamond?1/(Math.abs(b.ux)/mark.w+Math.abs(b.uy)/mark.h):1/Math.hypot(b.ux/mark.w,b.uy/mark.h);
 // The keeper's feet are at player.y, with most of the sprite ABOVE them.
 const keeperEdge=Math.min(20/Math.abs(b.ux),b.uy<0?52/-b.uy:5/b.uy);
 const half=18*scale+4,from=keeperEdge*zoom+half,to=(b.d-boundary)*zoom-half;
 const fade=Math.min(1,(to-from)/24,remaining*zoom/24);
 if(fade<=0)return;
 const step=Math.min(Math.max(72,from+8),to)/zoom;
 return {center:{x:player.x+b.ux*step,y:player.y+b.uy*step},bearing:b,fade};
}

export type GuidePriceRect={x:number;y:number;width:number;height:number};
/** Leave room for the full 36×28 arrow, including its outline, rather
 * than merely testing its center against the dynamic price label. */
export function clearGuidePrices(center:TutorialPoint,zoom:number,prices:GuidePriceRect[]){
 const margin=22/zoom;
 return !prices.some(r=>center.x+margin>r.x&&center.x-margin<r.x+r.width&&center.y+margin>r.y&&center.y-margin<r.y+r.height);
}

/** A fixed screen-size CTA anchored to the actual locomotive roof, not a
 * bottom control or viewport-clamped overlay. */
export function departureButtonRect(anchor:TutorialPoint,view:{left:number;top:number},zoom:number,w:number,h:number){
 const width=Math.min(174,w-12),height=w>h&&h<=490?53:56;
 const cx=(anchor.x-view.left)*zoom,cy=(anchor.y-view.top)*zoom;
 const x=cx-width/2,y=cy-height/2;
 return {x,y,w:width,h:height,visible:x>=0&&y>=0&&x+width<=w&&y+height<=h};
}
