import { POINTS, ARCHER_TOWER, WORLD } from "./layout.ts";
import { FORT_BOUNDS } from "./perimeter.ts";
import type { GatherNode } from "./harvest.ts";

type Point={x:number;y:number};
type Rect={left:number;right:number;top:number;bottom:number};
export const FREIGHT_SPEED=48,FREIGHT_LOAD=3;
export const FREIGHT_HOME={x:POINTS.yardCart.x+40,y:POINTS.yardCart.y+27};
export const FREIGHT_STORE={x:POINTS.store.x,y:POINTS.store.y+45};
const rect=(p:Point,w:number,h:number):Rect=>({left:p.x-w,right:p.x+w,top:p.y-h,bottom:p.y+h});
// Ground foundations and the compact enclosure are solid navigation obstacles.
// This courier takes the outside service routes; it never cuts through a
// building or a wall, independently of whether a local wall is built.
export const FREIGHT_OBSTACLES:Rect[]=[
 {left:FORT_BOUNDS.left-13,right:FORT_BOUNDS.right+13,top:FORT_BOUNDS.top-13,bottom:FORT_BOUNDS.bottom+13},
 rect(POINTS.yardCart,43,22),rect(POINTS.siding,48,24),rect(POINTS.workshop,78,30),
 rect(POINTS.store,80,32),rect(POINTS.canteen,80,29),rect(POINTS.train,114,38),
 rect(ARCHER_TOWER,43,24),
];
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const inside=(p:Point,r:Rect)=>p.x>r.left&&p.x<r.right&&p.y>r.top&&p.y<r.bottom;
export const freightWalkable=(p:Point)=>p.x>=WORLD.left&&p.x<=WORLD.right&&p.y>=WORLD.top&&p.y<=WORLD.bottom&&!FREIGHT_OBSTACLES.some(r=>inside(p,r));
function avoid(a:Point,b:Point,r:Rect){
 // Slab intersection against the open interior: following the obstacle's
 // outside edge is fine, but entering the ground footprint is never fine.
 let lo=0,hi=1;
 for(const [k,min,max] of [["x",r.left+.01,r.right-.01],["y",r.top+.01,r.bottom-.01]] as const){
   const d=b[k]-a[k];if(Math.abs(d)<1e-9){if(a[k]<=min||a[k]>=max)return true;continue;}
   const x=(min-a[k])/d,y=(max-a[k])/d;lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y));
   if(lo>=hi)return true;
 }
 return lo>=hi;
}
export const freightSegmentClear=(a:Point,b:Point)=>FREIGHT_OBSTACLES.every(r=>avoid(a,b,r));
export function freightSafePoint(p:Point):Point{
 if(freightWalkable(p))return p;
 const candidates=FREIGHT_OBSTACLES.flatMap(r=>[
   {x:r.left-4,y:Math.max(r.top-4,Math.min(r.bottom+4,p.y))},
   {x:r.right+4,y:Math.max(r.top-4,Math.min(r.bottom+4,p.y))},
   {x:Math.max(r.left-4,Math.min(r.right+4,p.x)),y:r.top-4},
   {x:Math.max(r.left-4,Math.min(r.right+4,p.x)),y:r.bottom+4},
 ]).filter(freightWalkable).sort((a,b)=>dist(a,p)-dist(b,p));
 return candidates[0]??FREIGHT_HOME;
}
export function freightPath(from:Point,to:Point):Point[]{
 if(!freightWalkable(from)||!freightWalkable(to))return [];
 const corners=FREIGHT_OBSTACLES.flatMap(r=>[
  {x:r.left-4,y:r.top-4},{x:r.right+4,y:r.top-4},
  {x:r.right+4,y:r.bottom+4},{x:r.left-4,y:r.bottom+4},
 ]).filter(freightWalkable);
 const pts=[from,to,...corners],d=pts.map(()=>Infinity),prev=pts.map(()=>-1),visited=new Set<number>();d[0]=0;
 for(let k=0;k<pts.length;k++){
   let i=-1;for(let j=0;j<pts.length;j++)if(!visited.has(j)&&Number.isFinite(d[j])&&(i<0||d[j]<d[i]))i=j;
   if(i<0||i===1)break;visited.add(i);
   for(let j=1;j<pts.length;j++)if(j!==i&&!visited.has(j)&&freightSegmentClear(pts[i],pts[j])){
     const nd=d[i]+dist(pts[i],pts[j]);if(nd<d[j]){d[j]=nd;prev[j]=i;}
   }
 }
 if(!Number.isFinite(d[1]))return [];
 const path:Point[]=[];for(let i=1;i>0;i=prev[i])path.unshift({...pts[i]});return path;
}
export type FreightWorker={
 x:number;y:number;
 stage:"wood"|"scrap"|"store";
 wood:number;scrap:number;wait:number;
 route:Point[]; targetNode?:number;
};
export function hireFreight():FreightWorker{return {...FREIGHT_HOME,stage:"wood",wood:0,scrap:0,wait:.4,route:[]};}
// Old dray had a timed shipment but no collected nodes. Preserve its completed
// portion as already-paid legacy cargo, not as deposited stock; then continue
// the first physical trip. All future trips collect real node units.
export function migrateFreight(phase:number):FreightWorker{
 const p=[POINTS.store,POINTS.wood,POINTS.coal,POINTS.yardCart,POINTS.store];
 const i=Math.min(3,Math.floor(phase*4)),f=Math.min(1,Math.max(0,phase*4-i));
 const xy=freightSafePoint({x:p[i].x+(p[i+1].x-p[i].x)*f,y:p[i].y+(p[i+1].y-p[i].y)*f});
 const wood=phase>=.25?FREIGHT_LOAD:0,scrap=phase>=.75?FREIGHT_LOAD:0;
 return {...xy,stage:!wood?"wood":!scrap?"scrap":"store",wood,scrap,wait:0,route:[]};
}
function destination(n:GatherNode):Point|undefined{
 const p=[{x:n.x+20,y:n.y+12},{x:n.x-20,y:n.y+12},{x:n.x,y:n.y+25},{x:n.x,y:n.y-25}].find(freightWalkable);
 return p;
}
export function freightTarget(w:FreightWorker,nodes:GatherNode[]){
 if(w.stage==="store")return {point:FREIGHT_STORE};
 const k=w.stage;
 // Prefer a live node in the nearest relevant district. Keep the existing
 // target through small resource changes so the worker does not oscillate.
 const candidates=nodes.filter(n=>n.resource===k&&n.hp>0).map(n=>({n,point:destination(n)}))
  .filter((v):v is {n:GatherNode;point:Point}=>!!v.point)
  .sort((a,b)=>dist(w,a.point)-dist(w,b.point));
 const v=candidates.find(v=>v.n.id===w.targetNode)??candidates[0];
 return v?{point:v.point,node:v.n.id}:undefined;
}
export function walkFreight(w:FreightWorker,dt:number,speed=FREIGHT_SPEED){
 let remaining=dt*speed;
 while(w.route.length&&remaining>0){
   const p=w.route[0],d=dist(w,p);
   if(d<=remaining){w.x=p.x;w.y=p.y;remaining-=d;w.route.shift();}
   else{w.x+=(p.x-w.x)/d*remaining;w.y+=(p.y-w.y)/d*remaining;remaining=0;}
 }
 return w.route.length===0;
}
