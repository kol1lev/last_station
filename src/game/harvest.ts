import { POINTS, v4Points, RESOURCE_POCKETS, NEW_POCKETS, EXPANSION } from "./layout.ts";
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
  Math.max(820 + EXPANSION.x + (i % 3) * 2, x + v4Points.wood.x),
  y + v4Points.wood.y + (i < 5 ? 30 : i < 10 ? 18 : 0),
]);
const quarry = quarryOffsets.map(([x, y], i) => [
  Math.min(792 + EXPANSION.x - (i % 3) * 2, x + v4Points.coal.x),
  y + v4Points.coal.y,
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
 const central=v4Points[k];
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
  103:[1035,690],108:[1035,785],113:[1035,735],114:[990,790],
  118:[985,910],119:[1130,975],123:[1035,850],124:[980,740],407:[990,960],408:[990,845],
};
// Ground-footprint clearances against the connected road network. Apply after
// generation so moving a node cannot alter which stable IDs are deduplicated.
// Old health and resource piles follow their original IDs on restore.
const laneClearance:Record<number,[number,number]>={
  2:[1212,885],4:[1378,924],7:[1213,965],12:[1300,988],17:[1292,1082],
  21:[1197,1107],22:[1291,1117],28:[911,1158],30:[787,1180],31:[817,1162],
  35:[836,1252],36:[917,1222],37:[1653,1174],38:[1713,1151],42:[1693,1222],
  43:[1771,1244],44:[1806,1238],46:[1738,1303],100:[869,731],106:[923,793],
  108:[1035,781],112:[1047,839],114:[966,842],117:[1059,872],118:[1037,898],
  122:[1037,930],123:[1079,846],125:[519,834],126:[575,807],127:[645,840],
  130:[559,882],131:[637,880],135:[612,950],136:[677,932],142:[712,420],
  143:[778,442],146:[701,465],202:[1235,1167],203:[1295,1169],204:[1355,1165],
  205:[1387,1161],212:[951,1125],214:[948,1276],221:[1875,1251],223:[1720,1335],
  241:[444.5,1266.5],242:[499.5,1268.5],254:[2229.5,1249.5],256:[1997.5,1304.5],257:[2068.5,1286.5],
  258:[2111.5,1276.5],284:[1581.5,1387.5],407:[962,1012],408:[930,849],411:[469,878],
  414:[724,966],416:[648,781],423:[699,533],428:[347.5,433.5],433:[268.5,454.5],
  434:[339.5,468.5],440:[299.5,550.5],446:[327.5,589.5],447:[402.5,586.5],453:[524.5,748.5],
  469:[410.5,948.5],487:[378.5,274.5],488:[449.5,284.5],492:[343.5,323.5],493:[414.5,337.5],
  600:[1680,610],601:[1751,598],604:[1702,636],605:[1773,626],606:[1809,639],
  607:[1881,619],608:[1940,628],611:[1734,686],615:[1983,683],617:[1749,719],
  618:[1825,714],623:[1842,751],
};
// Relocate complete ground footprints away from the compact defensive ring,
// real building foundations and unlike biomes. Apply after stable legacy
// deduplication; save health and ground piles always follow their IDs.
const biomeClearance:Record<number,[number,number]>={
  0:[1160,1022],1:[1194,1022],2:[1208,991],3:[1318,1023],4:[1378,1034],
  5:[1164,1065],6:[1195,1054],7:[1225,1163],8:[1304,1061],9:[1378,1068],
  10:[1162,1098],11:[1222,1104],12:[1300,1098],13:[1351,1087],14:[1372,1112],
  15:[1160,1159],16:[1193,1160],17:[1292,1192],18:[1318,1165],19:[1379,1164],
  20:[1164,1210],21:[1197,1217],22:[1267,1215],23:[1317,1246],24:[1392,1212],
  100:[714,731],101:[790,704],102:[851,714],103:[904,666],104:[975,721],
  105:[724,764],106:[768,793],107:[855,760],108:[880,781],109:[977,759],
  110:[800,789],111:[788,819],112:[892,839],113:[912,783],114:[811,842],
  115:[768,886],116:[800,877],117:[904,872],118:[882,898],119:[955,955],
  120:[733,842],121:[794,924],122:[882,930],123:[924,846],124:[825,740],
  145:[635,445],147:[773,480],148:[818,478],200:[1156,1282],201:[1189,1281],
  202:[1235,1277],203:[1295,1279],204:[1347,1259],205:[1375,1243],206:[1438,1207],
  207:[1405,1113],208:[1437,1099],216:[836,1103],224:[1724,1153],400:[703,670],
  401:[694,702],402:[759,761],403:[737,875],404:[749,919],405:[759,952],
  406:[844,952],407:[811,952],408:[775,849],412:[719,807],413:[721,903],
  418:[636,479],422:[865,480],423:[671,477],600:[1704,642],602:[1956,656],
  603:[2022,618],604:[1706,748],610:[1704,674],
  217:[1600,1152],
  220:[1857,1153],
  38:[1691,1153],
  601:[1741,618],
  606:[1803,643],
  614:[1959,705],
  607:[1807,675],
  620:[1922,731],
  619:[1810,743],
  613:[1794,706],
  612:[1776,666],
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
  for(const node of nodes){const moved=biomeClearance[node.id]??laneClearance[node.id];if(moved){[node.x,node.y]=moved;}}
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
