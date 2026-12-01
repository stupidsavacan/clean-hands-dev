// 2026-12-01 (ROADMAP2 "視認・聴覚・通報": 06-13, E02, D14). Where a listener thinks a sound came from.
// A sound heard in the open, on the same floor, is placed where it was. Through a wall or a floor the direction is kept
// but the distance is off: the estimate slides along the line from the listener, nearer or farther, by up to
// MAX_ERROR m, and the confidence drops with it. The slide is the same every time for the same listener and incident
// (no randomness between runs), so a replay or a test sees the same estimate.
// This only shapes what is remembered (Knowledge.estimatedOrigin, error, soundKind). Where people walk to is unchanged.
import {segmentClear,type Aabb} from './sight.ts';
import {floorOf,type Position} from './world.ts';

export type SoundKind='coin'|'device'|'impact'|'gunshot_small'|'gunshot_loud'|'noise';
export const MAX_ERROR=4;
/** Metres of error per metre of distance through a wall, the error a wall adds, and what a floor between adds. */
export const WALL_ERROR={perMetre:.12,base:.6,floor:1.5};

export type HeardSound={estimatedOrigin:Position;error:number;occluded:boolean;floors:number;confidence:number;soundKind:SoundKind};

const hash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};

/** What `listener` makes of a sound of `kind` at `origin`. `confidence` is the one used before (the clear case). */
export function hearSound(boxes:Aabb[],origin:Position,listener:Position,kind:SoundKind,confidence:number,key=''):HeardSound{
 const floors=Math.abs(floorOf(listener.y)-floorOf(origin.y));
 const occluded=!segmentClear(boxes,{...origin,y:origin.y+.3},{...listener,y:listener.y+1.6});
 const d=Math.hypot(origin.x-listener.x,origin.z-listener.z);
 let error=(occluded?WALL_ERROR.base+WALL_ERROR.perMetre*d:0)+floors*WALL_ERROR.floor;
 error=Math.min(MAX_ERROR,error);
 let at={...origin};
 if(error>0&&d>.01){
  // Nearer or farther along the line from the listener, never behind them.
  const sign=hash(key)%2?1:-1,slide=sign<0?Math.min(error,d*.5):error;
  const k=sign*slide/d;at={x:origin.x+(origin.x-listener.x)*k,y:origin.y,z:origin.z+(origin.z-listener.z)*k};
 }
 const round=(v:number)=>Math.round(v*1000)/1000;
 return {estimatedOrigin:error>0?{x:round(at.x),y:at.y,z:round(at.z)}:{...origin},error:round(error),occluded,floors,
  confidence:round(confidence*(1-error/(2*MAX_ERROR))),soundKind:kind};
}
