// 2026-11-10 (Issue #1): HITMAN's VIP protection as a shared engine part (moved out of club/chances.ts). Which NPC is
// protected, who their escort is, the safe rooms and every number come from the map's data (club: club-stage3.json
// `vip`). Parts switched off in the data (`escape`, `searchEnforcers` in the club) stay off.
//  - lockdown: a shot, a scream, a body or a crime near the target sends them to the farther safe room, up to `guards`
//    guards (their escort first) take the posts round it, and after `holdSeconds` everyone goes back to the schedule.
//  - escortCheck: the target down (dead or out cold): after `seconds` the nearest guard goes to look; if the body is
//    still not found, `widenGuards` more search round the spot.
//  - while holding (2026-12-01, A16/A17): trouble near the safe room itself moves everyone to the other room
//    (`relocateRadius`, at most `maxMoves` times); any other alarm the target hears keeps them in for `extendSeconds` more.
//  - escape (off in the club): after `afterLockdowns` lockdowns the target runs for `exit` instead; reaching it fails.
//  - searchEnforcers (on in the club since 2026-11-10): a dead or unconscious body found (not an accident) makes every
//    guard see through every outfit for a while (HD16).
import type {Director,Npc} from '../ai.ts';
import type {M3System} from '../m3.ts';
import type {MissionClock} from '../schedule.ts';
import type {MissionEvents} from '../events.ts';
import type {Position} from '../world.ts';
import type {Errands} from './errands.ts';
import type {ActorState} from '../schedule.ts';
import {EscortRules,type EscortWait,type Formation} from './escort.ts';

export type SafeRoom={id:string;label:string;at:Position;posts:Position[]};
export type VipConfig={
 /** The protected NPC and their escort (NPC ids of the map). */
 target:string;escort?:string;
 lockdown:{enabled:boolean;guards:number;guardRadius:number;gunshotSmall:number;gunshotLoud:number;screamRadius:number;holdSeconds:number;rooms:SafeRoom[];
  /** Trouble this close to the safe room in use sends the target to another room (2026-12-01). */
  relocateRadius?:number;maxMoves?:number;
  /** Another alarm while holding keeps the lockdown going at least this long from then. */
  extendSeconds?:number};
 escortCheck:{enabled:boolean;seconds:number;widenSeconds:number;widenGuards:number;widenRadius:number};
 escape:{enabled:boolean;afterLockdowns:number;exit:Position};
 searchEnforcers:{enabled:boolean;seconds:number};
 /** 2026-12-01 (engine/escort.ts): where the escort waits while the target is at a place, more guards walking round
  *  the target, and the escort going to look for a target out of sight for `seconds`. */
 waits?:EscortWait[];formation?:Formation;missing?:{seconds:number;radius:number};
};
export type AlarmReason='gunshot'|'scream'|'body'|'witness';
const SOURCE='vip';

export class VipProtection{
 readonly target:Npc;readonly escort:Npc|undefined;
 escaped=false;
 private lockdown:{room:SafeRoom;posts:Map<Npc,Position>;holdUntil:number|null;moves:number}|null=null;
 private lockdowns=0;
 private down:{pos:Position;time:number;phase:number}|null=null;
 private fleeing=false;
 private searchUntil=-Infinity;
 private readonly searchFaces=new Map<Npc,string[]>();
 /** The calm-time rules (escort waits, formation, the escort missing the target), if the data has any. */
 readonly escortRules:EscortRules|null;
 /** Called before the target runs (the map ends its own scenes then), and for the lines shown on screen. */
 onLockdown?:()=>void;
 private readonly director:Director;private readonly m3:M3System;private readonly clock:MissionClock;private readonly errands:Errands;
 readonly config:VipConfig;private readonly flag:(id:string,reason?:string)=>void;private readonly say:(text:string)=>void;
 constructor(director:Director,m3:M3System,clock:MissionClock,events:MissionEvents,errands:Errands,config:VipConfig,
  flag:(id:string,reason?:string)=>void,say:(text:string)=>void,state:(id:string)=>ActorState|undefined=()=>undefined){
  this.director=director;this.m3=m3;this.clock=clock;this.errands=errands;this.config=config;this.flag=flag;this.say=say;
  const find=(id:string)=>director.npcs.find(n=>n.id===id);
  const target=find(config.target);if(!target)throw new Error('要人のNPCがありません: '+config.target);
  this.target=target;this.escort=config.escort?find(config.escort):undefined;
  const v=config,minders=v.missing&&this.escort?[{who:this.escort.id,of:v.target,...v.missing}]:[];
  this.escortRules=v.waits?.length||v.formation||minders.length?new EscortRules(director,errands,{target:v.target,escort:this.escort?.id,waits:v.waits,formation:v.formation,minders},state,flag,say):null;
  events.on(e=>{if(e.type==='body.found'&&e.judgement!=='accident'&&config.searchEnforcers.enabled)this.startSearch();});
 }
 get lockedDown(){return !!this.lockdown;}
 /** HD16's search is on: every guard sees through every outfit (engine/duties.ts: no blending meanwhile). */
 get searching(){return this.clock.elapsed<this.searchUntil;}
 /** A body found by the target or their escort alarms them (the engine calls this from m3.onFound). */
 bodyFound(_body:Npc,witness:Npc){if(witness===this.target||witness===this.escort)this.alarm(_body.pos,'body');}
 /** Something near the target: a shot (kind small/loud), a crowd's scream, a body, the target seeing a crime. */
 alarm(at:Position,reason:AlarmReason,kind:'small'|'loud'='small'){
  const l=this.config.lockdown,n=this.target;
  if(!l.enabled||n.life!=='active'||this.fleeing)return;
  const range=reason==='gunshot'?(kind==='small'?l.gunshotSmall:l.gunshotLoud):reason==='scream'?l.screamRadius:Infinity;
  if(Math.hypot(n.pos.x-at.x,n.pos.z-at.z)>range||Math.abs(n.pos.y-at.y)>4)return;
  if(this.lockdown){this.reconsider(at,reason);return;}
  if(n.busy)return;
  this.startLockdown(at,reason);
 }
 /** How far a safe room is from trouble (a floor apart counts as ten metres). */
 private away(r:SafeRoom,at:Position){return Math.hypot(r.at.x-at.x,r.at.z-at.z)+Math.abs(r.at.y-at.y)/3.5*10;}
 /** A new alarm while locked down (2026-12-01): move away from trouble at the room, else stay in longer. */
 private reconsider(at:Position,reason:string){
  const l=this.lockdown!,v=this.config.lockdown,n=this.target,time=this.clock.elapsed;
  if(v.relocateRadius!==undefined&&l.moves<(v.maxMoves??1)&&this.away(l.room,at)<=v.relocateRadius){
   const other=v.rooms.filter(r=>r!==l.room&&this.away(r,at)>v.relocateRadius!).sort((a,b)=>this.away(b,at)-this.away(a,at))[0];
   if(other){
    this.assign(other,l.posts.keys());
    l.room=other;l.holdUntil=null;l.moves++;
    this.flag('vip_relocate',reason);
    this.say(`${n.label}が${other.label}へ移る。警備が付いていく。`);
    return;
   }
  }
  if(v.extendSeconds&&l.holdUntil!==null&&time+v.extendSeconds>l.holdUntil){
   l.holdUntil=time+v.extendSeconds;
   this.flag('vip_hold_extended',reason);
  }
 }
 /** The target runs to `room`; the guards given take its posts, facing out. */
 private assign(room:SafeRoom,guards:Iterable<Npc>){
  const n=this.target,d=this.director,posts=new Map<Npc,Position>();
  n.state='flee';n.goal={...room.at};n.arrived=false;n.timer=1e9;n.suspicion=0;
  [...guards].forEach((m,i)=>{
   const post=this.free(room.posts[i%room.posts.length]);if(!post)return;
   m.state='patrol';m.goal=null;m.arrived=false;m.suspicion=Math.min(m.suspicion,d.rules.thresholds.curious-1);
   this.errands.send(m,SOURCE,post,'idle',Math.atan2(post.x-room.at.x,post.z-room.at.z));
   posts.set(m,post);
  });
  if(this.lockdown){
   for(const m of this.lockdown.posts.keys())if(!posts.has(m))this.errands.release(m,SOURCE);
   this.lockdown.posts=posts;
  }
  return posts;
 }
 private startLockdown(at:Position,reason:string){
  const v=this.config,n=this.target,d=this.director;
  this.onLockdown?.();
  if(v.escape.enabled&&this.lockdowns>=v.escape.afterLockdowns){
   n.state='flee';n.goal={...v.escape.exit};n.arrived=false;n.timer=1e9;n.suspicion=0;this.fleeing=true;
   this.flag('target_fleeing',reason);this.say(`${n.label}が車へ逃げ出した！`);return;
  }
  // The safe room farther from the trouble.
  const room=[...v.lockdown.rooms].sort((a,b)=>this.away(b,at)-this.away(a,at))[0];
  if(!room)return;
  // The target runs there (the flee state keeps them from starting another lockdown on the way).
  const dist=(m:Npc)=>Math.hypot(m.pos.x-n.pos.x,m.pos.z-n.pos.z);
  const guards=d.npcs.filter(m=>m.active&&!m.busy&&m.guard&&m.state!=='combat'&&dist(m)<v.lockdown.guardRadius)
   .sort((a,b)=>(a===this.escort?-1:b===this.escort?1:0)||dist(a)-dist(b)).slice(0,v.lockdown.guards);
  const posts=this.assign(room,guards);
  this.lockdown={room,posts,holdUntil:null,moves:0};this.lockdowns++;
  this.flag('vip_lockdown',reason);
  this.say(`${n.label}が${room.label}へ避難する。警備が囲んでいる。`);
 }
 /** A standing spot at or near `at` (posts may sit on furniture once the layout moves). */
 free(at:Position):Position|null{
  const w=this.director.world;
  for(let r=0;r<=1.2;r+=.4)for(let k=0;k<(r?8:1);k++){
   const x=at.x+Math.sin(k*Math.PI/4)*r,z=at.z+Math.cos(k*Math.PI/4)*r,y=w.surface(x,z,at.y);
   if(y!==null&&!w.blocked(x,y,z))return {x,y,z};
  }
  return null;
 }
 private endLockdown(){
  if(!this.lockdown)return;
  this.errands.releaseAll(SOURCE);
  const n=this.target;if(n.active&&n.state==='flee'){n.state='patrol';n.goal=null;n.arrived=false;}
  this.lockdown=null;
  this.flag('vip_lockdown_end');
 }
 step(time:number){
  const v=this.config,n=this.target,d=this.director,l=this.lockdown;
  // A stalled path sets arrived even when the target is still outside the safe room or exit.
  if(n.active&&n.arrived&&(l?.holdUntil===null||this.fleeing&&!this.escaped)
   &&(n.navigationStatus==='blocked'||n.navigationStatus==='no-route'))n.arrived=false;
  if(l){
   if(n.life!=='active')this.endLockdown();
   else if(l.holdUntil===null&&Math.hypot(n.pos.x-l.room.at.x,n.pos.z-l.room.at.z)<1&&Math.abs(n.pos.y-l.room.at.y)<.5)l.holdUntil=time+v.lockdown.holdSeconds;
   else if(l.holdUntil!==null&&time>=l.holdUntil)this.endLockdown();
   // Nothing else moves them while running or holding (a flee that ended early is put back on course).
   else if(n.state!=='flee'){n.state='flee';n.goal={...l.room.at};n.arrived=l.holdUntil!==null;n.timer=1e9;}
  }
  this.escortRules?.step(time,!!this.lockdown||this.fleeing||n.life!=='active');
  // The target noticed a crime themselves (the AI put them in 'report').
  if(!this.lockdown&&n.active&&(n.state==='report'||n.witness))this.alarm(n.pos,'witness');
  if(this.fleeing&&n.active&&!this.escaped&&Math.hypot(n.pos.x-v.escape.exit.x,n.pos.z-v.escape.exit.z)<1.2){this.escaped=true;this.flag('target_escaped');}
  const c=v.escortCheck;
  if(c.enabled&&n.life!=='active'){
   if(!this.down)this.down={pos:{...n.pos},time,phase:0};
   const dn=this.down,found=this.m3.deadFound.has(n.id)||this.m3.unconsciousFound.has(n.id);
   const gap=(m:Npc)=>Math.hypot(m.pos.x-dn.pos.x,m.pos.z-dn.pos.z);
   const guards=()=>d.npcs.filter(m=>m.active&&!m.busy&&m.guard&&['patrol','curious','distracted'].includes(m.state))
    .sort((a,b)=>(a===this.escort?-1:b===this.escort?1:0)||gap(a)-gap(b));
   if(found)dn.phase=Math.max(dn.phase,2);
   else if(dn.phase===0&&time>=dn.time+c.seconds){
    dn.phase=1;const g=guards()[0];
    if(g){this.errands.clear(g);g.radio(dn.pos,d.rules);this.flag('vip_check',g.id);this.say(`${g.label}が${n.label}の様子を見に行く。`);}
   }else if(dn.phase===1&&time>=dn.time+c.seconds+c.widenSeconds){
    dn.phase=2;
    guards().slice(0,c.widenGuards).forEach((g,i)=>{
     const a=i*2.4+1,spot=this.free({x:dn.pos.x+Math.sin(a)*c.widenRadius,y:dn.pos.y,z:dn.pos.z+Math.cos(a)*c.widenRadius})??dn.pos;
     this.errands.clear(g);g.radio(spot,d.rules);
    });
    this.flag('vip_search');this.say(`警備が${n.label}を探している。`);
   }
  }
  if(this.searchFaces.size&&time>=this.searchUntil){
   for(const [g,added] of this.searchFaces)for(const o of added){const i=g.knowsFaces.indexOf(o);if(i>=0)(g.knowsFaces as string[]).splice(i,1);}
   this.searchFaces.clear();
  }
 }
 private startSearch(){
  const d=this.director,outfits=Object.keys(d.rules.disguises);
  this.searchUntil=this.clock.elapsed+this.config.searchEnforcers.seconds;
  for(const g of d.npcs)if(g.guard&&g.active){
   const added=outfits.filter(o=>!g.knowsFaces.includes(o));
   (g.knowsFaces as string[]).push(...added);
   this.searchFaces.set(g,[...(this.searchFaces.get(g)??[]),...added]);
  }
  this.flag('search_enforcers');
 }
}
