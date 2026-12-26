import type {Shift} from './model.ts';import {sites,type Place} from './core.ts';
export function targetFor(m:Shift):Place{
 if(!m.fixed)return m.bag.wood<2?'wood':m.bag.scrap<1?'scrap':'stove';
 if(!m.fuelled||m.heat<34)return m.bag.coal>0?'stove':'coal';
 if(m.phase===1)return 'hall';
 if(!m.crew.some(w=>w.job==='stoker')&&m.coins>=15)return 'stove';
 if(m.crew.length===0)return m.coins>=10?'store':'hall';
 if(m.crew.length<2)return m.coins>=10?'store':'hall';
 if(m.served>=14)return 'train';return 'hall';
}
export function stopLabel(place:Place){return sites.find(s=>s.id===place)!.name}
