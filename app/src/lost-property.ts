// 2026-12-01 round 2, HD18 (hitman-decisions.json): things left lying about. As in HITMAN, a thing on the floor is
// illegal (a weapon), suspicious (a case, a crowbar…) or harmless, by the item tables' legality (items.ts):
// - illegal: a bystander who sees it does not touch it but walks to the nearest guard and tells them (one bystander per
//   thing, HD30); a guard who sees it, or was told, picks it up;
// - suspicious: a guard who sees it picks it up; bystanders leave it;
// - harmless: nobody minds it.
// What a guard picks up is carried to the stage's itemStorage (HD19, stage-storage.ts) and left there, where the agent
// can take it back. Only things the agent left count: what the stage placed (its world items, the guns it stocks or
// the loadout stashes) belongs where it is. Ownership, theft and handing things between people are not made (HD18).
// Guns keep their own pickup (engine/weapons.ts, which already sends a guard who sees one or is asked); this adds the
// bystander's errand for them and the walk to storage after.
import type {Director,Npc} from './ai.ts';
import type {CombatSystem,Dropped} from './combat.ts';
import type {DetectionSystem} from './detection.ts';
import type {ClubWeapons} from './engine/weapons.ts';
import type {IncidentRef} from './incidents.ts';
import {heldOver} from './incident-priority.ts';
import {incidentRules} from './incident-rules.ts';
import type {ItemMaster} from './items.ts';
import {segmentClear} from './sight.ts';
import type {StoragePlace} from './stage-storage.ts';
import type {Position} from './world.ts';

export type LostClass='illegal'|'suspicious'|'harmless';
/** HD18: how a thing left on the floor is treated. Unknown things are harmless; guns are illegal. */
export function lostClass(items:ItemMaster,id:string):LostClass{
 const l=items[id]?.legality;return l==='illegal'?'illegal':l==='suspicious'?'suspicious':'harmless';
}

type FloorItem=DetectionSystem['floor'][number];
type Thing={kind:'gun';drop:Dropped}|{kind:'item';entry:FloorItem};
type Carry={guard:Npc;thing:Thing;phase:'fetch'|'lift'|'carry';ref:IncidentRef;elapsed:number;goal:Position};
type Errand={walker:Npc;thing:Thing;ref:IncidentRef;guard?:Npc};
const flat=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const REACH=1.5,GRAB=.9,SCAN=.5;

export class LostProperty{
 private readonly placed=new Set<number>();
 /** Floor entries (detection) and guns left in the storage place by a guard. */
 private readonly stored=new Set<number|Dropped>();
 private readonly carries=new Map<Npc,Carry>();
 private readonly errands=new Map<Npc,Errand>();
 private readonly told=new Set<object>();
 private clock=0;
 private readonly director:Director;private readonly detection:DetectionSystem;private readonly combat:CombatSystem;
 private readonly items:ItemMaster;readonly storage:StoragePlace;
 constructor(director:Director,detection:DetectionSystem,combat:CombatSystem,weapons:ClubWeapons|undefined,items:ItemMaster,storage:StoragePlace){
  this.director=director;this.detection=detection;this.combat=combat;this.items=items;this.storage=storage;
  for(const f of detection.floor)this.placed.add(f.key);
  if(weapons)weapons.onCollected=(n,drop)=>this.carryAway(n,{kind:'gun',drop});
 }
 private ref(thing:Thing){
  const d=this.director.incidents;
  return thing.kind==='gun'?d.identify(thing.drop,'weapon',thing.drop.gun.id):
   d.identify(thing.entry,lostClass(this.items,thing.entry.item)==='illegal'?'weapon':'item',thing.entry.item);
 }
 private at(thing:Thing){return thing.kind==='gun'?thing.drop.pos:thing.entry.pos;}
 private present(thing:Thing){return thing.kind==='gun'?this.combat.dropped.includes(thing.drop):this.detection.floor.includes(thing.entry);}
 /** What is lying about that someone should mind, with its class. */
 things():{thing:Thing;cls:LostClass}[]{
  const out:{thing:Thing;cls:LostClass}[]=[];
  for(const drop of this.combat.dropped)if(!drop.stocked&&!this.stored.has(drop))out.push({thing:{kind:'gun',drop},cls:'illegal'});
  for(const entry of this.detection.floor)if(!this.placed.has(entry.key)&&!this.stored.has(entry.key)){const cls=lostClass(this.items,entry.item);if(cls!=='harmless')out.push({thing:{kind:'item',entry},cls});}
  return out;
 }
 /** Sees a thing on the floor (in the cone, nothing in between), as engine/weapons.ts judges a gun on the floor. */
 sees(n:Npc,pos:Position){
  const d=this.director,range=flat(n.pos,pos);
  if(Math.abs(n.pos.y-pos.y)>.5)return false;
  const v=n.vision(d.rules),{touch,eye}=d.rules.vision;
  const facing=(pos.x-n.pos.x)*Math.sin(n.heading)+(pos.z-n.pos.z)*Math.cos(n.heading);
  if(range>touch&&!(range<=v.range&&facing>=range*Math.cos(v.half*Math.PI/180)))return false;
  const from={...n.pos,y:n.pos.y+eye},to={...pos,y:pos.y+.05};
  return segmentClear(d.boxes,from,to)&&!n.crowdOcclusion?.(from,to);
 }

 step(dt:number){
  if((this.clock-=dt)<=0){this.clock=SCAN;this.scan();}
  this.stepErrands();
  this.stepCarries(dt);
 }

 private free(n:Npc){return n.active&&!n.busy&&!n.scriptedGoal&&!this.carries.has(n)&&!this.errands.has(n)&&n.state==='patrol';}
 private scan(){
  const d=this.director,busy=new Set<object>([...this.carries.values(),...this.errands.values()].map(j=>j.thing.kind==='gun'?j.thing.drop:j.thing.entry));
  for(const {thing,cls} of this.things()){
   const key=thing.kind==='gun'?thing.drop:thing.entry;if(busy.has(key))continue;
   const at=this.at(thing);
   // A guard who sees a thing he should not leave (a gun goes through engine/weapons.ts instead).
   if(thing.kind==='item'){
    const guard=d.npcs.filter(g=>g.guard&&!g.holdsPost&&this.free(g)&&!heldOver(d.board,g.id,'item')&&this.sees(g,at)).sort((a,b)=>flat(a.pos,at)-flat(b.pos,at))[0];
    if(guard){this.fetch(guard,thing,'sight');continue;}
   }
   // A bystander who sees an illegal thing goes to tell a guard; only one per thing, and only until a guard knows.
   if(cls!=='illegal'||this.told.has(key))continue;
   const ref=this.ref(thing);
   if(d.board.known(ref.id,id=>d.npcs.some(g=>g.guard&&g.id===id)))continue;
   const walker=d.npcs.filter(n=>!n.guard&&!n.target&&this.free(n)&&this.sees(n,at)).sort((a,b)=>flat(a.pos,at)-flat(b.pos,at))[0];
   if(!walker)continue;
   d.incidents.write(ref,'noticed',at,walker.id,'sight');
   this.errands.set(walker,{walker,thing,ref});this.told.add(key);
  }
 }
 private nearestGuard(n:Npc){
  return this.director.npcs.filter(g=>g.guard&&g.active&&!g.busy&&!['combat','alert','search'].includes(g.state)).sort((a,b)=>flat(a.pos,n.pos)+Math.abs(a.pos.y-n.pos.y)*20-flat(b.pos,n.pos)-Math.abs(b.pos.y-n.pos.y)*20)[0];
 }
 private stepErrands(){
  const d=this.director;
  for(const e of [...this.errands.values()]){
   const n=e.walker,g=this.nearestGuard(n);
   if(!n.active||n.busy||!['patrol','distracted'].includes(n.state)||!g||!this.present(e.thing)){this.endErrand(e);continue;}
   n.state='distracted';n.goal={...g.pos};n.arrived=false;n.timer=1;
   if(flat(n.pos,g.pos)>REACH||Math.abs(n.pos.y-g.pos.y)>1)continue;
   // Told: the guard is asked to take it (a gun: engine/weapons.ts sends him; anything else: this file).
   const at=this.at(e.thing);
   d.board.request(d.incidents,e.ref,n.id,at,g.id,'none');
   g.learn({eventType:'report',estimatedOrigin:{...at},confidence:.6,observedAt:d.time,sourceNpcId:n.id,incidentId:e.ref.id,sense:'told'});
   if(e.thing.kind==='item'&&this.free(g))this.fetch(g,e.thing,'none');
   this.endErrand(e);
  }
 }
 private endErrand(e:Errand){this.errands.delete(e.walker);if(e.walker.state==='distracted'){e.walker.state='patrol';e.walker.goal=null;}}

 private fetch(guard:Npc,thing:Thing,sense:'sight'|'none'){
  const d=this.director,ref=this.ref(thing),at=this.at(thing);
  if(!guard.hear(at,d.rules,true))return;
  if(sense==='sight')d.incidents.write(ref,'noticed',at,guard.id,'sight');
  d.incidents.write(ref,'assigned',at,guard.id,'none',d.board.requester(ref.id));
  this.carries.set(guard,{guard,thing,phase:'fetch',ref,elapsed:0,goal:guard.goal!});
 }
 /** A guard holding a thing (a gun from engine/weapons.ts, or one he lifted here) takes it to the storage place. */
 private carryAway(guard:Npc,thing:Thing){
  const d=this.director,ref=thing.kind==='gun'?d.incidents.identify({},'weapon','store:'+thing.drop.gun.id):this.ref(thing);
  guard.state='distracted';guard.suspicion=0;guard.goal={x:this.storage.x,y:this.storage.y,z:this.storage.z};guard.arrived=false;guard.timer=1;
  if(thing.kind==='gun')d.incidents.write(ref,'assigned',guard.pos,guard.id);
  this.carries.set(guard,{guard,thing,phase:'carry',ref,elapsed:0,goal:guard.goal});
 }
 private stepCarries(dt:number){
  const d=this.director,r=incidentRules(d.rules.incidents);
  for(const c of [...this.carries.values()]){
   const g=c.guard,on=g.active&&!g.busy&&g.state==='distracted'&&g.goal===c.goal;
   if(c.phase!=='carry'){
    if(!on||!this.present(c.thing)){this.drop(c,false);continue;}
    if(c.phase==='fetch'){if(g.arrived&&flat(g.pos,this.at(c.thing))<GRAB){c.phase='lift';c.elapsed=0;}else continue;}
    g.speed=0;g.timer=Math.max(g.timer,2*dt);
    if((c.elapsed+=dt)<r.pickupSeconds)continue;
    if(c.thing.kind==='item'){const i=this.detection.floor.indexOf(c.thing.entry);if(i>=0)this.detection.floor.splice(i,1);}
    this.carries.delete(g);this.carryAway(g,c.thing);continue;
   }
   if(!on){this.drop(c,true);continue;}
   if(!g.arrived||flat(g.pos,this.storage)>1.2)continue;
   // Left on the shelf: the agent may take it back from there.
   const at={x:this.storage.x,y:this.storage.y,z:this.storage.z};
   if(c.thing.kind==='gun'){const drop:Dropped={...c.thing.drop,pos:at,stocked:true};this.combat.dropped.push(drop);this.stored.add(drop);}
   else{this.detection.place(c.thing.entry.item,at,c.thing.entry.contents??null);this.stored.add(this.detection.floor.at(-1)!.key);}
   this.carries.delete(g);
   d.incidents.write(c.ref,'completed',at,g.id);
  }
 }
 /** Drawn off: a thing already in hand is put down where the guard stands; the job is let go. */
 private drop(c:Carry,held:boolean){
  const d=this.director,g=c.guard;this.carries.delete(g);
  if(held){const at={...g.pos};
   if(c.thing.kind==='gun')this.combat.dropped.push({...c.thing.drop,pos:at});
   else this.detection.place(c.thing.entry.item,at,c.thing.entry.contents??null);
   d.incidents.write(c.ref,'cancelled',at,g.id);
  }else d.incidents.write(c.ref,'released',this.at(c.thing),g.id);
 }
 snapshot(){return {stored:this.stored.size,carrying:[...this.carries.values()].map(c=>({guard:c.guard.id,phase:c.phase,thing:c.thing.kind==='gun'?c.thing.drop.gun.id:c.thing.entry.item})),
  errands:[...this.errands.values()].map(e=>({by:e.walker.id,thing:e.thing.kind==='gun'?e.thing.drop.gun.id:e.thing.entry.item}))};}
}
