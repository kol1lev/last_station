/** A continuous fence of local construction plots around the station throat.
 * IDs are stable for saves; horizontal/vertical segments meet at the corners. */
export type FortId = `fort-${number}`;
export type FortKind = "wall" | "gate" | "tower" | "guard";
export type FortSite = {
  id: FortId; name: string; x: number; y: number;
  axis: "x" | "y"; span: number; side: "north" | "east" | "south" | "west";
  kind: "wall" | "gate";
};
export const FORT_SITES: FortSite[] = [];
export const FORT_BOUNDS={left:1080,right:1470,top:530,bottom:865} as const;
const {left,right,top,bottom}=FORT_BOUNDS;
function side(name:FortSite["side"],axis:FortSite["axis"],widths:readonly number[],fixed:number,a:number) {
  let cursor=a;
  for(let i=0;i<widths.length;i++){
    const span=widths[i],pos=cursor+span/2;cursor+=span;
    const direction={north:"Север",east:"Восток",south:"Юг",west:"Запад"}[name];
    FORT_SITES.push({id:`fort-${FORT_SITES.length}`,name:direction+" · "+(i+1),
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
// Older plots had identical ids/sides on the original and expanded outer rectangles.
export function oldFortCenter(id:string,revision=3) {
 const s=FORT_SITES.find(s=>s.id===id);if(!s)return;
 const b=revision===3?{left:145,right:1695,top:140,bottom:1070}:{left:145,right:2375,top:140,bottom:1550};
 const i=Number(s.id.slice(5)),index=i<6?i:i<10?i-6:i<16?i-10:i-16;
 return {x:s.axis==="x"?b.left+(index+.5)/6*(b.right-b.left):s.side==="east"?b.right:b.left,
 y:s.axis==="y"?b.top+(index+.5)/4*(b.bottom-b.top):s.side==="south"?b.bottom:b.top};
}
/** Only the four walls nearest their side's geometric midpoint accept new
 * tower or guard orders. Existing purchased equipment remains in place. */
export const CENTRAL_FORT_IDS:readonly FortId[]=["fort-4","fort-7","fort-14","fort-17"];
export const centralFort=(id:string):boolean=>CENTRAL_FORT_IDS.includes(id as FortId);
export const insideFort=(x:number,y:number)=>x>=left&&x<=right&&y>=top&&y<=bottom;
export function nearestFort(x:number,y:number){return FORT_SITES.reduce((a,b)=>(b.x-x)**2+(b.y-y)**2<(a.x-x)**2+(a.y-y)**2?b:a); }
export const fortById=(id?:string)=>FORT_SITES.find(s=>s.id===id);
export type Fort = { wall:boolean; gate:boolean; tower:boolean; guard:boolean; hp:number; maxHp:number };
export const blankFort=():Fort=>({wall:false,gate:false,tower:false,guard:false,hp:0,maxHp:0});
export function guardPosition(s: FortSite,t:number) {
  const f = t*.9 + Number(s.id.slice(5)) * 2;
  const offset=Math.sin(f)*Math.min(75,s.span*.32);
  const inward=s.side==="north"||s.side==="west"?24:-24;
  return { x:s.x+(s.axis==="x"?offset:inward), y:s.y+(s.axis==="y"?offset:inward) };
}
