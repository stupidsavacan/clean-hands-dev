// 2026-12-01 (backlog, crowd: 05-14 05-15 07-16 09-13 09-15 01-11 04-01): work that the state of the map hands out,
// as data of the map's script ("jobs"). A tripped breaker, a spill, a broken light: while the job's condition holds,
// the first person on the job's list who is free walks there (after `after` seconds), works for `seconds`, and the
// job's `done` effects run (they usually clear the condition: the light comes back). So:
//  - the state of a thing reaches the people whose work it is, and changes their schedule (07-16, 05-15, 09-15);
//  - the list is the order of stand-ins: if the first is knocked out, busy or away, the next one goes, later (05-14);
//  - someone stopped half way (knocked out, called off by the AI) hands the job to the next on the list;
//  - "orPlayer": when nobody on the list can go and the agent wears one of the given outfits, someone asks the agent
//    instead (04-01: an outfit that comes with the job);
//  - a job's flags (<id>_started, <id>_done) let scenes, dialogue and other jobs follow on (09-13).
//
//   "jobs": {"fix_breaker": {"when": {"flag": "breaker"}, "by": ["rigger", "warden"], "to": {"x":..}, "do": "work",
//             "after": 6, "seconds": 10, "done": [{"unflag": "breaker"}], "say": "{label}がブレーカーを直しに行く。",
//             "orPlayer": {"disguise": ["technician"], "say": "..."}}}
import type {Npc} from '../ai.ts';
import type {Position} from '../world.ts';
import type {Errands} from './errands.ts';

type CondLike=object;type EffectLike=object;
export type JobDef={
 when:CondLike;by:string[];to:string|Position;do?:string;heading?:number;
 /** Seconds between the condition starting to hold and someone setting off. */
 after?:number;
 /** Seconds of work once there. */
 seconds:number;
 done?:EffectLike[];
 /** The line when someone sets off ({label}: their name). */
 say?:string;
 orPlayer?:{disguise:string[];say:string};
};
export type JobHost={
 test(c:CondLike):boolean;run(e:EffectLike[]|undefined):void;point(p:string|Position):Position;npc(id:string):Npc;
 flag(id:string,reason?:string):void;say(text:string):void;disguise():string;
};
type Running={def:JobDef;since:number;worker:Npc|null;arrivedAt:number|null;asked:boolean;tried:Set<string>};
const SOURCE='job';

export class Jobs{
 private readonly running=new Map<string,Running>();
 private readonly host:JobHost;private readonly errands:Errands;readonly defs:Record<string,JobDef>;
 constructor(defs:Record<string,JobDef>,host:JobHost,errands:Errands){this.defs=defs;this.host=host;this.errands=errands;}
 /** The job someone is on now, if any. */
 workerOf(id:string){return this.running.get(id)?.worker?.id;}
 private free(n:Npc){return n.active&&!n.busy&&n.state==='patrol'&&(!n.scriptedGoal||this.errands.holds(n,SOURCE+':'+this.idOf(n)));}
 private idOf(n:Npc){for(const [id,r] of this.running)if(r.worker===n)return id;return '';}
 private stop(id:string,r:Running){if(r.worker)this.errands.release(r.worker,SOURCE+':'+id);r.worker=null;r.arrivedAt=null;}
 step(time:number){
  for(const [id,def] of Object.entries(this.defs)){
   let r=this.running.get(id);
   const needed=this.host.test(def.when);
   if(!needed){if(r){this.stop(id,r);this.running.delete(id);}continue;}
   if(!r){r={def,since:time,worker:null,arrivedAt:null,asked:false,tried:new Set()};this.running.set(id,r);}
   if(time<r.since+(def.after??0))continue;
   // The worker dropped out (knocked out, taken by the AI, another order): the next on the list takes over.
   // (Busy alone is not dropping out: they may be on a ladder on the way.)
   if(r.worker&&!(r.worker.active&&r.worker.state==='patrol'&&this.errands.holds(r.worker,SOURCE+':'+id))){
    const was=r.worker;this.stop(id,r);r.tried.add(was.id);
    this.host.flag(id+'_handover',was.id);
   }
   if(!r.worker){
    const next=def.by.map(x=>this.host.npc(x)).find(n=>!r!.tried.has(n.id)&&this.free(n))
     ??def.by.map(x=>this.host.npc(x)).find(n=>this.free(n));
    if(!next){
     if(def.orPlayer&&!r.asked&&def.orPlayer.disguise.includes(this.host.disguise())){r.asked=true;this.host.flag(id+'_asked');this.host.say(def.orPlayer.say);}
     continue;
    }
    r.worker=next;r.arrivedAt=null;
    this.errands.send(next,SOURCE+':'+id,this.host.point(def.to),'',def.heading??null);
    this.host.flag(id+'_started',next.id);
    if(def.say)this.host.say(def.say.replace('{label}',next.label));
    continue;
   }
   const w=r.worker,at=this.host.point(def.to);
   const there=Math.hypot(w.pos.x-at.x,w.pos.z-at.z)<.9&&Math.abs(w.pos.y-at.y)<.5;
   if(there&&r.arrivedAt===null){r.arrivedAt=time;this.errands.send(w,SOURCE+':'+id,at,def.do??'work',def.heading??null);}
   if(r.arrivedAt!==null&&time>=r.arrivedAt+def.seconds){
    this.stop(id,r);this.running.delete(id);
    this.host.flag(id+'_done',w.id);
    this.host.run(def.done);
   }
  }
 }
 snapshot(){return [...this.running].map(([id,r])=>({id,worker:r.worker?.id??null,working:r.arrivedAt!==null}));}
}
