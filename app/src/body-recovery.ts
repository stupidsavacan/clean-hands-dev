// 2026-12-01 round 2, HD17 (hitman-decisions.json): a body found is bagged by a guard and dragged to the stage's
// bodyStorage (HD19, stage-storage.ts), as in HITMAN since Blood Money. Once bagged the agent can no longer carry it
// (m3.ts body()), but what it has can still be taken (its clothes, m4.ts; its gun, dropped by combat.ts). A bagged body
// is not found again (m3.ts discover()).
// - Which bodies: dead ones lying on the ground that security knows of (a guard saw it, was told, or holds it). A death
//   staged as an accident is left to the accident's own handling (the cordon). People out cold are revived instead
//   (body-rescue.ts).
// - Who: the nearest guard free for it — free, or on a lighter job (HD22: a dead body outweighs a gun) — and not one
//   holding a post (the entrance pair). A guard already looking at the body comes first.
// - How: walk to the body, kneel bagSeconds, then drag it at dragSpeed to the storage place (rules.incidents).
//   Drawn off on the way (an alarm, a fight, put down), the guard lets it go; the body stays where it is, bagged, and
//   the next free guard takes over (the board counts the handoff).
// The guard's kneel and drag use the walking and look-round motions for now (no bag model or drag pose yet).
import type {Director,Npc,Rules} from './ai.ts';
import type {M3System} from './m3.ts';
import type {IncidentRef} from './incidents.ts';
import {mayTake} from './incident-priority.ts';
import {incidentRules} from './incident-rules.ts';
import type {StoragePlace} from './stage-storage.ts';
import type {Position} from './world.ts';

const flat=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const near=(a:Position,b:Position,r:number)=>flat(a,b)<r&&Math.abs(a.y-b.y)<.5;
/** How far behind the guard the body trails while dragged (the m3.ts drag length). */
const TRAIL=1.05;
type Job={body:Npc;guard:Npc;ref:IncidentRef;phase:'go'|'bag'|'drag';at:Position;elapsed:number;last:Position};

export class BodyRecovery{
 private readonly jobs=new Map<Npc,Job>();
 /** Bodies already laid in the storage place, in order. */
 readonly stored:string[]=[];
 private readonly director:Director;private readonly m3:M3System;readonly storage:StoragePlace;
 constructor(director:Director,m3:M3System,storage:StoragePlace){this.director=director;this.m3=m3;this.storage=storage;}
 private get rules(){return incidentRules((this.director.rules as Rules).incidents);}
 /** The guard on this body, if any. */
 guardOf(body:Npc){return this.jobs.get(body)?.guard;}
 phaseOf(body:Npc){return this.jobs.get(body)?.phase;}

 private incident(body:Npc){const r=this.director.incidents.peek(body);return r&&r.kind==='body'&&r.subject===body.id+':dead'?r:undefined;}
 private known(ref:IncidentRef){return this.director.board.known(ref.id,id=>this.director.npcs.some(g=>g.guard&&g.id===id));}
 private wanted(body:Npc){
  return body.life==='dead'&&body.bodyMode==='ground'&&body.fall>=1&&body.deathKind!=='accident'&&this.m3.dragged!==body&&
   !this.stored.includes(body.id)&&!this.jobs.has(body);
 }

 /** Give each known body that nobody is fetching to the nearest guard free for it. */
 assign(){
  const d=this.director;
  for(const body of d.npcs){
   if(!this.wanted(body))continue;
   const ref=this.incident(body);if(!ref||!this.known(ref))continue;
   const at=this.approach(body);if(!at)continue;
   const looking=(g:Npc)=>g.state==='investigate'&&!!g.evidenceGoal&&near(g.evidenceGoal,body.pos,1.6);
   const taken=new Set([...this.jobs.values()].map(j=>j.guard));
   const candidates=d.npcs.filter(g=>g.guard&&g.active&&!g.busy&&!g.holdsPost&&!g.scriptedGoal&&!taken.has(g)&&!this.m3.rescue.assigned(g)&&
    mayTake(d.board,g.id,ref.id)&&(['patrol','curious','distracted'].includes(g.state)||looking(g)));
   const cost=(g:Npc)=>flat(g.pos,body.pos)+Math.abs(g.pos.y-body.pos.y)*8;
   candidates.sort((a,b)=>Number(looking(b))-Number(looking(a))||cost(a)-cost(b));
   for(const guard of d.board.resumeFirst(ref.id,candidates)){
    if(d.nav.find(guard.pos,at)===null)continue;
    this.send(guard,at);
    this.jobs.set(body,{body,guard,ref,phase:body.bagged?'drag':'go',at,elapsed:0,last:{...guard.pos}});
    d.incidents.write(ref,'assigned',at,guard.id,'none',d.board.requester(ref.id));
    if(body.bagged)this.toStorage(guard);
    break;
   }
  }
 }

 private clock=0;
 /** Each step: bodies are handed out twice a second, and every job moves on. */
 step(dt:number){
  if((this.clock-=dt)<=0){this.clock=.5;this.assign();}
  const d=this.director,r=this.rules;
  for(const job of [...this.jobs.values()]){
   const {body,guard}=job;
   // The agent picked it up, it was hidden, or it is gone: nothing to fetch.
   if(body.bodyMode!=='ground'||body.life!=='dead'){this.release(job);continue;}
   const drawnOff=!guard.active||guard.busy||['alert','search','combat','flee','report'].includes(guard.state)||
    (job.phase==='drag'?guard.state!=='distracted'||!guard.goal||!near(guard.goal,this.storage,.3):guard.state!=='investigate'||!guard.evidenceGoal||!near(guard.evidenceGoal,job.at,.3));
   if(drawnOff){this.release(job);continue;}
   if(job.phase==='go'){
    if(!(guard.arrived&&near(guard.pos,job.at,1)))continue;
    job.phase='bag';job.elapsed=0;
   }
   if(job.phase==='bag'){
    guard.speed=0;guard.arrived=true;guard.timer=Math.max(guard.timer,2*dt);
    guard.heading=Math.atan2(body.pos.x-guard.pos.x,body.pos.z-guard.pos.z);
    if((job.elapsed+=dt)<r.bagSeconds)continue;
    body.bagged=true;job.phase='drag';this.toStorage(guard);job.last={...guard.pos};
    continue;
   }
   // Dragging: no faster than dragSpeed, the body trailing on the rope.
   const moved=flat(guard.pos,job.last),max=r.dragSpeed*dt;
   if(moved>max){const k=max/moved;guard.pos={x:job.last.x+(guard.pos.x-job.last.x)*k,y:guard.pos.y,z:job.last.z+(guard.pos.z-job.last.z)*k};guard.speed=Math.min(guard.speed,r.dragSpeed);}
   job.last={...guard.pos};
   const gap=flat(guard.pos,body.pos);
   if(gap>TRAIL){const k=(gap-TRAIL)/gap;body.pos={x:body.pos.x+(guard.pos.x-body.pos.x)*k,y:guard.pos.y,z:body.pos.z+(guard.pos.z-body.pos.z)*k};}
   if(gap>.05)body.heading=Math.atan2(guard.pos.x-body.pos.x,guard.pos.z-body.pos.z);
   body.fallOrigin=null;
   if(!near(guard.pos,this.storage,1.2))continue;
   // Laid down side by side in the storage place.
   const i=this.stored.length;body.pos={x:this.storage.x+(i%3)*.8,y:this.storage.y,z:this.storage.z+Math.floor(i/3)*.8};
   this.stored.push(body.id);this.jobs.delete(body);
   d.incidents.end(body,'completed',body.pos,guard.id,body.id+':dead');
   guard.goal=null;guard.arrived=true;guard.timer=1;
  }
 }

 private send(guard:Npc,at:Position){
  guard.radio(at,this.director.rules);
  guard.goal={...at};guard.evidenceGoal={...at};guard.arrived=false;
 }
 private toStorage(guard:Npc){
  // The look round is over: the call's raised attention (radio() sets 75) would turn the walk back into a search.
  guard.state='distracted';guard.suspicion=0;guard.evidenceGoal=null;guard.goal={x:this.storage.x,y:this.storage.y,z:this.storage.z};guard.arrived=false;guard.timer=1;
 }
 private release(job:Job){
  this.jobs.delete(job.body);
  if(job.phase==='drag'&&job.guard.state==='distracted'&&job.guard.goal&&near(job.guard.goal,this.storage,.3)){job.guard.state='patrol';job.guard.goal=null;}
  if(this.director.board.get(job.ref.id)?.status!=='closed')this.director.incidents.write(job.ref,'released',job.body.pos,job.guard.id);
 }
 /** Beside the body, on the floor, where the guard can kneel. */
 private approach(body:Npc):Position|undefined{
  const {nav}=this.director;
  const sides=[Math.PI/2,-Math.PI/2,0,Math.PI].map(a=>({...body.pos,x:body.pos.x+Math.sin(body.heading+a)*.7,z:body.pos.z+Math.cos(body.heading+a)*.7}));
  return sides.find(at=>nav.clear(at,at));
 }
 snapshot(){return {stored:[...this.stored],jobs:[...this.jobs.values()].map(j=>({body:j.body.id,guard:j.guard.id,phase:j.phase}))};}
}
