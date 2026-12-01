// 2026-12-01 (backlog, crowd: A13 A14 A15): how a protected person's people behave when nothing is wrong, as data.
//  - waits (A13): while the person's schedule keeps them at a place (a back room, a toilet), their escort waits at a
//    spot of its own outside, facing it, instead of following them in. Guards in the formation wait round that spot.
//  - formation (A15): more guards than the one escort walk round the person, at offsets in the person's own frame
//    ([right, forward] metres), and face outward when they stop. `during` (2026-12-01, HD31): only while the person's
//    schedule has them at (or on the way to) one of these places; otherwise the guards keep their own rounds.
//  - minders (A14): someone who keeps an eye on someone else (the escort on the VIP, a manager on a worker). When they
//    have not seen them for `seconds`, they walk to where they last saw them; if they are not there either, they go
//    to where they are now (asking round), and drop it as soon as they see them again. Someone still where they were
//    last seen is not missing, out of sight or not (HD31: the investor behind the toilet's screen, seen going in).
// None of this runs while the person is in a lockdown or down (the VIP rules in vip.ts take over), and a minder or a
// guard who has an order from something else (a chance scene, a job) is left to it.
import type {Director,Npc} from '../ai.ts';
import type {ActorState} from '../schedule.ts';
import {segmentClear} from '../sight.ts';
import type {Position} from '../world.ts';
import type {Errands} from './errands.ts';

export type EscortWait={place:string;at:Position;heading?:number};
export type Formation={guards:string[];offsets:number[][];during?:string[]};
export type Minder={who:string;of:string;seconds:number;radius:number};
export type EscortConfig={target?:string;escort?:string;waits?:EscortWait[];formation?:Formation;minders?:Minder[]};

const WAIT='escort-wait',FORM='formation',MIND='minder';
type Watch={def:Minder;who:Npc;of:Npc;seen:Position;seenAt:number;phase:0|1|2;sentAt:number};

export class EscortRules{
 private readonly director:Director;private readonly errands:Errands;private readonly config:EscortConfig;
 private readonly state:(id:string)=>ActorState|undefined;
 private readonly flag:(id:string,reason?:string)=>void;private readonly say:(text:string)=>void;
 private readonly watches:Watch[];
 private wait:EscortWait|null=null;
 // The escort found the person away from the place they wait outside: they stay with them until the person is back.
 private dropped:string|null=null;
 private formAt=-Infinity;
 constructor(director:Director,errands:Errands,config:EscortConfig,state:(id:string)=>ActorState|undefined,
  flag:(id:string,reason?:string)=>void=()=>{},say:(text:string)=>void=()=>{}){
  this.director=director;this.errands=errands;this.config=config;this.state=state;this.flag=flag;this.say=say;
  this.watches=(config.minders??[]).map(def=>({def,who:this.npc(def.who),of:this.npc(def.of),seen:{...this.npc(def.of).pos},seenAt:0,phase:0,sentAt:0}));
 }
 private npc(id:string){const n=this.director.npcs.find(x=>x.id===id);if(!n)throw new Error('人物がありません: '+id);return n;}
 /** On their own time: active, not carried off by the AI, and with no order but ours. */
 private free(n:Npc,mine:string[]){
  if(!n.active||n.busy||n.state!=='patrol')return false;
  return !n.scriptedGoal||mine.some(s=>this.errands.holds(n,s));
 }
 /** Where the escort waits now, if the person is at a place with a wait spot (null: follow as usual). */
 waiting(){return this.wait;}
 /** `suspended`: the person is in a lockdown, running or down; everyone here lets go. */
 step(time:number,suspended=false){
  const t=this.config.target?this.npc(this.config.target):null;
  if(t&&(suspended||!t.active)){this.letGo();}
  else if(t){this.stepWait(t);this.stepFormation(t,time);}
  for(const w of this.watches)this.stepWatch(w,time,suspended&&w.of===t);
 }
 private letGo(){
  this.wait=null;this.errands.releaseAll(WAIT);this.errands.releaseAll(FORM);
 }
 private stepWait(t:Npc){
  const escort=this.config.escort?this.npc(this.config.escort):null;
  const s=this.state(t.id),here=this.config.waits?.find(w=>w.place===s?.place)??null;
  // A wait starts once they are there (acting) and lasts while their schedule keeps them at that place, even if
  // something lures them away from it (A14 then has the escort notice).
  const there=s?.phase==='acting'&&!t.scriptedGoal;
  if(there||!here)this.dropped=null;
  // A scene or a job taking the person somewhere else ends the wait (the escort goes with them).
  if(here&&!t.scriptedGoal&&this.dropped!==here.place&&(this.wait===here||there))this.wait=here;else this.wait=null;
  if(!escort)return;
  if(this.wait&&this.free(escort,[WAIT])){
   if(!this.errands.holds(escort,WAIT))this.errands.send(escort,WAIT,{...this.wait.at},'idle',this.wait.heading??null);
  }else if(this.errands.holds(escort,WAIT))this.errands.release(escort,WAIT);
 }
 private stepFormation(t:Npc,time:number){
  const f=this.config.formation;if(!f||time<this.formAt)return;
  this.formAt=time+.5;
  // Outside the places the formation is for, its guards go back to their own rounds.
  if(f.during&&!f.during.includes(this.state(t.id)?.place??'')){this.errands.releaseAll(FORM);return;}
  // Round the person, or round the escort's wait spot while the person is inside.
  const anchor=this.wait?{...this.wait.at}:t.pos,heading=this.wait?(this.wait.heading??0):t.heading;
  const fx=Math.sin(heading),fz=Math.cos(heading),rx=Math.cos(heading),rz=-Math.sin(heading),w=this.director.world;
  f.guards.forEach((id,i)=>{
   // A map that borrows another's numbers (the AI lab) may not have these guards: the scenario check names them.
   const g=this.director.npcs.find(x=>x.id===id);if(!g)return;
   if(!this.free(g,[FORM])){if(this.errands.holds(g,FORM)&&g.active&&g.state!=='patrol')this.errands.release(g,FORM);return;}
   const [ox,oz]=f.offsets[i%f.offsets.length];
   let spot:Position|null=null;
   for(const k of [1,.6,.3]){
    const x=anchor.x+(ox*rx+oz*fx)*k,z=anchor.z+(ox*rz+oz*fz)*k,y=w.surface(x,z,anchor.y);
    if(y!==null&&Math.abs(y-anchor.y)<.5&&!w.blocked(x,y,z)){spot={x,y,z};break;}
   }
   if(!spot)return;
   const old=g.scriptedGoal;
   if(this.errands.holds(g,FORM)&&old&&Math.hypot(old.x-spot.x,old.z-spot.z)<.6)return;
   this.errands.send(g,FORM,spot,'idle',heading+Math.atan2(ox,oz));
  });
 }
 /** Can `w.who` see `w.of` (same floor, within radius, nothing solid between their eyes). */
 private sees(w:Watch){
  const a=w.who.pos,b=w.of.pos;
  return Math.abs(a.y-b.y)<1.5&&Math.hypot(a.x-b.x,a.z-b.z)<=w.def.radius&&
   segmentClear(this.director.boxes,{...a,y:a.y+1.55},{...b,y:b.y+1.55});
 }
 private stepWatch(w:Watch,time:number,suspended:boolean){
  const calm=!suspended&&w.of.active&&this.free(w.who,[MIND,WAIT]);
  if(!calm||this.sees(w)){
   if(calm||!w.of.active)w.seen={...w.of.pos};
   w.seenAt=time;
   if(w.phase){
    if(this.errands.holds(w.who,MIND))this.errands.release(w.who,MIND);
    if(calm){
     this.flag('minder_found',`${w.who.id}:${w.of.id}`);
     if(this.wait&&w.who.id===this.config.escort&&w.of.id===this.config.target){this.dropped=this.wait.place;this.stepWait(w.of);}
    }
    w.phase=0;
   }
   return;
  }
  // Out of sight is not missing while they are still where they were last seen (at a desk round the corner).
  if(w.phase===0&&time-w.seenAt>=w.def.seconds&&Math.hypot(w.of.pos.x-w.seen.x,w.of.pos.z-w.seen.z,w.of.pos.y-w.seen.y)>3){
   w.phase=1;w.sentAt=time;
   this.errands.send(w.who,MIND,{...w.seen},'idle');
   this.flag('minder_missing',`${w.who.id}:${w.of.id}`);
   this.say(`${w.who.label}が${w.of.label}を探しに行く。`);
  }else if(w.phase===1&&Math.hypot(w.who.pos.x-w.seen.x,w.who.pos.z-w.seen.z)<1.2&&Math.abs(w.who.pos.y-w.seen.y)<.5){
   // Not where they were left: go to where they are (someone saw them go).
   w.phase=2;w.sentAt=time;
   this.errands.send(w.who,MIND,{...w.of.pos},'idle');
  }else if(w.phase===2&&time-w.sentAt>=2){
   w.sentAt=time;
   const at=w.who.scriptedGoal;
   if(!at||Math.hypot(at.x-w.of.pos.x,at.z-w.of.pos.z)>1)this.errands.send(w.who,MIND,{...w.of.pos},'idle');
  }
 }
}
