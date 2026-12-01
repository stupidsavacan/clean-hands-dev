// 2026-12-01 round 2, HD20 (hitman-decisions.json): a trespasser is escorted out. In HITMAN a guard who finds the agent
// where the outfit may not go tells them to leave and walks them out; going along costs nothing, however often.
// Here the warning (ai.ts, F04) comes first as before: leaving at once ends it. Staying on after warnSeconds no longer
// turns straight into an arrest when the stage names escort points: the guard says "come with me" and walks ahead to the
// nearest point the outfit may stand at (escortPoints in the map data). Following him there ends it — suspicion drops
// back as after a warning heeded, nothing is remembered against the agent. Running, falling more than followRange behind
// for leaveSeconds, or committing a crime on the way turns it into the arrest it would have been (and then the fight,
// as before). Hostile areas (HD08) still mean an arrest at once. The frozen hotel and party name no escort points, so
// nothing changes there.
import {permission,zoneAt,type Director,type Npc,type PlayerView,type Rules,type Situation} from './ai.ts';
import {floorOf,plateY,type Position} from './world.ts';

export type EscortPoint={x:number;z:number;floor:number;label?:string};
export type EscortRules={followRange?:number;leaveSeconds?:number;arriveRadius?:number};
export const ESCORT={followRange:4,leaveSeconds:3,arriveRadius:1.5};
export type Escort={to:Position;away:number};
const flat=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
export const escortRules=(r:Rules)=>({...ESCORT,...r.escortOut});

/** The nearest escort point where the agent's outfit may stand, or null when the stage names none. */
export function escortExit(d:Director,p:PlayerView):Position|null{
 const points=(d.mission as {escortPoints?:EscortPoint[]}).escortPoints??[];
 const ok=points.filter(e=>permission(d.rules,p.disguise,zoneAt(d.mission.zones,e.x,e.z,e.floor))!=='deny')
  .map(e=>({x:e.x,y:plateY(d.mission,e.floor),z:e.z}))
  .sort((a,b)=>flat(a,p)+Math.abs(floorOf(a.y)-p.floor)*8-flat(b,p)-Math.abs(floorOf(b.y)-p.floor)*8);
 return ok[0]??null;
}

/** One step of an escort: 'arrest' when the agent breaks away or does something, 'done' when walked out. */
export function escortStep(n:Npc,dt:number,p:PlayerView,s:Situation|undefined,rules:Rules):'arrest'|'done'|undefined{
 const e=n.escort!,r=escortRules(rules);
 if(s?.crime)return 'arrest';
 // Walking ahead he does not look back: being close behind him is following (he hears the steps).
 const d=flat(n.pos,p),behind=d>r.followRange||Math.abs(n.pos.y-p.y)>1;
 if(p.running||behind)e.away+=dt;else e.away=Math.max(0,e.away-dt);
 if(e.away>=r.leaveSeconds)return 'arrest';
 if(flat(n.pos,e.to)<=r.arriveRadius&&!behind&&!s?.trespass)return 'done';
 return undefined;
}

/** Where the escorting guard walks: ahead to the exit, waiting while the agent is too far behind. */
export function escortGoal(n:Npc,p:PlayerView,rules:Rules):Position|null{
 const r=escortRules(rules);
 return flat(n.pos,p)>r.followRange*.75?null:n.escort!.to;
}
