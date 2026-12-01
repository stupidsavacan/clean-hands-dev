import {smooth} from './locomotion.ts';
import {sampleTraversal,type Traversal,type TraversalFrame} from './party/traversal.ts';
import type {DoorDef} from './doors.ts';
import type {Plate,Position} from './world.ts';

type Side=1|-1;
export type TraversalSupport={point:Position;depth:number};
export type ContactFrame=TraversalFrame&{tuck?:number};

export function traversalSupport(link:Traversal,doors:readonly DoorDef[],floors:readonly Plate[]):TraversalSupport|undefined{
 if(link.kind==='window'&&'door' in link){
  const d=doors.find(d=>d.id===link.door);
  if(d)return {point:{x:d.x,y:d.y,z:d.z},depth:Math.min(d.w,d.d)};
 }
 if(link.kind==='ledge'&&link.end.y>link.start.y){
  const {start,end}=link,dx=end.x-start.x,dz=end.z-start.z;
  for(const plate of floors){
   if(!plate.ground||Math.abs(plate.y-end.y)>.05)continue;
   for(const r of plate.areas){
    if(end.x<r.minX||end.x>r.maxX||end.z<r.minZ||end.z>r.maxZ)continue;
    const tx=dx===0?0:((dx>0?r.minX:r.maxX)-start.x)/dx;
    const tz=dz===0?0:((dz>0?r.minZ:r.maxZ)-start.z)/dz;
    const t=Math.max(tx,tz);
    if(t>0&&t<1)return {point:{x:start.x+dx*t,y:plate.y,z:start.z+dz*t},depth:0};
   }
  }
 }
}

/** On authored windows and raised ledges, use the opening and the top of the landing as fixed supports. */
export function sampleContactTraversal(link:Traversal,reverse:boolean,progress:number,support?:TraversalSupport):ContactFrame{
 const frame=sampleTraversal(link,reverse,progress);
 if(!support)return frame;
 const window=link.kind==='window';
 const u=window?progress:reverse?1-progress:progress;
 const heading=window?frame.heading:Math.atan2(link.end.x-link.start.x,link.end.z-link.start.z);
 const {point,depth}=support,sin=Math.sin(heading),cos=Math.cos(heading);
 const at=(side:Side,spread:number,height:number,forward:number):Position=>({
  x:point.x+side*spread*cos+forward*sin,y:point.y+height,z:point.z-side*spread*sin+forward*cos,
 });
 const hands=smooth(.05,.19,u)*(1-smooth(window?.27:.39,window?.45:.56,u));
 const feet=smooth(window?.28:.43,window?.41:.57,u)*(1-smooth(window?.57:.69,window?.72:.93,u));
 const tuck=smooth(.04,.24,u)*(1-smooth(window?.73:.68,.96,u));
 return {...frame,heading,weight:tuck,hands,feet,tuck,
  hand:side=>at(side,.27,.025,-depth/2),
  foot:side=>at(side,.13,.075,window?side*.07:.19+side*.07),
 };
}
