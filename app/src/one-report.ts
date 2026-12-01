// 2026-12-01 round 2, HD30 (hitman-decisions.json): witnesses of one incident make one report. In HITMAN the people who
// see the same thing form one situation and one of them goes to tell security; the rest do not (they stare, or run).
// Here the first bystander who sees a crime (a take-down, a body carried, a thing thrown: m3.ts witness) or finds a
// body (m3.ts discover) runs to a guard as before; anyone else who sees the same incident while that one is on the way,
// or after security knows, only stares. The hotel alert rises once per incident, not once per witness.
import type {Director,Npc} from './ai.ts';
import type {IncidentRef} from './incidents.ts';

const crimes=new WeakMap<Director,Map<string,IncidentRef>>();

/** One incident per crime event (m3.ts names them: "action-12", "drag-guest_3", "throw-4"). */
export function crimeIncident(d:Director,event:string):IncidentRef{
 let m=crimes.get(d);if(!m){m=new Map();crimes.set(d,m);}
 let ref=m.get(event);
 if(!ref){ref=d.incidents.identify({},'report','crime:'+event);m.set(event,ref);}
 return ref;
}

/** HD30: someone else is already on the way to tell security about this incident, or has told them. */
export function reportTaken(d:Director,incidentId:number,except?:Npc){
 if(d.npcs.some(n=>n!==except&&n.active&&n.witness?.incident?.id===incidentId))return true;
 return (d.board.get(incidentId)?.reporters.length??0)>0;
}
