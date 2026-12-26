/** Improvement pads have their own world coordinates, never the service circle. */
export const UPGRADE_PADS={
  axe:{dx:0,dy:-177,icon:"axe"},
  pick:{dx:125,dy:-110,icon:"pickaxe"},
  sword:{dx:78,dy:68,icon:"sword"},
  pack:{dx:56,dy:-80,icon:"backpack"},
  bottomless:{dx:120,dy:-50,icon:"backpack"},
  cookCart:{dx:76,dy:48,icon:"food-cart-icon"},
  archerTower:{dx:64,dy:26,icon:"bow"},
  archer:{dx:64,dy:26,icon:"bow"},
  stokerBoost:{dx:-96,dy:8,icon:"resource-coal"},
} as const;
export type Upgrade=keyof typeof UPGRADE_PADS;
export const isUpgrade=(key:string):key is Upgrade=>Object.hasOwn(UPGRADE_PADS,key);

export const isArchery=(key:string)=>key==="archerTower"||key==="archer";
