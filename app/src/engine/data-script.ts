// 2026-12-01: a map's mission script written as data.
//
// Before this, every chance needed its own state machine in TypeScript (the club's drop and meeting: club/chances.ts,
// 12 KB for two chances). The engine parts were already shared (errands, VIP protection, hold-E spots, the target
// watch); what each map still wrote by hand was the glue: when a scene starts, where people walk, what has to be true
// to go on, what happens at the end. That glue is now data, read by DataScript below. A new map gives it a JSON file
// and gets a full MissionScript; the scenario check (scripts/scenario-check.ts) reads the same file.
//
// The data (all parts optional):
//   points     named positions: {"kitchen": {"x":5.35,"y":0,"z":33.1}}. Anywhere a point is wanted, a name from here
//              or from the map's schedule places, or an {x,y,z} written in place.
//   conds      named conditions, used as {"is": "unsafe"}.
//   heard      what a heard line does: {"drop_tech": [{"flag":"drop_tech"}, {"discover":"drop_clue"}]}.
//   acts       hold-E spots (engine/hold-actions.ts), and holds: per spot, why it is blocked now and what it does.
//   scenes     scenes that take people off their schedule (below).
//   display    how each chance's line on the HUD follows the scenes.
//   vip, watch the target's protection (engine/vip.ts) and who the target watch follows (engine/target-watch.ts).
//              vip.waits / vip.formation / vip.missing: the calm-time escort rules (engine/escort.ts).
//   evacuation where bystanders and the crowd run when there is shooting (engine/evacuation.ts).
//   jobs       work the map's state hands out, with stand-ins (engine/jobs.ts).
//   standIns   who takes over a scene's orders for someone who is down: {"dj": ["technician"]}.
//   minders    who keeps an eye on whom: [{"who": npc, "of": npc, "seconds": 20, "radius": 12}] (engine/escort.ts).
//   darkWhile  zones that stay dark while a condition holds (the timed kind is the "dark" effect).
//   duties     2026-12-01 (HD21, engine/duties.ts): blend-in spots per outfit, and the hold-E acts each outfit may do in
//              view: {"blend": [BLEND_ spots], "acts": {"drop_lights": ["technician"]}}.
//
// A scene: {"starts": [...], "stages": [...]}. One scene runs at a time.
//   starts  {"every": [720, 1440], "lead": 100, "grace": 10}: each loop, `lead` seconds before each time (the scene's
//           "due"), if no scene is running. {"once": 1080, ...}: the same, only in the first loop, and it replaces a
//           running scene. "if": only when this holds. "blockedIf" + "onBlocked": the start is used up and the
//           effects run instead (the meeting is called off when the investor is wary).
//           "delayIf" + "delayBy" (+ "maxDelays", "onDelayed"): the start is put off by delayBy seconds while this
//           holds (2026-12-01, 05-14: a show waits for the lights), at most maxDelays times (default 1).
//   stages  in order. "enter": effects on arriving at the stage. "next": go on when all of {"arrived": npc} (at the
//           place the scene last sent them), {"due": seconds} (the clock is at due + seconds) and {"seconds": n} (n
//           seconds in the stage) hold. "stop": [{"if": cond, "then": effects}]: the first that holds ends the scene.
//   The scene's own orders end with it and everyone goes back to their schedule (engine/errands.ts).
//
// Conditions (several keys in one object must all hold): flag, noFlag, is (a named condition), alertAtLeast,
// active / calm / busy (an NPC id; calm = on their rounds and not busy), state {npc, is}, disguise [ids],
// elapsedAtLeast, late (seconds past the scene's due), sinceStage (seconds in the current stage), scene (that scene
// is running) with stageAtLeast / stageBelow, all, any, not. 2026-12-01: between [from, to] (the time of the loop, in
// seconds; from > to wraps past the end), heard (a conversation or clue heard), happened (an event type such as
// "body.found", or "type:id"), down (an NPC id: out cold or dead), job (that job is wanted now).
//
// Effects (run in this order when one object has several): order {npc, to, do?, heading?} (or a list),
// release (npc), act {npc, do} (start an animation now), flag (+ reason), kill {npc, method} (an accident: nobody is
// blamed), dark {zone, scale, seconds} or the name of one in "darkness", discover (a clue line counts as heard), start {scene, dueIn?, dueAt?} (due =
// the earlier of the two; a running scene of that id only moves its due), say, notice. {"if": cond, "then": [...],
// "else": [...]} chooses. 2026-12-01: unflag (the flag no longer holds; a job's repair), crowd {look, seconds?, radius?}
// (the crowd turns to a point: a show, an announcement), reopen (a hold-E spot id: it can be used again, as when someone
// puts back what the agent rigged). An order to someone who is down goes to their stand-in.
import {zoneAt,type Director,type Npc,type PlayerView} from '../ai.ts';
import type {M3System} from '../m3.ts';
import type {M4System} from '../m4.ts';
import type {MissionClock,ScheduleSystem} from '../schedule.ts';
import type {MissionEvents} from '../events.ts';
import {Chances,type ChancesData} from '../chances.ts';
import {judgeKill,markDead,type KillRecord} from '../kills.ts';
import {floorOf,type Position} from '../world.ts';
import {Errands} from './errands.ts';
import {VipProtection,type AlarmReason,type VipConfig} from './vip.ts';
import {HoldActions,type HoldSpot} from './hold-actions.ts';
import {KillEvents,TargetWatch} from './target-watch.ts';
import {EscortRules,type Minder} from './escort.ts';
import {Evacuation,type EvacuationData} from './evacuation.ts';
import {Jobs,type JobDef} from './jobs.ts';
import {publicAct,searching,type DutyData} from './duties.ts';

export type Point=string|Position;
export type Cond={
 held?:string;hasItem?:string;deviceBroken?:string;flag?:string;noFlag?:string;is?:string;alertAtLeast?:number;
 active?:string;calm?:string;busy?:string;state?:{npc:string;is:string};disguise?:string[];
 elapsedAtLeast?:number;late?:number;sinceStage?:number;
 between?:number[];heard?:string;happened?:string;down?:string;job?:string;
 scene?:string;stageAtLeast?:number;stageBelow?:number;
 all?:Cond[];any?:Cond[];not?:Cond;
};
export type Order={npc:string;to:Point;do?:string;heading?:number};
export type Effect={
 if?:Cond;then?:Effect[];else?:Effect[];
 order?:Order|Order[];release?:string;act?:{npc:string;do:string};
 giveItem?:string;consume?:string;poisonDoses?:number;flag?:string;reason?:string;kill?:{npc:string;method:string};dark?:string|Darkness;
 discover?:string;start?:{scene:string;dueIn?:number;dueAt?:number};say?:string;notice?:string;
 deviceFault?:{id:string;broken:boolean};unflag?:string;crowd?:{look:Point;seconds?:number;radius?:number};reopen?:string;
};
export type Darkness={zone:string;scale:number;seconds:number};
export type SceneStart={every?:number[];once?:number;lead:number;grace:number;if?:Cond;blockedIf?:Cond;onBlocked?:Effect[];
 delayIf?:Cond;delayBy?:number;maxDelays?:number;onDelayed?:Effect[]};
export type SceneStage={enter?:Effect[];next?:{arrived?:string;due?:number;seconds?:number};stop?:{if:Cond;then?:Effect[]}[]};
export type SceneDef={starts?:SceneStart[];stages:SceneStage[]};
export type HoldRules={blocked?:{if:Cond;text:string}[];done?:Effect[]};
export type ChanceDisplay={nextOf?:string;steps?:{if:Cond;text:string}[];noWaitIf?:Cond};
export type ScriptData={
 points?:Record<string,Position>;conds?:Record<string,Cond>;
 heard?:Record<string,Effect[]>;
 acts?:HoldSpot[];loot?:Record<string,string>;radius?:number;holds?:Record<string,HoldRules>;tampering?:string[];
 scenes?:Record<string,SceneDef>;display?:Record<string,ChanceDisplay>;
 /** Ends any running scene (the scene's target is down). */
 stopScenesIf?:Cond;
 vip?:VipConfig;watch?:string[];
 /** Who keeps an eye on whom (engine/escort.ts): out of sight for `seconds`, they go and look. */
 minders?:Minder[];
 evacuation?:EvacuationData;
 jobs?:Record<string,JobDef>;
 standIns?:Record<string,string[]>;
 darkWhile?:{if:Cond;zone:string;scale:number}[];
 /** Blend-in spots and the acts each outfit may do in view (engine/duties.ts). */
 duties?:DutyData;
 /** Named timed darkness for the "dark" effect ({"dark": "drop"}); the map's decoration may read its own keys too. */
 darkness?:Record<string,Darkness>;
 placeNames?:{id:string;zone:string;minZ?:number;maxZ?:number;minX?:number;maxX?:number}[];
 poison?:{item:string;doses:number};
 /** How long a reaction line stays on screen. */
 saySeconds?:number;
 /** The line when people gather round the fallen target ({label} is the target's name). */
 gatherText?:string;
};
export type ScriptParts={director:Director;m3:M3System;m4:M4System;clock:MissionClock;events:MissionEvents;schedule:ScheduleSystem};
type Running={id:string;stage:number;due:number;stageAt:number};

const SCENE='scene';
const formatTime=(time:number)=>`${Math.floor(time/60)}:${String(Math.floor(time%60)).padStart(2,'0')}`;

export class DataScript{
 readonly director:Director;readonly m3:M3System;readonly m4:M4System;readonly clock:MissionClock;readonly events:MissionEvents;
 readonly data:ScriptData;readonly chances:Chances;
 readonly flags=new Set<string>();readonly kills:KillRecord[]=[];
 readonly errands:Errands;readonly holds:HoldActions;readonly watch:TargetWatch;readonly vip:VipProtection|null;
 private readonly killEvents:KillEvents;
 private readonly minders:EscortRules|null;
 /** Ways out for bystanders and the crowd (the engine hands it to the crowd). */
 readonly evacuation:Evacuation|null;
 readonly jobs:Jobs|null;
 /** The crowd turns to look (the engine connects it to the crowd's glance). */
 consumeHeld?:(id:string)=>boolean;
 setDeviceFault?:(id:string,broken:boolean)=>boolean;
 isDeviceBroken?:(id:string)=>boolean;
 onCrowd?:(look:Position,seconds:number,radius:number)=>void;
 /** Events seen so far, by type and by type:id (for "happened"), and conversations heard. */
 private readonly happened=new Set<string>();
 private readonly heardIds=new Set<string>();
 private delayed:{id:string;start:SceneStart;due:number;count:number}[]=[];
 private readonly places:Record<string,Position>;
 scene:Running|null=null;
 /** Where the running scene last sent each NPC (for "arrived"). */
 private readonly sent=new Map<string,Position>();
 private readonly usedStarts=new Set<string>();
 private darkness:{zone:string;scale:number;until:number}[]=[];
 private lastDisguise='';
 private player:PlayerView|null=null;
 onTargetDown?:(at:Position,time:number)=>void;
 private readonly grantedItems=new Set<string>();
 poison:number;notices:string[]=[];reactionText='';reactionUntil=0;

 constructor(parts:ScriptParts,chances:ChancesData,data:ScriptData,extra:{clothes?:unknown[]}={}){
  const {director:d,m3,m4,clock:c,events:e,schedule}=parts;
  this.director=d;this.m3=m3;this.m4=m4;this.clock=c;this.events=e;this.data=data;this.places=schedule.places;
  this.chances=new Chances(chances,e);
  this.errands=new Errands(schedule);
  const state=(id:string)=>schedule.states.get(id);
  this.vip=data.vip?new VipProtection(d,m3,c,e,this.errands,data.vip,(id,reason)=>this.flag(id,reason),text=>this.say(text),state):null;
  this.evacuation=data.evacuation?.exits.length?new Evacuation(d,data.evacuation):null;
  this.jobs=data.jobs&&Object.keys(data.jobs).length?new Jobs(data.jobs,{
   test:c=>this.test(c as Cond),run:e=>this.run(e as Effect[]),point:p=>this.point(p),npc:id=>this.npc(id),
   flag:(id,reason)=>this.flag(id,reason),say:text=>this.say(text),disguise:()=>this.player?.disguise??this.m4.disguise},this.errands):null;
  this.minders=data.minders?.length?new EscortRules(d,this.errands,{minders:data.minders},state,(id,reason)=>this.flag(id,reason),text=>this.say(text)):null;
  if(this.vip)this.vip.onLockdown=()=>this.endScene();
  this.holds=new HoldActions((data.acts??[]).map(spot=>({...spot})),data.radius??1.3,()=>d.boxes,c,e);
  this.holds.heldItem=()=>m3.heldItem?.();
  this.holds.blocked=(spot,p)=>this.blockedText(spot,p);
  this.holds.onComplete=spot=>{this.flag(spot.id);this.run(data.holds?.[spot.id]?.done);};
  const watched=(data.watch??(this.vip?[this.vip.target.id]:[])).map(id=>this.npc(id));
  this.watch=new TargetWatch(d,this.errands,watched);
  this.watch.onGathered=(target,at,time)=>{this.say((data.gatherText??'{label}が倒れた。周りの人が驚いて駆け寄る。').replace('{label}',target.label));this.onTargetDown?.(at,time);};
  this.killEvents=new KillEvents(d,e);
  if(data.placeNames?.length)this.killEvents.placeOf=v=>{
   const zone=zoneAt(d.mission.zones,v.pos.x,v.pos.z,floorOf(v.pos.y));
   return data.placeNames!.find(p=>zone?.id===p.zone&&(p.minZ===undefined||v.pos.z>=p.minZ)&&(p.maxZ===undefined||v.pos.z<=p.maxZ)
    &&(p.minX===undefined||v.pos.x>=p.minX)&&(p.maxX===undefined||v.pos.x<=p.maxX))?.id;
  };
  for(const cl of extra.clothes??[])m4.clothes.push(structuredClone(cl) as typeof m4.clothes[number]);
  this.poison=data.poison?.doses??0;
  const extraInventory=m4.extraInventory;
  m4.extraInventory=()=>[...(extraInventory?.()??[]),...this.grantedItems,...(data.poison&&this.poison?[data.poison.item]:[])];
  e.on(event=>{
   if(event.type!=='clock.tick'){this.happened.add(event.type);if(event.id)this.happened.add(event.type+':'+event.id);}
   if(event.type==='dialogue.heard'&&event.id)this.heardIds.add(event.id);
   if(event.type==='dialogue.heard'&&event.id&&data.heard?.[event.id])this.run(data.heard[event.id]);
  });
 }

 // --- What the engine reads ----------------------------------------------------------------------------------------
 get action(){return this.holds.action;}
 get locked(){return !!this.holds.action;}
 get tampering(){
  const a=this.holds.action;
  return !!a&&(this.data.tampering??[]).includes(a.id)&&!publicAct(this.data.duties,a.id,this.player?.disguise??this.m4.disguise);
 }
 /** HD21: the stage's blend-in spots (the engine adds them to the detection data's). */
 get blendSpots(){return this.data.duties?.blend??[];}
 /** HD21: no blending while security searches (engine/duties.ts). */
 blendBlocked(){return searching(this.director,this.vip?.searching);}
 get progress(){return this.holds.progress;}
 get escaped(){return this.vip?.escaped??false;}
 /** A timed blackout is on (the engine dims the map's lights for it). */
 get blackout(){return this.darkness.some(d=>this.clock.elapsed<d.until);}
 darkZones(){
  const zones:Record<string,number>={};
  for(const d of this.darkness)if(this.clock.elapsed<d.until)zones[d.zone]=Math.min(zones[d.zone]??1,d.scale);
  for(const d of this.data.darkWhile??[])if(this.test(d.if))zones[d.zone]=Math.min(zones[d.zone]??1,d.scale);
  return zones;
 }
 prompt(p:PlayerView){this.player=p;this.moveLoot();return this.holds.prompt(p);}
 step(dt:number,p:PlayerView,keys:Set<string>,suppressed=false){
  this.player=p;this.notices=[];
  if(this.lastDisguise!==this.m4.disguise){
   this.lastDisguise=this.m4.disguise;
   this.events.emit({type:'disguise.changed',time:this.clock.elapsed,id:this.m4.disguise});
  }
  this.moveLoot();
  return this.holds.step(dt,p,keys,suppressed);
 }
 private moveLoot(){
  for(const spot of this.holds.spots){const owner=this.data.loot?.[spot.id];if(owner)spot.at=this.npc(owner).pos;}
 }
 bodyFound(body:Npc,witness:Npc){this.vip?.bodyFound(body,witness);}
 alarm(at:Position,reason:AlarmReason,kind:'small'|'loud'='small'){
  if(reason==='gunshot')this.evacuation?.alarm(at,this.clock.elapsed);
  this.vip?.alarm(at,reason,kind);
 }
 seek(){this.endScene();this.darkness=[];this.reactionUntil=0;this.delayed=[];}

 beforeAi(){
  if(this.data.stopScenesIf&&this.test(this.data.stopScenesIf)){if(this.scene)this.endScene();return;}
  const elapsed=this.clock.elapsed;
  // "once" starts first: they can replace a running scene.
  for(const [id,def] of Object.entries(this.data.scenes??{}))(def.starts??[]).forEach((s,i)=>{
   if(s.once===undefined)return;
   const key=`${id}:${i}`;
   if(this.usedStarts.has(key)||elapsed<s.once-s.lead||elapsed>s.once+s.grace)return;
   this.usedStarts.add(key);
   this.begin(id,s,s.once);
  });
  // Starts put off (delayIf) come due again: put off once more, or start.
  for(const d of [...this.delayed]){
   if(this.scene||elapsed<d.due-d.start.lead)continue;
   this.delayed.splice(this.delayed.indexOf(d),1);
   if(d.start.delayIf&&this.test(d.start.delayIf)&&d.count<(d.start.maxDelays??1)){this.putOff(d.id,d.start,d.due,d.count+1);continue;}
   this.startScene(d.id,d.due);
  }
  if(this.scene){
   const stage=this.stageOf(this.scene);
   const stop=stage?.stop?.find(s=>this.test(s.if));
   if(stop){this.run(stop.then);this.endScene();}
   return;
  }
  const time=this.clock.time;
  for(const [id,def] of Object.entries(this.data.scenes??{}))for(const s of def.starts??[]){
   if(!s.every||this.scene)continue;
   const at=s.every.find(t=>time>=t-s.lead&&time<=t+s.grace);
   if(at===undefined)continue;
   const due=this.clock.cycle*this.clock.rules.loop+at,key=`${id}@${due}`;
   if(this.usedStarts.has(key))continue;
   this.usedStarts.add(key);
   this.begin(id,s,due);
  }
 }
 /** A scene's start comes: it starts, is called off (blockedIf) or put off (delayIf). */
 private begin(id:string,s:SceneStart,due:number){
  if(s.if&&!this.test(s.if))return;
  if(s.blockedIf&&this.test(s.blockedIf)){this.run(s.onBlocked);return;}
  if(s.delayIf&&this.test(s.delayIf)){this.putOff(id,s,due,1);return;}
  this.startScene(id,due);
 }
 private putOff(id:string,s:SceneStart,due:number,count:number){
  const later=due+(s.delayBy??60);
  this.delayed.push({id,start:s,due:later,count});
  this.flag(id+'_delayed',String(later));this.run(s.onDelayed);
 }
 afterAi(p:PlayerView){
  this.player=p;
  const time=this.clock.elapsed;
  this.vip?.step(time);
  this.minders?.step(time);
  this.evacuation?.step(time);
  this.jobs?.step(time);
  this.watch.step(time);
  const s=this.scene,stage=s&&this.stageOf(s);
  if(s&&stage?.next&&s.stage<this.stages(s).length-1){
   const n=stage.next;
   const ok=(n.arrived===undefined||this.arrived(n.arrived))&&(n.due===undefined||time>=s.due+n.due)&&(n.seconds===undefined||time>=s.stageAt+n.seconds);
   if(ok)this.enterStage(s,s.stage+1);
  }
  this.killEvents.step(time);
 }
 chanceSnapshot(){
  const loop=this.clock.rules.loop,time=this.clock.time;
  return this.chances.snapshot(time,loop).map(c=>{
   const show=this.data.display?.[c.id];if(!show)return c;
   let out={...c};
   const repeat=show.nextOf?this.data.scenes?.[show.nextOf]?.starts?.find(s=>s.every):undefined;
   let due=0;
   if(repeat){
    const next=repeat.every!.find(t=>time<t+repeat.grace);
    due=next??repeat.every![0]+loop;
    out={...out,window:[due,due+repeat.grace],waitSeconds:Math.max(0,due-time)};
   }
   if(c.status==='active'){const line=show.steps?.find(st=>this.test(st.if));if(line)out.step=line.text.replace('{next}',formatTime(due%loop));}
   if(show.noWaitIf&&this.test(show.noWaitIf))out.waitSeconds=0;
   return out;
  });
 }
 snapshot(){return {flags:[...this.flags],kills:this.kills,poison:this.poison,action:this.action,blackout:this.blackout,scene:this.scene&&{...this.scene}};}

 // --- Scenes ------------------------------------------------------------------------------------------------------
 private stages(s:Running){return this.data.scenes![s.id].stages;}
 private stageOf(s:Running){return this.stages(s)[s.stage];}
 private startScene(id:string,due:number){
  this.endScene();
  this.scene={id,stage:-1,due,stageAt:this.clock.elapsed};
  this.enterStage(this.scene,0);
 }
 private enterStage(s:Running,stage:number){s.stage=stage;s.stageAt=this.clock.elapsed;this.run(this.stageOf(s)?.enter);}
 private endScene(){this.scene=null;this.sent.clear();this.sentAs.clear();this.errands.releaseAll(SCENE);}
 /** Who a scene's order to `id` went to (their stand-in, when they were down). */
 private readonly sentAs=new Map<string,string>();
 /** `id`, or the first stand-in on their feet when `id` is down (the order goes to them). */
 private actor(id:string){
  if(this.npc(id).active)return id;
  return this.data.standIns?.[id]?.find(s=>this.npc(s).active)??id;
 }
 private arrived(id:string){
  id=this.sentAs.get(id)??id;
  const n=this.npc(id),at=this.sent.get(id);
  return !!at&&n.active&&!n.busy&&n.state==='patrol'&&Math.hypot(n.pos.x-at.x,n.pos.z-at.z,n.pos.y-at.y)<=this.clock.rules.arrival;
 }

 // --- Conditions and effects --------------------------------------------------------------------------------------
 npc(id:string){const n=this.director.npcs.find(x=>x.id===id);if(!n)throw new Error(`人物がありません: ${id}`);return n;}
 point(p:Point):Position{
  if(typeof p!=='string')return p;
  const at=this.data.points?.[p]??this.places[p];
  if(!at)throw new Error(`場所がありません: ${p}`);
  return {x:at.x,y:at.y,z:at.z};
 }
 test(c:Cond):boolean{
  const s=this.scene,n=(id:string)=>this.npc(id);
  if(c.held!==undefined&&this.m3.heldItem?.()!==c.held)return false;
  if(c.hasItem!==undefined&&!this.m4.inventory().includes(c.hasItem))return false;
  if(c.deviceBroken!==undefined&&!this.isDeviceBroken?.(c.deviceBroken))return false;
  if(c.flag!==undefined&&!this.flags.has(c.flag))return false;
  if(c.noFlag!==undefined&&this.flags.has(c.noFlag))return false;
  if(c.is!==undefined){const named=this.data.conds?.[c.is];if(!named)throw new Error(`条件がありません: ${c.is}`);if(!this.test(named))return false;}
  if(c.alertAtLeast!==undefined&&this.m3.hotel.level<c.alertAtLeast)return false;
  if(c.active!==undefined&&!n(c.active).active)return false;
  if(c.calm!==undefined){const x=n(c.calm);if(x.state!=='patrol'||x.busy)return false;}
  if(c.busy!==undefined&&!n(c.busy).busy)return false;
  if(c.state!==undefined&&n(c.state.npc).state!==c.state.is)return false;
  if(c.disguise!==undefined&&!c.disguise.includes(this.player?.disguise??this.m4.disguise))return false;
  if(c.elapsedAtLeast!==undefined&&this.clock.elapsed<c.elapsedAtLeast)return false;
  if(c.late!==undefined&&!(s&&this.clock.elapsed>s.due+c.late))return false;
  if(c.sinceStage!==undefined&&!(s&&this.clock.elapsed>=s.stageAt+c.sinceStage))return false;
  if(c.scene!==undefined&&s?.id!==c.scene)return false;
  if(c.stageAtLeast!==undefined&&!(s&&s.stage>=c.stageAtLeast))return false;
  if(c.stageBelow!==undefined&&!(s&&s.stage<c.stageBelow))return false;
  if(c.between!==undefined){const [a,b]=c.between,t=this.clock.time;if(a<=b?!(t>=a&&t<b):!(t>=a||t<b))return false;}
  if(c.heard!==undefined&&!this.heardIds.has(c.heard))return false;
  if(c.happened!==undefined&&!this.happened.has(c.happened))return false;
  if(c.down!==undefined&&n(c.down).active)return false;
  if(c.job!==undefined){const j=this.data.jobs?.[c.job];if(!j)throw new Error('仕事がありません: '+c.job);if(!this.test(j.when as Cond))return false;}
  if(c.all&&!c.all.every(x=>this.test(x)))return false;
  if(c.any&&!c.any.some(x=>this.test(x)))return false;
  if(c.not&&this.test(c.not))return false;
  return true;
 }
 run(effects:Effect[]|undefined){for(const e of effects??[])this.apply(e);}
 private apply(e:Effect){
  if(e.if){this.run(this.test(e.if)?e.then:e.else);return;}
  for(const o of e.order?[e.order].flat():[]){
   const who=this.actor(o.npc),n=this.npc(who),at=this.point(o.to);
   if(who!==o.npc){if(!this.sentAs.has(o.npc))this.flag('stand_in',o.npc+':'+who);this.sentAs.set(o.npc,who);}
   this.sent.set(who,at);this.errands.send(n,SCENE,at,o.do??'',o.heading??null);
  }
  if(e.release){const who=this.sentAs.get(e.release)??e.release;this.sent.delete(who);this.errands.release(this.npc(who),SCENE);}
  if(e.act){const n=this.npc(this.sentAs.get(e.act.npc)??e.act.npc);n.scheduleAction=e.act.do;n.actionTime=0;}
  if(e.giveItem)this.grantedItems.add(e.giveItem);
  if(e.consume&&!this.consumeHeld?.(e.consume))return;
  if(e.poisonDoses!==undefined)this.poison=Math.max(0,this.poison+e.poisonDoses);
  if(e.flag)this.flag(e.flag,e.reason);
  if(e.deviceFault)this.setDeviceFault?.(e.deviceFault.id,e.deviceFault.broken);
  if(e.unflag)this.flags.delete(e.unflag);
  if(e.reopen)this.holds.done.delete(e.reopen);
  if(e.crowd)this.onCrowd?.(this.point(e.crowd.look),e.crowd.seconds??6,e.crowd.radius??14);
  if(e.kill){
   const n=this.npc(e.kill.npc);
   if(n.active&&this.player){
    const judgement=judgeKill(this.director,this.player,[],false,[n.id],false);
    markDead(n,e.kill.method,judgement);
    this.kills.push({victim:n.id,method:e.kill.method,time:this.clock.elapsed,position:{...n.pos},judgement});
   }
  }
  if(e.dark){
   const d=typeof e.dark==='string'?this.data.darkness?.[e.dark]:e.dark;
   if(!d)throw new Error(`暗さの設定がありません: ${e.dark}`);
   this.darkness.push({zone:d.zone,scale:d.scale,until:this.clock.elapsed+d.seconds});
  }
  if(e.discover&&!this.chances.facts.some(f=>f.type==='dialogue.heard'&&f.id===e.discover))this.events.emit({type:'dialogue.heard',time:this.clock.elapsed,id:e.discover});
  if(e.start){
   const now=this.clock.elapsed,due=Math.min(e.start.dueAt??Infinity,e.start.dueIn===undefined?Infinity:now+e.start.dueIn);
   const at=Number.isFinite(due)?due:now;
   if(this.scene?.id===e.start.scene)this.scene.due=at;else this.startScene(e.start.scene,at);
  }
  if(e.say)this.say(e.say);
  if(e.notice)this.notices.push(e.notice);
 }
 private blockedText(spot:HoldSpot,p:PlayerView){
  this.player=p;
  return this.data.holds?.[spot.id]?.blocked?.find(b=>this.test(b.if))?.text??'';
 }
 private flag(id:string,reason?:string){
  this.flags.add(id);
  this.events.emit({type:'flag.set',time:this.clock.elapsed,id,reason});
 }
 private say(text:string){this.reactionText=text;this.reactionUntil=this.clock.elapsed+(this.data.saySeconds??12);}
}
