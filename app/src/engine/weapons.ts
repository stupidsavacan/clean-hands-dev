import type { Npc, PlayerView } from '../ai.ts';
import type { CombatSystem, Dropped } from '../combat.ts';
import type { M4System } from '../m4.ts';
import { segmentClear } from '../sight.ts';
import type { Position } from '../world.ts';
import { COIN_GRASP,COIN_PICKUP_SECONDS,type CoinPickup } from '../coin-pickup.ts';

const distance=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
type Recovery={drop:Dropped;goal:Npc['goal'];lift?:CoinPickup&{started:number}};
const GRAB_RANGE=.68;

export class ClubWeapons {
 private nextScan=0;
 private recovering=new Map<Npc,Recovery>();
 private readonly retry=new WeakMap<Dropped,Map<Npc,number>>();
 private readonly combat:CombatSystem;
 private readonly m4:M4System;
 private readonly scanSeconds:number;
 onReaction?:(n:Npc,drop:Dropped,action:'collect'|'curious',player?:PlayerView)=>void;
 /** HD18 (2026-12-01 round 2): the gun is in the guard's hand; lost-property.ts has him take it to the stage's storage. */
 onCollected?:(n:Npc,drop:Dropped)=>void;

 constructor(combat:CombatSystem,m4:M4System,scanSeconds:number){
  this.combat=combat;
  this.m4=m4;
  this.scanSeconds=scanSeconds;
  m4.restrictPickups=true;
  m4.strictGate=true;
  // Playtest 2026-11-03: two coins drew the frisk guard 5 m off his line and it opened. The entrance pair look at a
  // coin but keep their posts; the line opens only when one is knocked out, killed or busy elsewhere.
  // 2026-11-04 (checkpoint spec): the post is where they start; ai.ts noise() decides when one may still go and look.
  for(const n of combat.director.npcs)if(n.securityRole==='gate'){n.holdsPost=true;n.postAt={...n.pos};n.frisks=m4.checkpoints.some(c=>c.guardId===n.id);}
  combat.canPickUp=this.reach;
  m4.guardRecovering=id=>[...this.recovering.keys()].some(n=>n.id===id&&n.active&&n.state==='distracted');
 }

 // Within reach: on the same side of a checkpoint, and not through a wall (playtest 2026-11-03: a pistol dropped on
 // the street was picked up through the front wall from the lobby).
 readonly reach=(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number})=>
  this.m4.canPickUp(from,to)&&segmentClear(this.combat.director.boxes,{...from,y:from.y+.6},{...to,y:to.y+.35});

 pickup(p:PlayerView){
  const drop=this.combat.nearestDrop(p);
  if(!drop)return null;
  const label=this.combat.pickup(p);
  const d=this.combat.director,{curious,investigate}=d.rules.thresholds;
  for(const n of d.npcs){
   if(!n.active||!n.guard)continue;
   const sight={reason:'',visibility:0,distance:0,blockedBy:[]};
   n.perceive(p,d.boxes,d.rules,sight);
   if(!sight.visibility)continue;
   this.release(n);
   n.suspicion=Math.max(n.suspicion,(curious+investigate)/2);
   n.lastSeen={x:p.x,y:p.y,z:p.z};
   this.onReaction?.(n,drop,'curious',p);
  }
  this.combat.director.incidents.end(drop,'cancelled',drop.pos,'player');
  return label;
 }

 private release(n:Npc,completed=false){
  const job=this.recovering.get(n);
  if(job&&n.state==='distracted'&&n.goal===job.goal){
   n.state='patrol';n.goal=null;n.arrived=false;
  }
  if(job){
   if(n.coinPickup===job.lift)n.coinPickup=null;
   if(job.drop.beingLiftedBy===n)delete job.drop.beingLiftedBy;
   const incidents=this.combat.director.incidents;
   if(completed)incidents.end(job.drop,'completed',job.drop.pos,n.id);
   else incidents.write(incidents.identify(job.drop,'weapon',job.drop.gun.id),'released',job.drop.pos,n.id);
  }
  this.recovering.delete(n);
 }

 /** E13 (2026-12-01): a guard who cannot reach the gun asks the nearest free colleague in radio range to fetch it. */
 private askColleague(n:Npc,drop:Dropped,time:number){
  const d=this.combat.director,ref=d.incidents.identify(drop,'weapon',drop.gun.id);
  const other=d.npcs.filter(g=>g!==n&&g.guard&&g.active&&!g.busy&&!g.scriptedGoal&&['patrol','curious'].includes(g.state)&&
   d.board.free(g.id,ref.id)&&(this.retry.get(drop)?.get(g)??0)<=time&&distance(g.pos,n.pos)<=d.rules.radio&&
   !this.m4.checkpoints.some(c=>c.guardId===g.id&&distance(c,drop.pos)>=this.m4.rules.guardRadius))
   .sort((a,b)=>distance(a.pos,drop.pos)-distance(b.pos,drop.pos))[0];
  if(other)d.board.request(d.incidents,ref,n.id,drop.pos,other.id,'radio');
 }

 private seesFloor(n:Npc,drop:Dropped){
  const d=this.combat.director,{pos}=drop,range=distance(n.pos,pos);
  if(Math.abs(n.pos.y-pos.y)>.35)return false;
  const vision=n.vision(d.rules),{peripheral,touch,eye}=d.rules.vision;
  const facing=(pos.x-n.pos.x)*Math.sin(n.heading)+(pos.z-n.pos.z)*Math.cos(n.heading);
  if(range>touch&&!(range<=vision.range&&facing>=range*Math.cos(vision.half*Math.PI/180))
                &&!(range<=peripheral.range&&facing>=range*Math.cos(peripheral.half*Math.PI/180)))return false;
  const from={...n.pos,y:n.pos.y+eye},to={...pos,y:pos.y+.05};
  return segmentClear(d.boxes,from,to)&&!n.crowdOcclusion?.(from,to);
 }

 private approach(n:Npc,drop:Dropped):Position|null{
  const {nav}=this.combat.director,{pos}=drop;
  if(this.canGrab(n.pos,pos)||nav.clear(n.pos,pos))return pos;
  const end=nav.find(n.pos,pos)?.at(-1);
  return end&&this.canGrab(end,pos)?end:null;
 }

 private canGrab(from:Position,to:Position){
  return distance(from,to)<GRAB_RANGE&&Math.abs(from.y-to.y)<.35&&
   segmentClear(this.combat.director.boxes,{...from,y:from.y+.32},{...to,y:to.y+.05});
 }

 private defer(n:Npc,drop:Dropped,time:number){
  const deferred=this.retry.get(drop)??new Map<Npc,number>();
  deferred.set(n,time+this.combat.director.rules.timers.noiseLook);
  this.retry.set(drop,deferred);
  this.release(n);
 }

 step(time:number){
  if(!this.combat.dropped.length&&!this.recovering.size)return;
  const scan=time>=this.nextScan;
  if(scan)this.nextScan=time+this.scanSeconds;
  const d=this.combat.director;
  for(const [n,job] of this.recovering){
   const {drop,goal,lift}=job;
   const index=this.combat.dropped.indexOf(drop);
   if(index<0||!n.active||n.busy||n.state!=='distracted'||n.goal!==goal){
    // E10/05-12 (2026-12-01): called away for a moment (a coin, a look round), the guard comes back to the gun.
    const interrupted=index>=0&&n.active&&!n.busy&&['curious','distracted','investigate'].includes(n.state);
    this.release(n);if(index<0)d.incidents.end(drop,'cancelled',drop.pos);
    else if(interrupted)d.board.pause(d.incidents.identify(drop,'weapon',drop.gun.id),n.id);
    continue;}
   if(lift){
    if(!drop.beingLiftedBy&&!this.canGrab(n.pos,drop.pos)){this.defer(n,drop,time);continue;}
    n.timer=Math.max(n.timer,.4);
    lift.progress=Math.min(1,(time-lift.started)/COIN_PICKUP_SECONDS);
    if(lift.progress>=COIN_GRASP)drop.beingLiftedBy=n;
    if(lift.progress>=1){
     this.combat.dropped.splice(index,1);
     this.release(n,true);
     this.onReaction?.(n,drop,'collect');
     this.onCollected?.(n,drop);
    }
    continue;
   }
   if(!scan)continue;
   if(!n.coinPickup&&this.canGrab(n.pos,drop.pos)&&this.seesFloor(n,drop)){
    n.arrived=true;n.speed=0;n.timer=Math.max(n.timer,.4);
    if(distance(n.pos,drop.pos)>.04)n.heading=Math.atan2(drop.pos.x-n.pos.x,drop.pos.z-n.pos.z);
    n.scanBase=n.heading;n.scanT=0;
    job.lift={at:{...drop.pos,y:drop.pos.y+.03},progress:0,started:time};
    n.coinPickup=job.lift;
   }else if(n.arrived){this.defer(n,drop,time);this.askColleague(n,drop,time);}
  }
  if(!scan)return;
  for(const drop of this.combat.dropped){
   if(drop.stocked)continue;
   if([...this.recovering.values()].some(job=>job.drop===drop))continue;
   // The checkpoint attendant can recover nearby evidence while still covering the entrance.
   const deferred=this.retry.get(drop);
   // 2026-12-01: one job at a time across every kind (E07/06-21); a gun let go for a moment waits for the same guard
   // (E10); a guard who was asked by a colleague goes without having seen it (E13).
   const ref=d.incidents.peek(drop),board=d.board;
   const waiting=ref&&board.waitingFor(ref.id,id=>d.npcs.some(n=>n.id===id&&n.active&&!n.busy&&!['alert','search','combat'].includes(n.state)));
   const asked=ref?board.asked(ref.id):[];
   const told=(n:Npc)=>n.id===waiting||asked.includes(n.id);
   const rank=(n:Npc)=>n.id===waiting?0:asked.includes(n.id)?1:2;
   const candidates=d.npcs.filter(n=>n.guard&&n.active&&!n.busy&&!n.scriptedGoal&&['patrol','curious'].includes(n.state)&&
    (deferred?.get(n)??0)<=time&&board.free(n.id,ref?.id)&&(!waiting||n.id===waiting)&&(told(n)||this.seesFloor(n,drop))&&
    !this.m4.checkpoints.some(c=>c.guardId===n.id&&distance(c,drop.pos)>=this.m4.rules.guardRadius))
    .sort((a,b)=>rank(a)-rank(b)||distance(a.pos,drop.pos)-distance(b.pos,drop.pos));
   for(const guard of candidates){
    const at=this.approach(guard,drop);
    if(!at||!guard.hear(at,d.rules,true))continue;
    const incident=d.incidents.identify(drop,'weapon',drop.gun.id);
    if(!told(guard))d.incidents.write(incident,'noticed',drop.pos,guard.id,'sight');
    this.recovering.set(guard,{drop,goal:guard.goal});
    d.incidents.write(incident,'assigned',at,guard.id,'none',told(guard)?board.requester(incident.id):undefined);
    break;
   }
  }
 }
}
