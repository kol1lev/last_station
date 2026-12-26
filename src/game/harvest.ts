import { POINTS, RESOURCE_POCKETS } from "./layout.ts";
export type HarvestResource = "wood" | "coal";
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
  Math.max(820 + (i % 3) * 2, x + POINTS.wood.x),
  y + POINTS.wood.y + (i < 5 ? 30 : i < 10 ? 18 : 0),
]);
const quarry = quarryOffsets.map(([x, y], i) => [
  Math.min(792 - (i % 3) * 2, x + POINTS.coal.x),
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
export type GroundDrop = {
  id: number;
  resource: HarvestResource;
  x: number;
  y: number;
  count: number;
};
export const toolPrice = [9, 24, 54];
export function createNodes(): GatherNode[] {
  return (["wood", "coal"] as const).flatMap((resource, k) =>
    (k ? quarry : forest).map(([x, y], i) => ({
      id: k * 100 + i,
      resource,
      x,
      y,
      hp: k ? 4 : 3,
      maxHp: k ? 4 : 3,
      regrow: 0,
    })),
  );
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
