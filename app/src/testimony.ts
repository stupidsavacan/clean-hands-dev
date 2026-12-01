// 2026-12-01 (ROADMAP2 "視認・聴覚・通報": D08 D13 D14 E02, 06-08 06-11). One person's memory of incidents.
// Every way of learning something writes the same Knowledge (ai.ts): what (eventType), how (sense: seen, heard, told by
// radio, told face to face), from whom (sourceNpcId), which incident (incidentId), how sure (confidence) and when
// (observedAt). Two things learned about one incident are one memory (Npc.learn merges them; seeing beats hearing beats
// being told). The memory fades: freshness halves every HALF_LIFE seconds.
// The boundary of what is shared (06-11) stays as decided: a blown outfit is known to everyone (HD06, the Director's
// compromised set); everything else — where, who saw what, which incident — reaches only those who saw or heard it,
// or who were told by radio or in person.
import type {Knowledge,Npc} from './ai.ts';

export type Sense=NonNullable<Knowledge['sense']>;
export const HALF_LIFE=60;
/** A spot looked at for an incident is not looked at again for the same incident within this time (B13 / E05). */
export const CHECKED_SECONDS=60;
const RANK:Record<Sense,number>={sight:3,sound:2,told:1,radio:1};
export const senseRank=(s?:Sense)=>s?RANK[s]:0;

export function freshness(k:Knowledge,now:number,halfLife=HALF_LIFE){return Math.pow(.5,Math.max(0,now-k.observedAt)/halfLife);}

/** Fold `k` into `old` (same incident, same kind of event): the surer, the newer and the first-hand win. */
export function merge(old:Knowledge,k:Knowledge):Knowledge{
 const firstHand=senseRank(k.sense)>=senseRank(old.sense)?k:old,surer=k.confidence>=old.confidence?k:old;
 return {...old,...k,
  sense:firstHand.sense??old.sense??k.sense,
  confidence:Math.max(old.confidence,k.confidence),
  observedAt:Math.max(old.observedAt,k.observedAt),
  estimatedOrigin:surer.estimatedOrigin??old.estimatedOrigin??k.estimatedOrigin,
  lastSeenPosition:k.lastSeenPosition??old.lastSeenPosition,
  identifiedDisguise:k.identifiedDisguise??old.identifiedDisguise,
  confirmedActor:k.confirmedActor||old.confirmedActor||undefined,
  sourceNpcId:firstHand===k?k.sourceNpcId:old.sourceNpcId??k.sourceNpcId,
  error:surer.error,soundKind:k.soundKind??old.soundKind,checkedAt:old.checkedAt??k.checkedAt};
}

/** What a person remembers, per incident, with how fresh it is (the debug view and the trace). */
export function recall(n:Pick<Npc,'knowledge'>,now:number){
 return n.knowledge.map(k=>({incidentId:k.incidentId,eventType:k.eventType,sense:k.sense??'',source:k.sourceNpcId??'',
  confidence:k.confidence,freshness:Math.round(freshness(k,now)*100)/100,checked:k.checkedAt!==undefined}));
}

/** The person has already looked at this spot for this incident, recently enough. */
export function alreadyChecked(n:Pick<Npc,'knowledge'>,incidentId:number|undefined,at:{x:number;y:number;z:number},now:number,seconds=CHECKED_SECONDS){
 if(incidentId===undefined)return false;
 return n.knowledge.some(k=>k.incidentId===incidentId&&k.checkedAt!==undefined&&now-k.checkedAt<seconds&&!!k.estimatedOrigin&&
  Math.hypot(k.estimatedOrigin.x-at.x,k.estimatedOrigin.z-at.z)<1.5&&Math.abs(k.estimatedOrigin.y-at.y)<1);
}
