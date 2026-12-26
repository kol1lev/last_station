/** Improvement pads have their own world coordinates, never the service circle. */
export const UPGRADE_PADS={
  axe:{dx:0,dy:-177,icon:"axe"},
  pick:{dx:125,dy:-110,icon:"pickaxe"},
  sword:{dx:50,dy:60,icon:"sword"},
  pack:{dx:-76,dy:30,icon:"backpack"},
  bottomless:{dx:-76,dy:30,icon:"backpack"},
  cookCart:{dx:76,dy:48,icon:"food-cart-icon"},
  archerTower:{dx:10,dy:54,icon:"bow"},
  archer:{dx:10,dy:54,icon:"bow"},
  stokerBoost:{dx:-96,dy:8,icon:"resource-coal"},
} as const;
export type Upgrade=keyof typeof UPGRADE_PADS;
export const isUpgrade=(key:string):key is Upgrade=>Object.hasOwn(UPGRADE_PADS,key);

export const isArchery=(key:string)=>key==="archerTower"||key==="archer";

/** Only these already-chosen actions can renew on the same occupied tile. */
export const repeatPadAction=(key:string)=>["axe","pick","sword","pack","archer","repair","patch","rebuild"].includes(key);
export const needsLongHold=(key:string)=>isUpgrade(key)||key==="repair"||key==="dispatch";
export const manualPadAction=(key:string)=>key==="board"||key==="depart";
