import assert from 'node:assert/strict';
import { SiegeTour } from '../src/game/siege-tour.ts';
const origin={x:0,y:0},player={x:100,y:100},train={x:330,y:210},sword={x:87,y:400},archers={x:110,y:150},mechanic={x:74,y:382};
for(const reduced of [false,true]){
 const t=new SiegeTour();t.start(origin,player,train,sword,archers,mechanic,reduced);
 const order=[],arrived=new Set();let elapsed=0,last;
 while(t.active&&elapsed<9){
   const frame=t.advance(1/60);elapsed+=1/60;if(!frame)break;
   if(order.at(-1)!==frame.kind)order.push(frame.kind);
   if(frame.arrived){arrived.add(frame.kind);const wanted={train,sword,archers,mechanic,return:player}[frame.kind];assert.deepEqual(frame.center,wanted);}
   if(!reduced&&elapsed<.5){const paused=t.advance(50,true);assert.deepEqual(paused,frame);}
   last=frame;
 }
 assert.deepEqual(order,['train','sword','archers','mechanic','return']);assert.equal(arrived.size,5);
 assert(!t.active);assert(Math.abs(elapsed-(reduced?3.72:8.02))<.06,`elapsed ${elapsed}`);assert.equal(last.zoom,0);
 t.start(origin,player,train,sword,archers,mechanic,reduced);t.cancel();assert.equal(t.advance(1),undefined);
 console.log('PASS siege tour',reduced?'reduced motion':'normal',elapsed.toFixed(2),'camera order, exact destinations, pause, cancel');
}
