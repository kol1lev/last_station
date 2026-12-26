/** Presentation-only, one transient visual cue per real forward transition.
 * The simulation owns the phase; this class never advances it or changes saves. */
export const CUE_DEVELOPMENT_SEC=4.8,CUE_SIEGE_SEC=2.4;
export type PhaseCueKind="development"|"siege";
export type PhaseCueFrame={kind?:PhaseCueKind;elapsed:number;strength:number;reveal:number};
const smooth=(v:number)=>{const x=Math.max(0,Math.min(1,v));return x*x*(3-2*x);};
const idle:PhaseCueFrame={elapsed:0,strength:0,reveal:1};
export class PhaseCue {
  private phase=1;
  private kind?:PhaseCueKind;
  private since=0;
  reset(phase:number){this.phase=phase;this.kind=undefined;this.since=0;}
  update(phase:number,age:number,blocked=false):PhaseCueFrame{
    if(phase!==this.phase){
      const forward=phase>this.phase;this.phase=phase;
      this.kind=!blocked&&forward?(phase===2?"development":phase===3?"siege":undefined):undefined;
      this.since=age;
    }
    // Pause and end screens cancel a short cue rather than replaying it.
    if(blocked){this.kind=undefined;return idle;}
    const kind=this.kind;if(!kind)return idle;
    const elapsed=Math.max(0,age-this.since),duration=kind==="siege"?CUE_SIEGE_SEC:CUE_DEVELOPMENT_SEC;
    if(elapsed>=duration){this.kind=undefined;return idle;}
    return {kind,elapsed,strength:smooth(elapsed/.22)*smooth((duration-elapsed)/.65),reveal:smooth(elapsed/.8)};
  }
}
