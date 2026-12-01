import type {DoorSystem} from '../doors.ts';
import type {HideDef} from '../m3.ts';
import type {NavGrid} from '../nav.ts';
import type {Traversal} from '../party/traversal.ts';
import type {Position} from '../world.ts';

export type PlayerCover={id:string;at:Position;heading:number};

export function coverAt(points:readonly PlayerCover[],nav:NavGrid,p:Position){
 return points.find(({at})=>Math.hypot(p.x-at.x,p.z-at.z)<.65&&Math.abs(p.y-at.y)<.25&&nav.clear(p,at));
}

export function stageHides(hides:readonly HideDef[]){
 return hides.map(h=>h.capacity===2?h:{...h,capacity:2});
}

export function traversalAvailable(link:Traversal,p:Position,doors:DoorSystem){
 // Next to the sash E opens/closes it. A marked point a step back starts the traversal.
 return !link.door||doors.isOpen(link.door)&&doors.near(p)?.def.id!==link.door;
}
