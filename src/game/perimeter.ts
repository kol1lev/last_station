/** A continuous fence of local construction plots around the station throat.
 * IDs are stable for saves; horizontal/vertical segments meet at the corners. */
export type FortId = `fort-${number}`;
export type FortKind = "wall" | "gate" | "tower" | "guard";
export type FortSite = {
  id: FortId; name: string; x: number; y: number;
  axis: "x" | "y"; span: number; side: "north" | "east" | "south" | "west";
  kind: "wall" | "gate";
};
export const PREVIOUS_FORT_SITES: FortSite[] = [];
export const FORT_BOUNDS={left:1080,right:1470,top:530,bottom:865} as const;
const {left,right,top,bottom}=FORT_BOUNDS;
function side(name:FortSite["side"],axis:FortSite["axis"],widths:readonly number[],fixed:number,a:number) {
  let cursor=a;
  for(let i=0;i<widths.length;i++){
    const span=widths[i],pos=cursor+span/2;cursor+=span;
    const direction={north:"Север",east:"Восток",south:"Юг",west:"Запад"}[name];
    PREVIOUS_FORT_SITES.push({id:`fort-${PREVIOUS_FORT_SITES.length}`,name:direction+" · "+(i+1),
      x:axis==="x"?pos:fixed,y:axis==="x"?fixed:pos,axis,span,side:name,kind:i===Math.floor(widths.length/2)?"gate":"wall"});
  }
}
// Keep entrance gates aligned with the main north/south walkway at x1260,
// and the west/east service corridor. IDs and gate types do not change.
const horizontal=[48,48,44,80,85,85],vertical=[105,105,76,49];
side("north","x",horizontal,top,left);
side("east","y",vertical,right,top);
side("south","x",horizontal,bottom,left);
side("west","y",vertical,left,top);
// The same four gates and the entire boundary remain. Every long-wall
// purchase now builds one continuous span, not two individual tiny plots.
export const FORT_REVISION=2;
export const FORT_GROUPS:readonly (readonly number[])[]=[
 [0,1,2],[3],[4,5],[6,7],[8],[9],[10,11,12],[13],[14,15],[16,17],[18],[19],
];
export const FORT_SITES:FortSite[]=FORT_GROUPS.map(group=>{
 const old=group.map(i=>PREVIOUS_FORT_SITES[i]),head=old[0],tail=old[old.length-1];
 const span=old.reduce((n,s)=>n+s.span,0),center=(head.axis==="x"?head.x:head.y)-head.span/2+span/2;
 return {...head,span,x:head.axis==="x"?center:head.x,y:head.axis==="y"?center:head.y};
});
export function mergedFortId(id?:string):FortId|undefined{
 const g=FORT_GROUPS.find(g=>g.some(i=>id===`fort-${i}`));return g?`fort-${g[0]}`:undefined;
}
export const previousFortById=(id?:string)=>PREVIOUS_FORT_SITES.find(s=>s.id===id);
export function oldFortCenter(id:string,revision=3) {
 const s=previousFortById(id);if(!s)return;
 if(revision>=6)return {x:s.x,y:s.y};
 const b=revision===3?{left:145,right:1695,top:140,bottom:1070}:{left:145,right:2375,top:140,bottom:1550};
 const i=Number(s.id.slice(5)),index=i<6?i:i<10?i-6:i<16?i-10:i-16;
 return {x:s.axis==="x"?b.left+(index+.5)/6*(b.right-b.left):s.side==="east"?b.right:b.left,
 y:s.axis==="y"?b.top+(index+.5)/4*(b.bottom-b.top):s.side==="south"?b.bottom:b.top};
}
/** Nearest physical point on a wall, including long spans. */
export function fortContact(s:FortSite,x:number,y:number){
 const along=s.axis==="x"?x:y,c=s.axis==="x"?s.x:s.y;
 const p=Math.max(c-s.span/2+3,Math.min(c+s.span/2-3,along));
 return {x:s.axis==="x"?p:s.x,y:s.axis==="y"?p:s.y};
}
export const WALL_HP=190,GATE_HP=75;
export const insideFort=(x:number,y:number)=>x>=left&&x<=right&&y>=top&&y<=bottom;
export function nearestFort(x:number,y:number){const d=(s:FortSite)=>{const p=fortContact(s,x,y);return (p.x-x)**2+(p.y-y)**2;};return FORT_SITES.reduce((a,b)=>d(b)<d(a)?b:a); }
export const fortById=(id?:string)=>FORT_SITES.find(s=>s.id===id);
export type Fort = { wall:boolean; gate:boolean; tower:boolean; guard:boolean; hp:number; maxHp:number };
export const blankFort=():Fort=>({wall:false,gate:false,tower:false,guard:false,hp:0,maxHp:0});
