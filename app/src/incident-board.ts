// 2026-12-01 (ROADMAP2 "事件の担当・引き継ぎ": A11 B05 B13 E04 E05 E07 E08 E09 E10 E13, 05-10 05-11 05-12 06-21 06-23 15-15).
// One board for every incident the IncidentLog numbers (a person down, a running device, a gun on the floor, a mess, a
// sound, a report). It reads the same events the trace records and keeps, per incident:
// - who found it first (discoverer), who else saw or heard it (witnesses), who passed it on (reporters) and who was told
//   (informed), who asked for it to be handled (requesters) and who was asked (requested);
// - who holds the job now (assignee), who held it before (former) and how often it changed hands (handoffs);
// - whether it is open, held or closed, and the history with times.
// The systems that move people (body-rescue.ts, devices.ts, chores.ts, engine/weapons.ts) still decide what a job is. The
// board answers the questions they share: is this person already on another job (one job at a time across all kinds),
// does security already know (no second report), was the job let go only for a moment (the one who held it comes back
// to it), and was someone asked to take it (a request between NPCs). It never tells anyone anything: what each NPC
// knows stays in their own knowledge (ai.ts).
import type {IncidentEvent,IncidentKind,IncidentLog,IncidentRef,Phase,Sense} from './incidents.ts';
import type {Position} from './world.ts';

export type IncidentRole='discoverer'|'witness'|'reporter'|'informed'|'requester'|'requested'|'responder'|'former';
export type IncidentEntry={t:number;phase:Phase;actor?:string;source?:string;sense:Sense};
export type IncidentRecord={id:number;kind:IncidentKind;subject?:string;status:'open'|'held'|'closed';outcome?:'completed'|'cancelled';
 at:Position;openedAt:number;closedAt?:number;discoverer?:string;witnesses:string[];reporters:string[];informed:string[];
 requesters:string[];requested:string[];assignee?:string;former:string[];handoffs:number;
 /** E10: the one who let the job go for a short interruption, and until when it waits for them. */
 paused?:{actor:string;until:number};history:IncidentEntry[]};

/** How long a job let go for a short interruption (a glance at a coin, a look round) waits for the one who held it. */
export const RESUME_SECONDS=8;
/** Closed incidents kept for the debug view and the trace. */
const KEEP_CLOSED=200;
const add=(list:string[],id?:string)=>{if(id&&!list.includes(id))list.push(id);};

export class IncidentBoard{
 private readonly records=new Map<number,IncidentRecord>();
 private readonly jobs=new Map<string,number>();
 private readonly clock:()=>number;
 /** RESUME_SECONDS unless the stage's rules name another (Director, rules.incidents.resumeSeconds). */
 resumeSeconds=RESUME_SECONDS;
 constructor(log:IncidentLog,clock:()=>number){this.clock=clock;log.listen(e=>this.observe(e));}

 private observe(e:IncidentEvent){
  const t=this.clock();
  let r=this.records.get(e.incidentId);
  if(!r){
   r={id:e.incidentId,kind:e.category,subject:e.subject,status:'open',at:{...e.at},openedAt:t,witnesses:[],reporters:[],informed:[],
      requesters:[],requested:[],former:[],handoffs:0,history:[]};
   this.records.set(e.incidentId,r);
  }
  r.history.push({t,phase:e.phase,actor:e.actor,source:e.source,sense:e.sense});
  switch(e.phase){
   case 'noticed':if(!r.discoverer&&e.actor)r.discoverer=e.actor;add(r.witnesses,e.actor);break;
   case 'reported':add(r.reporters,e.source);add(r.informed,e.actor);break;
   case 'requested':add(r.requesters,e.source);add(r.requested,e.actor);break;
   case 'assigned':{
    if(!e.actor)break;
    if(r.assignee&&r.assignee!==e.actor){add(r.former,r.assignee);this.jobs.delete(r.assignee);}
    const previous=r.assignee??r.former.at(-1);
    if(previous&&previous!==e.actor)r.handoffs++;
    // Taking another job lets the old one go (it is released by its own system on the next step as well).
    const other=this.jobs.get(e.actor);
    if(other!==undefined&&other!==r.id)this.jobs.delete(e.actor);
    r.assignee=e.actor;r.status='held';r.paused=undefined;this.jobs.set(e.actor,r.id);
    r.requested=r.requested.filter(id=>id!==e.actor);
    break;}
   case 'released':
    if(e.actor&&r.assignee===e.actor){r.former=r.former.filter(id=>id!==e.actor);r.former.push(e.actor);r.assignee=undefined;r.status='open';}
    if(e.actor&&this.jobs.get(e.actor)===r.id)this.jobs.delete(e.actor);
    break;
   case 'completed':case 'cancelled':
    r.status='closed';r.outcome=e.phase;r.closedAt=t;r.paused=undefined;r.requested=[];
    if(r.assignee){if(this.jobs.get(r.assignee)===r.id)this.jobs.delete(r.assignee);add(r.former,r.assignee);r.assignee=undefined;}
    this.trim();
    break;
  }
 }
 private trim(){
  const closed=[...this.records.values()].filter(r=>r.status==='closed');
  for(const r of closed.slice(0,Math.max(0,closed.length-KEEP_CLOSED)))this.records.delete(r.id);
 }

 get(id:number){return this.records.get(id);}
 all(){return [...this.records.values()];}
 open(kind?:IncidentKind){return this.all().filter(r=>r.status!=='closed'&&(!kind||r.kind===kind));}
 /** E07 / 06-21: the open job this person holds, of any kind. */
 jobOf(actor:string){const id=this.jobs.get(actor);return id===undefined?undefined:this.records.get(id);}
 /** E07 / 06-21: free to take this incident: holds no job, or holds this very one. */
 free(actor:string,incidentId?:number){const id=this.jobs.get(actor);return id===undefined||id===incidentId;}
 /** A04 / A11 / E04 / E08: what this person is to the incident. */
 roles(id:number,actor:string):IncidentRole[]{
  const r=this.records.get(id);if(!r)return [];
  const out:IncidentRole[]=[];
  if(r.discoverer===actor)out.push('discoverer');
  if(r.witnesses.includes(actor))out.push('witness');
  if(r.reporters.includes(actor))out.push('reporter');
  if(r.informed.includes(actor))out.push('informed');
  if(r.requesters.includes(actor))out.push('requester');
  if(r.requested.includes(actor))out.push('requested');
  if(r.assignee===actor)out.push('responder');
  else if(r.former.includes(actor))out.push('former');
  return out;
 }
 /** E05: someone `isSecurity` accepts already knows: saw it, was told, holds it or held it. */
 known(id:number,isSecurity:(actor:string)=>boolean){
  const r=this.records.get(id);if(!r)return false;
  return [r.assignee,...r.former,...r.witnesses,...r.informed].some(a=>!!a&&isSecurity(a));
 }
 /** E10 / 05-12: the job was let go for a short interruption; it waits RESUME_SECONDS for the same person. */
 pause(ref:IncidentRef,actor:string,seconds=this.resumeSeconds){
  const r=this.records.get(ref.id);if(!r||r.status==='closed'||r.assignee&&r.assignee!==actor)return;
  r.paused={actor,until:this.clock()+seconds};
 }
 /** Who the job is waiting for, if anyone (the pause ends early when that person can no longer come back). */
 waitingFor(id:number,able?:(actor:string)=>boolean){
  const r=this.records.get(id),p=r?.paused;
  if(!r||!p||r.assignee)return undefined;
  if(this.clock()>p.until||able&&!able(p.actor)){r.paused=undefined;return undefined;}
  return p.actor;
 }
 /** E13: `from` asks `to` (or, with no `to`, anyone whose job it is) to take the job. */
 request(log:IncidentLog,ref:IncidentRef,from:string,at:Position,to?:string,sense:Sense='none'){
  const r=this.records.get(ref.id);
  if(r&&(r.status==='closed'||r.assignee&&r.assignee===to))return;
  if(r&&to&&r.requested.includes(to)&&r.requesters.includes(from))return;
  if(r&&!to&&r.requesters.includes(from))return;
  log.write(ref,'requested',at,to,sense,from);
 }
 /** E13: someone asked by name who has not taken the job yet (the newest request first). */
 asked(id:number){const r=this.records.get(id);return r&&r.status!=='closed'?[...r.requested].reverse():[];}
 /** The first one who asked for the job (or passed it on, or found it): credited as the source when it is assigned. */
 requester(id:number){const r=this.records.get(id);return r?.requesters[0]??r?.reporters[0]??r?.discoverer;}
 /** E10 / E09: candidates in their order, with the one the job waits for (then those who held it before) first. */
 resumeFirst<T extends {id:string}>(id:number,list:T[]){
  const r=this.records.get(id);if(!r)return list;
  const rank=(n:T)=>r.paused?.actor===n.id?0:r.former.includes(n.id)?1:2;
  return [...list].sort((a,b)=>rank(a)-rank(b));
 }
 /** 15-15: a plain copy for the debug view and the trace. */
 summary(id:number){
  const r=this.records.get(id);if(!r)return undefined;
  return {...r,at:{...r.at},witnesses:[...r.witnesses],reporters:[...r.reporters],informed:[...r.informed],requesters:[...r.requesters],
   requested:[...r.requested],former:[...r.former],paused:r.paused&&{...r.paused},history:r.history.map(h=>({...h}))};
 }
 snapshot(){return this.all().map(r=>this.summary(r.id)!);}
}
