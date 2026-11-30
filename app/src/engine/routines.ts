// 2026-12-01: schedules written as routines instead of second-by-second plans.
//
// A crowd of guests used to need a hand-written plan each (club: 16 guests x 11-19 rows, every row with its own
// from/to). A routine says what a kind of person does and for how long; each actor that uses it gets a plan made from
// it once, when the schedule starts. The result is an ordinary plan, so everything that reads plans (the schedule,
// the trace, the debug panel, the timeline in the map lab) keeps working.
//
//   "routines": {
//     "guest": {"steps": [
//       {"place": "{id}_0", "do": "dance", "seconds": [70, 260], "weight": 3},
//       {"place": "{id}_1", "do": "drink", "seconds": [60, 100], "weight": 2}
//     ]}
//   },
//   "actors": {"guest_01": {"routine": "guest"}, "guest_02": {"routine": "guest", "seed": 7}}
//
// - `place` is a schedule place id; `{id}` becomes the actor's id. A step whose place the map does not have is skipped
//   for that actor (one guest without a seat simply never sits).
// - `places` instead of `place`: pick one of several ids each time (a shared bar, several dance spots).
// - The same seed gives the same plan every run (the seed defaults to one made from the actor's id), so tests and
//   replays stay reproducible. The same place is not picked twice in a row when there is another choice.
import type {ActorPlan,PlanEntry,ScheduleData} from '../schedule.ts';

export type RoutineStep={place?:string;places?:string[];do:string;seconds:number[];weight?:number};
export type Routine={steps:RoutineStep[]};
export type RoutineActor={routine:string;seed?:number;follow?:undefined;plan?:undefined};
export type ScheduleSource={routines?:Record<string,Routine>;actors:Record<string,ActorPlan|RoutineActor>};

/** A small, fast, seeded random source (mulberry32). */
export function seeded(seed:number){
 let a=seed>>>0;
 return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
/** A seed from a text (FNV-1a). */
export function seedOf(text:string){let h=2166136261;for(const c of text){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}

const isRoutine=(a:ActorPlan|RoutineActor):a is RoutineActor=>typeof (a as RoutineActor).routine==='string';

/** The places a step can use for this actor (those the map has). */
function choicesOf(step:RoutineStep,id:string,places:Record<string,unknown>){
 return (step.places??(step.place?[step.place]:[])).map(p=>p.replaceAll('{id}',id)).filter(p=>p in places);
}

/** One actor's plan from a routine: back-to-back rows from 0 to `loop`. */
export function planFromRoutine(routine:Routine,id:string,places:Record<string,unknown>,loop:number,seed=seedOf(id)):PlanEntry[]{
 const random=seeded(seed);
 const steps=routine.steps.map(s=>({step:s,choices:choicesOf(s,id,places)})).filter(s=>s.choices.length);
 if(!steps.length)throw new Error(`ルーティンで使える場所がありません: ${id}`);
 const plan:PlanEntry[]=[];
 let time=0,last='';
 while(time<loop){
  // Weighted pick; a step that can only repeat the last place is left out while another step can move them.
  const usable=steps.filter(s=>s.choices.some(c=>c!==last));
  const pool=usable.length?usable:steps,total=pool.reduce((t,s)=>t+(s.step.weight??1),0);
  let r=random()*total,pick=pool[0];
  for(const s of pool){r-=s.step.weight??1;if(r<0){pick=s;break;}}
  const fresh=pick.choices.filter(c=>c!==last),place=(fresh.length?fresh:pick.choices)[Math.floor(random()*(fresh.length?fresh:pick.choices).length)];
  const [min,max]=pick.step.seconds,length=Math.round(min+random()*(max-min));
  const to=Math.min(loop,time+Math.max(1,length));
  // A last row shorter than its step's minimum is folded into the row before it.
  if(to===loop&&plan.length&&to-time<min){plan.at(-1)!.to=loop;break;}
  plan.push({from:time,to,place,do:pick.step.do});
  time=to;last=place;
 }
 return plan;
}

/** The schedule with every routine actor given a plan; actors with a plan of their own are left as they are. */
export function expandSchedule(data:ScheduleSource|ScheduleData,places:Record<string,unknown>,loop:number):ScheduleData{
 const source=data as ScheduleSource,actors:Record<string,ActorPlan>={};
 for(const [id,actor] of Object.entries(source.actors)){
  if(!isRoutine(actor)){actors[id]=actor;continue;}
  const routine=source.routines?.[actor.routine];
  if(!routine)throw new Error(`ルーティンがありません: ${actor.routine}（${id}）`);
  actors[id]={plan:planFromRoutine(routine,id,places,loop,actor.seed??seedOf(id))};
 }
 return {actors};
}

/** Problems in the routines themselves (for the scenario check): unknown routines, steps no actor can use. */
export function checkRoutines(data:ScheduleSource,places:Record<string,unknown>){
 const errors:string[]=[];
 for(const [id,actor] of Object.entries(data.actors)){
  if(!isRoutine(actor))continue;
  const routine=data.routines?.[actor.routine];
  if(!routine){errors.push(`ルーティンがありません: ${actor.routine}（${id}）`);continue;}
  if(!routine.steps.some(s=>choicesOf(s,id,places).length))errors.push(`ルーティン ${actor.routine} の場所が ${id} に1つもありません`);
 }
 for(const [name,routine] of Object.entries(data.routines??{}))for(const s of routine.steps){
  if(!(s.seconds.length===2&&s.seconds[0]>0&&s.seconds[1]>=s.seconds[0]))errors.push(`ルーティン ${name} の ${s.do}：秒数は [最小, 最大] で、0より大きく`);
  if(!s.place&&!s.places?.length)errors.push(`ルーティン ${name} の ${s.do}：place か places が要ります`);
 }
 return errors;
}
