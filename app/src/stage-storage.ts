// 2026-12-01 round 2, HD19 (hitman-decisions.json): where security takes what it collects. Each stage names, in its map
// data, a place for things picked up off the floor (itemStorage: HD18, lost-property.ts) and a place for bodies
// (bodyStorage: HD17, body-recovery.ts). The club and the test stage have both; the frozen hotel and party have none,
// so nothing is carried there. Both are points on a floor a guard can walk to (tests/body-recovery.test.ts checks it).
import {plateY,type Level,type Position} from './world.ts';

export type StoragePoint={id:string;label:string;x:number;z:number;floor:number;marker?:{x:number;z:number;heading?:number}};
export type StageStorage={itemStorage?:StoragePoint;bodyStorage?:StoragePoint};
export type StoragePlace=Position&{id:string;label:string;marker?:StoragePoint['marker']};

/** The stage's storage places as positions (undefined where the stage names none). */
export function stageStorage(level:Level&StageStorage):{item?:StoragePlace;body?:StoragePlace}{
 const at=(s?:StoragePoint)=>s&&{id:s.id,label:s.label,x:s.x,y:plateY(level,s.floor),z:s.z,marker:s.marker};
 return {item:at(level.itemStorage),body:at(level.bodyStorage)};
}
