/** The whole enlarged yard is available from the start; individual buildings unlock by progress. */
export const WORLD = {
  width: 1440,
  height: 900,
  left: 43,
  right: 1397,
  top: 90,
  bottom: 857,
  revision: 2,
} as const;
export const SPAWN = { x: 720, y: 450 } as const;
export const POINTS = {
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
export function migratePosition(x: number, y: number) {
  const key = (Object.keys(oldPoints) as (keyof typeof oldPoints)[]).sort(
    (a, b) =>
      Math.hypot(x - oldPoints[a].x, y - oldPoints[a].y) -
      Math.hypot(x - oldPoints[b].x, y - oldPoints[b].y),
  )[0];
  return {
    x: Math.max(
      WORLD.left,
      Math.min(WORLD.right, x + POINTS[key].x - oldPoints[key].x),
    ),
    y: Math.max(
      WORLD.top,
      Math.min(WORLD.bottom, y + POINTS[key].y - oldPoints[key].y),
    ),
  };
}
