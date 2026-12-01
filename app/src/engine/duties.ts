// 2026-12-01 (round 2, crowd: HD21): an outfit's work, as the stage's data (script data `duties`).
//  - blend: blend-in spots, per outfit (the BLEND_ format of detection.ts: id, label, disguises, action, x, z, floor,
//    heading). Doing the job there hides the agent from suspicion, and face-knowers must come close (ai.ts).
//  - acts:  hold-E spots that count as tampering for everyone except the outfits named here. A technician may rig the
//    lights in front of people, a bartender may put something in a drink: {"drop_lights": ["technician"]}.
// HITMAN: blending fails while security is searching (and right after an explosion or a shot). Here a spot cannot be
// used, and the agent stops blending, while the VIP's search is on (HD16: every guard sees through every outfit) or a
// guard is searching, chasing or fighting. The acts stay legal by outfit then: a blown outfit is the guards' business.
import type {Director} from '../ai.ts';
import type {BlendSpot} from '../detection.ts';

export type DutyData={blend?:BlendSpot[];acts?:Record<string,string[]>};
/** Guard states that mean "security is searching". */
export const SEARCH_STATES=['search','alert','combat'];

/** May this outfit do this hold-E act in view (not tampering)? Acts not in the table are tampering if the map says so. */
export function publicAct(duties:DutyData|undefined,act:string,disguise:string){return !!duties?.acts?.[act]?.includes(disguise);}
/** Security is searching now: the VIP rules' search is on, or a guard on their feet is searching, chasing or fighting. */
export function searching(director:Director,vipSearch=false){
 return vipSearch||director.npcs.some(n=>n.guard&&n.active&&SEARCH_STATES.includes(n.state));
}
/** The blend spots of the stage's duties that are not in the detection data already (by id). */
export function dutyBlend(duties:DutyData|undefined,existing:readonly BlendSpot[]){
 const ids=new Set(existing.map(b=>b.id));
 return (duties?.blend??[]).filter(b=>!ids.has(b.id));
}
/** The detection data with the stage's duty blend spots added (engine/game.ts builds the detection system from it). */
export function withDutyBlend<D extends {blend:BlendSpot[]}>(data:D,spots:readonly BlendSpot[]|undefined):D{
 const extra=dutyBlend({blend:[...spots??[]]},data.blend);
 return extra.length?{...data,blend:[...data.blend,...extra]}:data;
}
