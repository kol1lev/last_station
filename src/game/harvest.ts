import { POINTS, RESOURCE_POCKETS, NEW_POCKETS, EXPANSION } from "./layout.ts";
export type HarvestResource = "wood" | "coal" | "scrap";
export type ToolGroup="wood"|"coal";
export const toolGroup=(resource:HarvestResource):ToolGroup=>resource==="wood"?"wood":"coal";
export type GatherNode = {
  id: number;
  resource: HarvestResource;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  regrow: number;
};
export type Strike = {
  seq: number;
  age: number;
  node: number;
  x: number;
  y: number;
  resource: HarvestResource;
  actorX: number;
  actorY: number;
};
// Staggered, hand-authored groves and rock fields with open routes through the centre.
const groveOffsets = [
  [-128, -103],
  [-66, -103],
  [-4, -110],
  [58, -102],
  [126, -95],
  [-135, -48],
  [-77, -51],
  [-19, -42],
  [44, -52],
  [118, -45],
  [-128, 11],
  [-65, 8],
  [0, -9],
  [111, 12],
  [140, 17],
  [-130, 64],
  [-71, 65],
  [-12, 73],
  [54, 70],
  [119, 69],
  [-134, 115],
  [-67, 126],
  [3, 120],
  [65, 119],
  [128, 113],
];
const quarryOffsets = [
  [-130, -100],
  [-70, -111],
  [-9, -101],
  [54, -105],
  [121, -94],
  [-136, -51],
  [-72, -54],
  [-5, -55],
  [60, -54],
  [130, -56],
  [-140, 6],
  [-72, 4],
  [0, 0],
  [105, 8],
  [135, 17],
  [-124, 63],
  [-60, 62],
  [-8, 65],
  [59, 68],
  [129, 66],
  [-127, 111],
  [-66, 109],
  [2, 115],
  [63, 110],
  [138, 109],
];
const forest = groveOffsets.map(([x, y], i) => [
  Math.max(820 + EXPANSION.x + (i % 3) * 2, x + POINTS.wood.x),
  y + POINTS.wood.y + (i < 5 ? 30 : i < 10 ? 18 : 0),
]);
const quarry = quarryOffsets.map(([x, y], i) => [
  Math.min(792 + EXPANSION.x - (i % 3) * 2, x + POINTS.coal.x),
  y + POINTS.coal.y,
]);
const pocketOffsets = [
  [-73, -54],
  [-25, -61],
  [25, -56],
  [75, -52],
  [-81, 0],
  [-29, -6],
  [25, 8],
  [76, 2],
  [-70, 55],
  [-20, 59],
  [28, 54],
  [73, 60],
];
for (const c of RESOURCE_POCKETS.wood)
  for (const [x, y] of pocketOffsets) forest.push([c.x + x, c.y + y]);
for (const c of RESOURCE_POCKETS.coal)
  for (const [x, y] of pocketOffsets) quarry.push([c.x + x, c.y + y]);
// Keep all 98 original ids in the same order; additions use disjoint id ranges.
const additions={wood:[] as number[][],coal:[] as number[][]};
const border = [[-130,-72],[-105,85],[-155,6],[127,-77],[145,23],[120,90],[-10,103],[24,-99]];
const forestRim=[[-140,175],[-83,182],[-25,178],[35,180],[95,176],[155,164],[182,120],[185,58],[177,4]];
const quarryRim=[[-181,-105],[-190,-45],[-181,10],[-187,72],[-179,132],[-117,161],[-60,165],[0,159],[60,161]];
for(const k of ["wood","coal"] as const){
 const central=POINTS[k];
 for(const [x,y] of (k==="wood"?forestRim:quarryRim))additions[k].push([central.x+x,central.y+y]);
 for(const c of RESOURCE_POCKETS[k])for(const [x,y] of border)additions[k].push([c.x+x,c.y+y]);
 for(const c of NEW_POCKETS[k])for(let row=0;row<4;row++)for(let col=0;col<6;col++){
   // Each actual harvesting district has gaps and staggered access lanes.
   const x=c.x+(col-2.5)*55+(row%2?12:-8);
   const y=c.y+(row-1.5)*59+((col*13+row*7)%15-7);
   additions[k].push([x,y]);
 }
}
export type GroundDrop = {
  id: number;
  resource: HarvestResource;
  x: number;
  y: number;
  count: number;
};
export const toolPrice = [9, 24, 54];
// Clear the newly laid hall→workshop path; stable ids still restore their hp and drops.
const roadClearance:Record<number,[number,number]>={
  113:[1105,805],114:[1080,835],118:[1060,880],119:[1130,975],
  123:[1035,850],124:[1065,800],407:[990,960],408:[990,845],
};
export function createNodes(): GatherNode[] {
  const nodes:GatherNode[]=[];
  for(const [k,resource] of (["wood","coal"] as const).entries()){
    const coords=[...(k?quarry:forest),...additions[resource]];
    coords.forEach(([x,y],i)=>{
      const id=i<49?k*100+i:(k?400:200)+i-49;
      if(roadClearance[id])[x,y]=roadClearance[id];
      if(i>=49&&!(id>=473&&id<=496)&&nodes.some(n=>n.resource===resource&&Math.hypot(n.x-x,n.y-y)<32))return;
      nodes.push({
      id,
      resource,
      x,
      y,
      hp: k ? 4 : 3,
      maxHp: k ? 4 : 3,
      regrow: 0,
      });
    });
  }
  const oreOffsets=[
    [-150,-50],[-95,-54],[96,-48],[150,-52],
    [-136,-12],[-81,-14],[-25,-9],[31,-5],[86,-12],[142,-8],
    [-150,34],[-92,30],[-34,34],[24,36],[83,31],[141,39],
    [-141,76],[-85,79],[-29,78],[28,79],[86,77],[142,78],
    [-100,111],[-40,111],[40,108],[100,108],
  ];
  for(const [i,[x,y]] of oreOffsets.entries())
    nodes.push({id:600+i,resource:"scrap",x:POINTS.scrap.x+x,y:POINTS.scrap.y+y,hp:4,maxHp:4,regrow:0});
  return nodes;
}
export const harvestRadius = (level: number) => [52, 70, 84, 98][level] ?? 98;
export const harvestInterval = (level: number) =>
  [0.31, 0.27, 0.23, 0.19][level] ?? 0.19;
export function regrowNodes(nodes: GatherNode[], dt: number) {
  for (const n of nodes)
    if (n.hp === 0) {
      n.regrow = Math.max(0, n.regrow - dt);
      if (n.regrow === 0) n.hp = n.maxHp;
    }
}
