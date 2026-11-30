// 2026-12-01: edits to a map's schedule (doc.actors / doc.routines) for the timeline in the map lab, and for Claude
// through window.__mapLab. Each keeps a plan back to back from 0 to the loop, so a plan the timeline touches never
// gets a gap or an overlap. Run them inside MapModel.change (or dragTo) so they can be undone.
import type {PlanEntry} from '../schedule.ts';
import {expandSchedule,type Routine,type ScheduleSource} from '../engine/routines.ts';
import type {Doc} from './core.ts';

export type Actors=Record<string,{plan?:PlanEntry[];routine?:string;seed?:number;follow?:string;offset?:number[]}>;
/** Shortest row the timeline makes (seconds). */
export const MIN_ROW=5;
export const actorsOf=(doc:Doc)=>((doc.actors??={}) as Actors);
export const routinesOf=(doc:Doc)=>((doc.routines??={}) as Record<string,Routine>);

/** Every actor's plan as the game will run it (routine actors included). */
export function expandedPlans(doc:Doc,loop:number){
 try{return expandSchedule({routines:doc.routines,actors:doc.actors??{}} as ScheduleSource,(doc.schedulePlaces??{}) as Record<string,unknown>,loop).actors;}
 catch{return {};}
}

/** Move the boundary between row `index - 1` and row `index` to `time` (kept at least MIN_ROW from either end). */
export function moveBoundary(doc:Doc,actor:string,index:number,time:number){
 const plan=actorsOf(doc)[actor]?.plan;if(!plan||index<=0||index>=plan.length)return false;
 const a=plan[index-1],b=plan[index],t=Math.round(Math.min(b.to-MIN_ROW,Math.max(a.from+MIN_ROW,time)));
 if(t===b.from)return false;
 a.to=t;b.from=t;return true;
}
/** Split row `index` at `time` into two rows doing the same thing. */
export function splitRow(doc:Doc,actor:string,index:number,time:number){
 const plan=actorsOf(doc)[actor]?.plan,row=plan?.[index];if(!plan||!row)return false;
 const t=Math.round(time);if(t-row.from<MIN_ROW||row.to-t<MIN_ROW)return false;
 plan.splice(index+1,0,{...row,from:t});row.to=t;return true;
}
/** Remove row `index`; the row before it (or after it, for the first) takes its time. */
export function removeRow(doc:Doc,actor:string,index:number){
 const plan=actorsOf(doc)[actor]?.plan;if(!plan||plan.length<2||!plan[index])return false;
 const [row]=plan.splice(index,1);
 if(index>0)plan[index-1].to=row.to;else plan[0].from=row.from;
 return true;
}
/** Change what a row does or where. */
export function setRow(doc:Doc,actor:string,index:number,patch:Partial<Pick<PlanEntry,'place'|'do'|'with'|'event'>>){
 const row=actorsOf(doc)[actor]?.plan?.[index];if(!row)return false;
 for(const [k,v] of Object.entries(patch)){if(v===''||v===undefined)delete (row as Record<string,unknown>)[k];else (row as Record<string,unknown>)[k]=v;}
 return true;
}
/** A routine actor gets the plan their routine makes, written out, to edit by hand. */
export function routineToPlan(doc:Doc,actor:string,loop:number){
 const a=actorsOf(doc)[actor];if(!a?.routine)return false;
 const plan=expandedPlans(doc,loop)[actor]?.plan;if(!plan)return false;
 actorsOf(doc)[actor]={plan:structuredClone(plan)};return true;
}
/** Give an actor a routine (their written plan is dropped); a new seed rolls a different plan from the same routine. */
export function useRoutine(doc:Doc,actor:string,routine:string,seed?:number){
 if(!routinesOf(doc)[routine])return false;
 actorsOf(doc)[actor]=seed===undefined?{routine}:{routine,seed};return true;
}
/** Change one step of a routine (seconds, weight, what they do, where). */
export function setRoutineStep(doc:Doc,routine:string,index:number,patch:Partial<Routine['steps'][number]>){
 const step=routinesOf(doc)[routine]?.steps[index];if(!step)return false;
 Object.assign(step,patch);return true;
}
