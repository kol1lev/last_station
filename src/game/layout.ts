/** One continuous yard; central work sites stay close while trails lead to reserve resource pockets. */
export const WORLD = {
  width: 2520,
  height: 1640,
  left: 43,
  right: 2477,
  top: 90,
  bottom: 1597,
  revision: 6,
} as const;
export const EXPANSION = { x:340,y:240 } as const;
export const SPAWN = { x:1260,y:820 } as const;
export const v3Points = {
  coal: { x:675,y:575 },wood:{x:920,y:745},scrap:{x:1210,y:575},
  stove:{x:1055,y:540},hall:{x:920,y:452},workshop:{x:665,y:795},
  store:{x:1250,y:825},canteen:{x:1215,y:375},defense:{x:1450,y:695},
  train:{x:1280,y:290},siding:{x:410,y:350},yardCart:{x:630,y:310},
} as const;
const expanded=(x:number,y:number)=>({x:x+EXPANSION.x,y:y+EXPANSION.y});
export const v4Points = Object.fromEntries(Object.entries(v3Points).map(([k,p])=>[k,expanded(p.x,p.y)])) as Record<keyof typeof v3Points,{x:number;y:number}>;
export const ARCHER_TOWER={x:1135,y:609} as const;
export const MINE = {x:1850,y:640,portalY:565} as const;
export const POINTS = {...v4Points,stove:{x:1367,y:795},workshop:{x:1005,y:1049},wood:{x:1260,y:1095},coal:{x:860,y:815},scrap:{x:MINE.x,y:MINE.y}};
/** Baked stone top faces. The terrain generator and live highlights share
 * these exact projected diamonds; approach points are intentionally separate. */
export const GROUND_FOUNDATIONS=[
  ["stove",-14,70,30],["hall",-17,107,40],["workshop",-15,76,30],
  ["store",-15,82,35],["canteen",-21,80,30],
] as const;
export type ServiceSite="hall"|"stove";
export const SERVICE_APPROACHES={
  hall:{x:POINTS.hall.x,y:POINTS.hall.y+34},
  stove:{x:POINTS.stove.x-8,y:POINTS.stove.y+24},
} as const;

/** Physical pedestrian route from the receiving apron up the east flank
 * to the elevated railway platform. Keep aligned with the baked road. */
/** New guests appear at the west gate, take the open road into the yard,
 * turn smoothly at the central intersection and approach the queue. */
export const PASSENGER_ARRIVAL=[
 {x:1107,y:784.3},{x:1170,y:799},
 {x:1233,y:813},{x:1251,y:813},{x:1260,y:804},
 {x:1260,y:770},{x:1260,y:735},
] as const;
export const PASSENGER_EXIT=[
 {x:1358,y:703},{x:1378,y:704},{x:1383,y:688},
 {x:1383,y:632},{x:1383,y:564},{x:1368,y:537},
] as const;

// Stable IDs in the original centre do not change as the map grows.
export const RESOURCE_POCKETS = {
  wood: [
    expanded(480,950),
    expanded(1390,980),
  ],
  coal: [
    expanded(260,640),
    expanded(405,190),
  ],
} as const;
export const NEW_POCKETS = {
  wood:[{x:370,y:1230},{x:2080,y:1320},{x:1440,y:1420}],
  coal:[{x:300,y:500},{x:430,y:865},{x:430,y:250}],
} as const;
export const previousPoints = {
  coal: { x: 475, y: 445 },
  wood: { x: 720, y: 615 },
  scrap: { x: 965, y: 445 },
  stove: { x: 720, y: 390 },
  hall: { x: 720, y: 322 },
  workshop: { x: 465, y: 665 },
  store: { x: 970, y: 660 },
  canteen: { x: 970, y: 245 },
  defense: { x: 1150, y: 560 },
  train: { x: 1040, y: 160 },
  siding: { x: 210, y: 220 },
  yardCart: { x: 430, y: 180 },
} as const;
export const oldPoints = {
  coal: { x: 184, y: 205 },
  wood: { x: 354, y: 456 },
  scrap: { x: 755, y: 393 },
  stove: { x: 433, y: 283 },
  hall: { x: 588, y: 210 },
  workshop: { x: 181, y: 355 },
  store: { x: 584, y: 461 },
  canteen: { x: 776, y: 243 },
  defense: { x: 877, y: 461 },
  train: { x: 801, y: 129 },
  siding: { x: 87, y: 132 },
  yardCart: { x: 320, y: 129 },
} as const;
export function migratePosition(x: number, y: number, from: number = 1) {
  if(from>=4)return {x:Math.max(WORLD.left,Math.min(WORLD.right,x)),y:Math.max(WORLD.top,Math.min(WORLD.bottom,y))};
  if(from===3)return { x:Math.max(WORLD.left,Math.min(WORLD.right,x+EXPANSION.x)), y:Math.max(WORLD.top,Math.min(WORLD.bottom,y+EXPANSION.y)) };
  const old = from === 2 ? previousPoints : oldPoints;
  const key = (Object.keys(old) as (keyof typeof oldPoints)[]).sort(
    (a, b) =>
      Math.hypot(x - old[a].x, y - old[a].y) -
      Math.hypot(x - old[b].x, y - old[b].y),
  )[0];
  // For the immediately previous large yard, translate the general terrain.
  // A person standing on an old building pad follows that building to its new position.
  const atBuilding = Math.hypot(x - old[key].x, y - old[key].y) < 72;
  const tx =
    from === 2 && !atBuilding ? x + 200 + EXPANSION.x : x + POINTS[key].x - old[key].x;
  const ty =
    from === 2 && !atBuilding ? y + 130 + EXPANSION.y : y + POINTS[key].y - old[key].y;
  return {
    x: Math.max(WORLD.left, Math.min(WORLD.right, tx)),
    y: Math.max(WORLD.top, Math.min(WORLD.bottom, ty)),
  };
}
