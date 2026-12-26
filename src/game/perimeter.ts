/** A continuous fence of local construction plots around the whole railway yard.
 * IDs are stable for saves; horizontal/vertical segments meet at the corners. */
export type FortId = `fort-${number}`;
export type FortKind = "wall" | "gate" | "tower" | "guard";
export type FortSite = {
  id: FortId; name: string; x: number; y: number;
  axis: "x" | "y"; span: number; side: "north" | "east" | "south" | "west";
  kind: "wall" | "gate";
};
export const FORT_SITES: FortSite[] = [];
const left = 145, right = 2375, top = 140, bottom = 1550;
function side(name: FortSite["side"], axis: FortSite["axis"], n: number, fixed: number, a: number, b: number) {
  for (let i=0; i<n; i++) {
    const span = (b-a)/n;
    const pos = a + (i+.5)*span;
    const direction = {north:"Север",east:"Восток",south:"Юг",west:"Запад"}[name];
    FORT_SITES.push({
      id: `fort-${FORT_SITES.length}`, name: direction+" · "+(i+1),
      x: axis==="x" ? pos : fixed,y: axis==="x" ? fixed : pos,
      axis,span,side:name,kind:i===Math.floor(n/2) ? "gate" : "wall",
    });
  }
}
side("north","x",6,top,left,right);
side("east","y",4,right,top,bottom);
side("south","x",6,bottom,left,right);
side("west","y",4,left,top,bottom);
// v0.6 plots had identical ids/sides on a smaller rectangle.
export function oldFortCenter(id: string) {
 const s=FORT_SITES.find(s=>s.id===id);if(!s)return;
 return {
   x: s.axis==="x" ? 145+(s.x-left)/(right-left)*1550 : s.side==="east"?1695:145,
   y: s.axis==="y" ? 140+(s.y-top)/(bottom-top)*930 : s.side==="south"?1070:140,
 };
}
export const fortById=(id?:string)=>FORT_SITES.find(s=>s.id===id);
export type Fort = { wall:boolean; gate:boolean; tower:boolean; guard:boolean; hp:number; maxHp:number };
export const blankFort=():Fort=>({wall:false,gate:false,tower:false,guard:false,hp:0,maxHp:0});
export function guardPosition(s: FortSite,t:number) {
  const f = t*.9 + Number(s.id.slice(5)) * 2;
  const offset=Math.sin(f)*Math.min(75,s.span*.32);
  const inward=s.side==="north"||s.side==="west"?24:-24;
  return { x:s.x+(s.axis==="x"?offset:inward), y:s.y+(s.axis==="y"?offset:inward) };
}
