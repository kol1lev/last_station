/** Improvement pads have their own world coordinates, never the service circle. */
export const UPGRADE_PADS={
  axe:{dx:-180,dy:-38,icon:"axe"},
  pick:{dx:125,dy:-110,icon:"pickaxe"},
  sword:{dx:78,dy:68,icon:"sword"},
  pack:{dx:-105,dy:65,icon:"backpack"},
  bottomless:{dx:-162,dy:65,icon:"backpack"},
} as const;
export type Upgrade=keyof typeof UPGRADE_PADS;
export const isUpgrade=(key:string):key is Upgrade=>Object.hasOwn(UPGRADE_PADS,key);
