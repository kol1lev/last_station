/** One continuous yard; central work sites stay close while trails lead to reserve resource pockets. */
export const WORLD = {
  width: 1840,
  height: 1160,
  left: 43,
  right: 1797,
  top: 90,
  bottom: 1117,
  revision: 3,
} as const;
export const SPAWN = { x: 920, y: 580 } as const;
export const POINTS = {
  coal: { x: 675, y: 575 },
  wood: { x: 920, y: 745 },
  scrap: { x: 1210, y: 575 },
  stove: { x: 1055, y: 540 },
  hall: { x: 920, y: 452 },
  workshop: { x: 665, y: 795 },
  store: { x: 1250, y: 825 },
  canteen: { x: 1215, y: 375 },
  defense: { x: 1450, y: 695 },
  train: { x: 1280, y: 290 },
  siding: { x: 410, y: 350 },
  yardCart: { x: 630, y: 310 },
} as const;
// Stable IDs in the original centre do not change as the map grows.
export const RESOURCE_POCKETS = {
  wood: [
    { x: 480, y: 950 },
    { x: 1390, y: 980 },
  ],
  coal: [
    { x: 260, y: 640 },
    { x: 405, y: 190 },
  ],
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
    from === 2 && !atBuilding ? x + 200 : x + POINTS[key].x - old[key].x;
  const ty =
    from === 2 && !atBuilding ? y + 130 : y + POINTS[key].y - old[key].y;
  return {
    x: Math.max(WORLD.left, Math.min(WORLD.right, tx)),
    y: Math.max(WORLD.top, Math.min(WORLD.bottom, ty)),
  };
}
