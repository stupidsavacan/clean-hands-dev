import type {Director,PlayerView} from '../ai.ts';
import {segmentClear,type Aabb} from '../sight.ts';
import {judgeKill,markDead} from '../kills.ts';
import {inside,type Position,type Rect} from '../world.ts';

export type WaterArea=Rect&{y?:number;dry?:Rect};
export type WaterPush={at:Position;landing:Position;radius:number};

export function waterAt(areas:readonly WaterArea[],p:Position){
 return areas.find(w=>w.y!==undefined&&p.y<=w.y&&inside(w,p.x,p.z)&&(!w.dry||!inside(w.dry,p.x,p.z)));
}

// A thrown object can clear a railing when the arc stays above its solid geometry.
export function waterThrow(areas:readonly WaterArea[],boxes:Aabb[],from:Position,overboard:Position):Position|undefined{
 const sea=areas.find(w=>w.y!==undefined&&waterAt([w],{...overboard,y:w.y}));
 if(!sea)return;
 const to={...overboard,y:sea.y!};
 const hand={...from,y:from.y+1.4},edge={x:from.x+(to.x-from.x)*.8,y:hand.y+.1,z:from.z+(to.z-from.z)*.8};
 if(segmentClear(boxes,hand,edge)&&segmentClear(boxes,edge,to))return to;
}

export function stepWaterPush(areas:readonly WaterArea[],spots:readonly WaterPush[],director:Director,p:PlayerView,heading:number){
 if(p.hidden||p.running)return false;
 for(const spot of spots){
  if(Math.abs(p.y-spot.at.y)>.3||!waterAt(areas,spot.landing))continue;
  const victim=director.npcs.find(n=>{
   if(!n.active||n.busy||Math.abs(n.pos.y-spot.at.y)>.3||Math.hypot(n.pos.x-spot.at.x,n.pos.z-spot.at.z)>spot.radius)return false;
   const dx=n.pos.x-p.x,dz=n.pos.z-p.z,d=Math.hypot(dx,dz);
   return d>.2&&d<1.45&&(dx*Math.sin(heading)+dz*Math.cos(heading))/d>.65
    &&Math.cos(n.heading-heading)>.45&&director.nav.clear(p,n.pos);
  });
  if(!victim)continue;
  const judgement=judgeKill(director,p,[],false,[victim.id],true);
  markDead(victim,'water_push',judgement);
  victim.bodyMode='hidden';
  for(const id of judgement.witnesses){const witness=director.npcs.find(n=>n.id===id);if(witness)director.accuse(witness,p);}
  return true;
 }
 return false;
}
