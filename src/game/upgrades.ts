import { POINTS } from "./layout.ts";
/** Improvement pads have their own world coordinates, never the service circle. */
export const UPGRADE_PADS={
  axe:{dx:1368-POINTS.wood.x,dy:939-POINTS.wood.y,icon:"axe"},
  pick:{dx:1690-POINTS.coal.x,dy:845-POINTS.coal.y,icon:"pickaxe"},
  sword:{dx:50,dy:60,icon:"sword"},
  pack:{dx:1166-POINTS.hall.x,dy:635-POINTS.hall.y,icon:"backpack"},
  bottomless:{dx:1166-POINTS.hall.x,dy:635-POINTS.hall.y,icon:"backpack"},
  cookCart:{dx:50,dy:80,icon:"food-cart-icon"},
  archerTower:{dx:-15,dy:54,icon:"bow"},
  archer:{dx:-15,dy:54,icon:"bow"},
  stokerBoost:{dx:1324-POINTS.stove.x,dy:895-POINTS.stove.y,icon:"resource-coal"},
} as const;
/** A second entrance to the shared coal:pick upgrade, on the empty upper quarry rim. */
export const COAL_PICK_PAD={x:960,y:622} as const;
/** Local purchase apron offsets remain stable by logical site/key; each sits
 * clear of the actual structure and its adjoining walkway. */
export const SERVICE_PAD_OFFSETS:Partial<Record<string,{dx:number;dy:number}>>={
  hall:{dx:-50,dy:70},
  siding:{dx:80,dy:-10},
  stove:{dx:1426-POINTS.stove.x,dy:846-POINTS.stove.y},
  workshop:{dx:65,dy:-50},
  store:{dx:78,dy:-47},
  canteen:{dx:30,dy:33},
  yardCart:{dx:-30,dy:18},
};
export type Upgrade=keyof typeof UPGRADE_PADS;
export const isUpgrade=(key:string):key is Upgrade=>Object.hasOwn(UPGRADE_PADS,key);

export const isArchery=(key:string)=>key==="archerTower"||key==="archer";

/** Only these already-chosen actions can renew on the same occupied tile. */
export const repeatPadAction=(key:string)=>["axe","pick","sword","pack","archer","repair","patch","rebuild"].includes(key);
export const needsLongHold=(key:string)=>isUpgrade(key)||key==="repair"||key==="dispatch";
export const manualPadAction=(key:string)=>key==="board"||key==="depart";
