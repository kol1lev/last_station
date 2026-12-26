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
const forest = [
  [354, 437],
  [314, 431],
  [394, 428],
  [310, 482],
  [350, 487],
  [442, 485],
  [269, 476],
];
const quarry = [
  [184, 205],
  [159, 171],
  [214, 173],
  [133, 215],
  [244, 202],
  [145, 250],
  [238, 258],
];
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
