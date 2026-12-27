import {hire} from "../src/game/crew.ts";
// Only an existing crew building can take damage. Keep unrelated workers
// off duty in a fixture that measures exact repair costs and time.
export function ownWorkplace(m,id){
 const job={canteen:"cook",store:"porter",workshop:"mechanic"}[id];
 if(job&&!m.crew.some(w=>w.job===job))m.crew.push(Object.assign(hire(job),{x:2200,y:1400,wait:1000}));
}
