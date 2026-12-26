export type Threat = {id:number;x:number;y:number;hp:number};
type Rect={left:number;top:number;right:number;bottom:number};
export type ThreatArrow={sector:number;id:number;count:number;x:number;y:number;angle:number;distance:number};
/** Choose the nearest non-visible beast in each octant. Positions are on a
 * safe screen rectangle; arrows point at the representative beast. */
export function threatIndicators(monsters:readonly Threat[],view:Pick<Rect,"left"|"top">,zoom:number,width:number,height:number,safe:Rect):ThreatArrow[]{
 const groups=new Map<number,{id:number;count:number;angle:number;distance:number}>();
 const centerX=width/2,centerY=height/2;
 if(zoom<=0||safe.top>=safe.bottom||safe.left>=safe.right)return [];
 for(const e of monsters){
   if(e.hp<=0)continue;
   const x=(e.x-view.left)*zoom,y=(e.y-view.top)*zoom;
   // Even partly visible sprites count as visible (the feet are their world anchor).
   if(x+33*zoom>=0&&x-33*zoom<=width&&y+8*zoom>=0&&y-61*zoom<=height)continue;
   const dx=x-centerX,dy=y-centerY, angle=Math.atan2(dy,dx), distance=Math.hypot(dx,dy)/zoom;
   const sector=(Math.round(angle/(Math.PI/4))+8)%8;
   const previous=groups.get(sector);
   if(!previous||distance<previous.distance)groups.set(sector,{id:e.id,count:(previous?.count??0)+1,angle,distance});
   else previous.count++;
 }
 return Array.from(groups.entries()).map(([sector,g])=>{
   const ray=sector*Math.PI/4,dx=Math.cos(ray),dy=Math.sin(ray);
   const tx=dx>1e-6?(safe.right-centerX)/dx:dx< -1e-6?(safe.left-centerX)/dx:Infinity;
   const ty=dy>1e-6?(safe.bottom-centerY)/dy:dy< -1e-6?(safe.top-centerY)/dy:Infinity;
   const t=Math.max(0,Math.min(tx,ty));
   return {sector,...g,x:Math.max(safe.left,Math.min(safe.right,centerX+dx*t)),y:Math.max(safe.top,Math.min(safe.bottom,centerY+dy*t))};
 });
}
