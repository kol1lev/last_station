/** Presentation-only phase III overview; uses wall/render time, never simulation age. */
type Point={x:number;y:number};
export type TourStop="train"|"sword"|"archers"|"mechanic"|"return";
type Stop={kind:TourStop;focus:Point;zoom:number;pan:number;hold:number};
export type TourFrame={kind:TourStop;center:Point;zoom:number;arrived:boolean};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const ease=(t:number)=>t*t*(3-2*t);
export class SiegeTour {
  private stops:Stop[]=[];
  private elapsed=0;
  private origin:Point={x:0,y:0};
  private reduced=false;
  get active(){return this.stops.length>0;}
  start(origin:Point,player:Point,train:Point,sword:Point,archers:Point,mechanic:Point,reduced=false){
    this.origin={...origin};this.elapsed=0;this.reduced=reduced;
    const pan=reduced?0:.75,hold=reduced?.9:1.05;
    this.stops=[
      {kind:"train",focus:train,zoom:1,pan,hold},
      {kind:"sword",focus:sword,zoom:.76,pan,hold},
      {kind:"archers",focus:archers,zoom:.76,pan,hold},
      {kind:"mechanic",focus:mechanic,zoom:.76,pan,hold},
      {kind:"return",focus:player,zoom:0,pan:reduced?0:.7,hold:.12},
    ];
  }
  cancel(){this.stops=[];this.elapsed=0;}
  advance(seconds:number,paused=false):TourFrame|undefined{
    if(!this.active)return;
    if(!paused)this.elapsed+=Math.min(.1,Math.max(0,Number.isFinite(seconds)?seconds:0));
    let remaining=this.elapsed,prior=this.origin,priorZoom=0;
    for(const stop of this.stops){
      if(remaining<stop.pan+stop.hold){
        const t=stop.pan===0?1:ease(Math.min(1,remaining/stop.pan));
        return {kind:stop.kind,center:{x:mix(prior.x,stop.focus.x,t),y:mix(prior.y,stop.focus.y,t)},zoom:mix(priorZoom,stop.zoom,t),arrived:remaining>=stop.pan};
      }
      remaining-=stop.pan+stop.hold;prior=stop.focus;priorZoom=stop.zoom;
    }
    this.cancel();return;
  }
}
