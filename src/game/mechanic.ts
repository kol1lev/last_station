import { POINTS } from "./layout.ts";
import { fortById } from "./perimeter.ts";
import {structureId,structurePoint,PLATFORM_ATTACK_POINT} from "./structures.ts";
import type { MechanicTask } from "./crew.ts";
/** Approach from the protected side of a barrier; the central repair is at the
 * actual station, not at the distant command building used by the player. */
export function mechanicWorkPoint(task:Pick<MechanicTask,"site"|"key">) {
  const s=fortById(task.site);
  if(s){
    const inside=s.side==="north"||s.side==="west"?44:-44;
    return {x:s.x+(s.axis==="y"?inside:0),y:s.y+(s.axis==="x"?inside:0)};
  }
  if(task.key==="rebuild"&&structureId(task.site)){
    const p=structurePoint(task.site);return {x:p.x+36,y:p.y+28};
  }
  return task.key==="repair"
    ? {x:POINTS.train.x-34,y:POINTS.train.y+20}
    : {x:PLATFORM_ATTACK_POINT.x-52,y:PLATFORM_ATTACK_POINT.y+6};
}
