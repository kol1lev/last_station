import { B } from "./balance.ts";
import type { Place, Source } from "./core.ts";
export type Resource = Source | "coin";
export type Transfer = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  resource: Resource;
  particles?:number;
  seq: number;
  age: number;
};
export type MoneyCost = { wood: number; scrap: number; coins: number; coal?:number };
export const PAYMENT_KEYS=["wood","scrap","coal","coins"] as const;
export type PaymentKey=typeof PAYMENT_KEYS[number];
export const costAmount=(cost:MoneyCost,key:PaymentKey)=>cost[key]??0;
export type Construction = {
  key: string;
  site: Place;
  label: string;
  progress: number;
  total: number;
  remaining: MoneyCost;
  /** Mechanic-created orders need explicit player approval before personal payment. */
  playerApproved?: boolean;
  /** Auto-approved train repairs continue only on their exact occupied pad. */
  padOnly?:boolean;
};
export type Passenger = {
  id: number;
  x: number;
  y: number;
  state: "arrive" | "wait" | "leave";
  leaveStep?:number;
  arrivalStep?:number;
  arrivalDelay?:number;
  approachStep?:number;
  approachSlot?:number;
};
export function walkPassenger(p: Passenger, x: number, y: number, dt: number) {
  const dx = x - p.x,
    dy = y - p.y,
    d = Math.hypot(dx, dy),
    step = B.passengerSpeed * dt;
  if (d <= step) {
    p.x = x;
    p.y = y;
    return true;
  }
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  return false;
}
export const bill = (coins: number, wood = 0, scrap = 0): MoneyCost => ({
  wood,
  scrap,
  coins,
});
export const units = (c: MoneyCost) => c.wood + c.scrap + c.coins+(c.coal??0);
