/** Twenty deterministic remote entries in the original fort-sector order.
 * All birth points are in open snow outside resource shells, road/rail and
 * structures. Longer west/south approaches follow open ground waypoints;
 * the original local barrier/structure AI starts only after the last point.
 * Route index 0 is the birth point, 1+ is the next physical waypoint. */
export const ENEMY_ENTRY_ROUTES=[
  [[1205,140]],
  [[950,230]],
  [[1820,395]],
  [[1990,1075]],
  [[1265,170]],
  [[560,650],[700,540],[820,540],[1030,640],[1075,745],[1065,770]],
  [[1955,890]],
  [[1055,1370]],
  [[1100,215]],
  [[335,1040],[580,1080],[600,1290],[660,1350],[870,1370],[1030,1340],[1070,1040],[1065,856]],
  [[1865,350]],
  [[1990,1020],[1740,1050]],
  [[1430,230]],
  [[550,630]],
  [[2015,845]],
  [[935,1385],[1030,1330],[1055,1100]],
  [[1175,200]],
  [[1070,1535]],
  [[1340,140]],
  [[2075,1000]],
] as const;
export const enemyEntryRoute=(id:number)=>ENEMY_ENTRY_ROUTES[id%ENEMY_ENTRY_ROUTES.length];
export function validEnemyEntryStep(id:number,step:unknown):step is number{
  return Number.isSafeInteger(id)&&id>=0&&typeof step==="number"&&Number.isInteger(step)&&step>=1&&step<enemyEntryRoute(id).length;
}
