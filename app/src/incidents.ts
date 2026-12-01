import type {Position} from './world.ts';

// item (HD18, 2026-12-01 round 2): a suspicious thing left on the floor (lost-property.ts).
export type IncidentKind='body'|'equipment'|'weapon'|'cleaning'|'noise'|'gunshot'|'report'|'item';
// requested (E13, 2026-12-01): one NPC asks another (or anyone in a role) to take the job; actor is who was asked.
export type Phase='noticed'|'reported'|'requested'|'assigned'|'released'|'completed'|'cancelled';
export type Sense='sight'|'sound'|'radio'|'none';
export type IncidentRef={id:number;kind:IncidentKind;subject?:string};
export type IncidentEvent={incidentId:number;category:IncidentKind;subject?:string;phase:Phase;at:Position;actor?:string;source?:string;sense:Sense};

/** Correlate reports and job transitions without changing which NPC knows about an incident. */
export class IncidentLog{
 private nextId=1;
 private readonly refs=new WeakMap<object,IncidentRef>();
 onEvent?:(e:IncidentEvent)=>void;
 // More readers besides onEvent (the trace keeps onEvent; the incident board listens here).
 private readonly listeners:((e:IncidentEvent)=>void)[]=[];
 listen(fn:(e:IncidentEvent)=>void){this.listeners.push(fn);}

 identify(key:object,kind:IncidentKind,subject?:string):IncidentRef{
  const existing=this.refs.get(key);
  if(existing?.kind===kind&&existing.subject===subject)return existing;
  const incident={id:this.nextId++,kind,subject};
  this.refs.set(key,incident);
  return incident;
 }

 /** The incident already open for this key, if any (no new id is made). */
 peek(key:object){return this.refs.get(key);}

 write(incident:IncidentRef,phase:Phase,at:Position,actor?:string,sense:Sense='none',source?:string){
  const e:IncidentEvent={incidentId:incident.id,category:incident.kind,subject:incident.subject,phase,at:{x:at.x,y:at.y,z:at.z},actor,source,sense};
  this.onEvent?.(e);
  for(const listen of this.listeners)listen(e);
 }

 end(key:object,phase:'completed'|'cancelled',at:Position,actor?:string,subject?:string){
  const incident=this.refs.get(key);
  if(!incident||subject!==undefined&&incident.subject!==subject)return;
  this.refs.delete(key);
  this.write(incident,phase,at,actor);
 }
}
