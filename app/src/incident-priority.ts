// 2026-12-01 round 2, HD22 (hitman-decisions.json): which incident wins, and how what is told travels.
// HITMAN gives no table (investigation/hitman-research-20261201.md section 5), so the order is the one decided:
// a dead body outweighs a weapon or a gunshot, which outweigh a device or a noise. A person out cold and a report of
// the intruder sit with the weapon. A guard takes the heavier incident: one already on a job is not drawn off it by a
// lighter one (a coin does not pull a guard off a gun he is fetching), and may be called off a lighter job for a
// heavier one (the backup for a dead body may come off a gun). Equal weights keep the job held (E07).
// Memory comes two ways (HD22): seen (at once, kept) and told. What a colleague passes on by radio about an incident
// reaches the listener rules.incidents.toldDelaySeconds later (HITMAN's shared knowledge is only refreshed now and
// then), and what was only told is forgotten after toldForgetSeconds. A guard's call naming the intruder is the alarm
// (HD06) and is not delayed; a bystander's word already arrives only when they reach a guard.
import type {Director,Knowledge,Npc,Rules} from './ai.ts';
import type {IncidentBoard} from './incident-board.ts';
import type {IncidentKind} from './incidents.ts';
import {incidentRules} from './incident-rules.ts';
import type {Position} from './world.ts';

export const INCIDENT_WEIGHT={deadBody:3,unconscious:2,weapon:2,gunshot:2,report:2,equipment:1,cleaning:1,noise:1} as const;

/** HD22: how heavy an incident is (body incidents name the life in their subject: "<id>:dead" or "<id>:unconscious"). */
export function incidentWeight(kind:IncidentKind,subject?:string):number{
 switch(kind){
  case 'body':return subject?.endsWith(':unconscious')?INCIDENT_WEIGHT.unconscious:INCIDENT_WEIGHT.deadBody;
  case 'weapon':return INCIDENT_WEIGHT.weapon;
  case 'gunshot':return INCIDENT_WEIGHT.gunshot;
  case 'report':return INCIDENT_WEIGHT.report;
  case 'equipment':return INCIDENT_WEIGHT.equipment;
  case 'cleaning':return INCIDENT_WEIGHT.cleaning;
  default:return INCIDENT_WEIGHT.noise;
 }
}
/** The weight of the job this person holds (0 with none). */
export function heldWeight(board:IncidentBoard,actor:string){const r=board.jobOf(actor);return r?incidentWeight(r.kind,r.subject):0;}
/** HD22: free for this incident, or the job held is lighter than it. */
export function mayTake(board:IncidentBoard,actor:string,incidentId?:number){
 if(board.free(actor,incidentId))return true;
 const r=incidentId===undefined?undefined:board.get(incidentId);
 return !!r&&incidentWeight(r.kind,r.subject)>heldWeight(board,actor);
}
/** HD22: on a job at least as heavy as an incident of this kind: it does not draw them off. */
export function heldOver(board:IncidentBoard,actor:string,kind:IncidentKind,subject?:string){
 return !!board.jobOf(actor)&&heldWeight(board,actor)>=incidentWeight(kind,subject);
}

export type ToldLate={at:Position;k:Knowledge;due:number};
/** HD22: a radio relay about an incident waits toldDelaySeconds before the listener knows (and acts on) it. */
export function holdTold(n:Npc,point:Position,rules:Rules,k:Knowledge){
 const delay=incidentRules(rules.incidents).toldDelaySeconds;
 if(delay<=0||k.sense!=='radio'||k.confirmedActor||k.incidentId===undefined)return false;
 n.toldLate.push({at:{...point},k:{...k},due:n.now+delay});
 return true;
}
/** Each step: what is due arrives (as if called now), and what was only told and is old is forgotten. */
export function tellLate(d:Director){
 const r=incidentRules(d.rules.incidents);
 for(const n of d.npcs){
  if(n.toldLate.length){
   const due=n.toldLate.filter(t=>t.due<=d.time);
   if(due.length){n.toldLate.splice(0,n.toldLate.length,...n.toldLate.filter(t=>t.due>d.time));n.now=d.time;
    for(const t of due)if(n.active)n.radio(t.at,d.rules,{...t.k,observedAt:d.time},true);}
  }
  if(r.toldForgetSeconds<Infinity)forgetTold(n,d.time,r.toldForgetSeconds);
 }
}
/** HD22: memories only told (radio, in person) and older than `seconds` are dropped; what was seen or heard stays. */
export function forgetTold(n:Pick<Npc,'knowledge'>,now:number,seconds:number){
 for(let i=n.knowledge.length-1;i>=0;i--){const k=n.knowledge[i];if((k.sense==='radio'||k.sense==='told')&&now-k.observedAt>seconds)n.knowledge.splice(i,1);}
}
