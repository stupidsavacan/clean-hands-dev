import type {Director,Npc} from './ai.ts';
import {segmentClear} from './sight.ts';
import {deviceContactSpot,DEVICE_RELEASE_SECONDS,type DeviceContact} from './device-contact.ts';
import {floorOf,type Position} from './world.ts';
// ROADMAP H15 (2026-11-06): things the agent can switch on to move people (HITMAN's radio). A radio switched on is
// heard nearby; the nearest person who can leave what they are doing walks over (Director.noise, the same as a coin)
// and, after a moment at it, switches it off and goes back. While they stand there they face the radio, back to the room.
// Shared by every map: the engine reads the map's `devices` and draws them (engine/game.ts).
export type DeviceKind='radio'|'tv'|'vacuum'|'sink';
export type DeviceDef={id:string;kind:DeviceKind|'breaker';label:string;x:number;z:number;floor:number;
 /** Height of the surface it stands on and its heading (its front, +Z of the model, turned by this). */
 y:number;heading:number;
 /** Where someone stands to switch it off (on the floor in front of it). */
 approach:{x:number;z:number};
 /** Optional allowlist of NPCs who can respond. Sinks still require a cleaner. */
 responders?:string[];
 /** Foot position for the last step, in device coordinates (+Z in front). */
 contactOffset?:{x:number;z:number};
 /** Fixed equipment operated by the mission script. */
 switchable?:boolean};
export const SINK_OVERFLOW_SECONDS=1.5;
export const OFF_SECONDS=2.5,CALL_EVERY=2,USE_RADIUS=1.4;
// 2026-11-06 (H16, H17): what each kind is drawn with, how long the one who comes stays at it before switching it off
// (a TV is watched for a while), and how far it is heard (a vacuum cleaner is loud).
export const DEVICE_KINDS:Record<DeviceDef['kind'],{model:string;stay:number;radius:number;doing:string}>={
 radio:{model:'boombox',stay:OFF_SECONDS,radius:8,doing:'消しに来る'},
 tv:{model:'tv',stay:10,radius:8,doing:'見に来て、しばらく見てから消す'},
 vacuum:{model:'vacuum',stay:OFF_SECONDS,radius:14,doing:'うるさくて、遠くからも止めに来る'},
 sink:{model:'sink',stay:OFF_SECONDS,radius:12,doing:'蛇口を閉めに来る'},
 breaker:{model:'',stay:OFF_SECONDS,radius:8,doing:'見に来る'}};
const flat=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);

export class DeviceSystem{
 readonly on=new Set<string>();
 readonly overflowing=new Set<string>();
 private readonly faults=new Set<string>();
 private readonly inspected=new Set<string>();
 private readonly waterTime=new Map<string,number>();
 private readonly assignments=new Map<string,{npc:Npc;goal:Position;standing:number;heading?:number}>();
 private readonly contacts=new Map<Npc,DeviceContact>();
 contact(n:Npc){
  const c=this.contacts.get(n);
  return c&&n.active&&!n.busy&&!n.scriptedGoal&&n.state==='distracted'&&n.goal===c.goal?c:undefined;
 }
 private calledAt=new Map<string,number>();private clock=0;
 get responders(){return new Map([...this.assignments].map(([id,job])=>[id,job.npc]));}
 /** What happened, for the HUD (cleared every step). */
 notices:string[]=[];
 readonly director:Director;readonly devices:DeviceDef[];readonly plate:(floor:number)=>number;
 private readonly cleaners:readonly string[];
 // Own copies: a device can be carried about (chores.ts moves the vacuum) without touching the map data.
 constructor(director:Director,devices:DeviceDef[],plate:(floor:number)=>number,cleaners:readonly string[]=[]){this.director=director;this.devices=devices.map(d=>({...d,approach:{...d.approach}}));this.plate=plate;this.cleaners=cleaners;}
 /** Running because someone is working with it (chores.ts): nobody comes to switch it off. */
 readonly operated=new Set<string>();
 private readonly taken=new Set<string>();
 take(id:string){
  this.taken.add(id);
  const device=this.devices.find(d=>d.id===id);
  if(device&&this.on.has(id))this.off(device,'cleaning','cancelled');
 }
 release(id:string){this.taken.delete(id);}
 operate(id:string,on:boolean){if(on&&this.isBroken(id))return;if(on){this.operated.add(id);this.on.add(id);this.releaseResponder(id);
  const device=this.devices.find(d=>d.id===id);
  if(device)this.director.incidents.end(device,'cancelled',this.spot(device));
 }else{this.operated.delete(id);this.on.delete(id);}}
 /** The floor point in front of the device. */
 spot(d:DeviceDef):Position{return {x:d.approach.x,y:this.plate(d.floor),z:d.approach.z};}
 near(p:Position){return this.devices.find(d=>d.switchable!==false&&!this.isBroken(d.id)&&floorOf(p.y)===d.floor&&
  (d.kind==='sink'?flat(d.approach,p)<.8&&segmentClear(this.director.boxes,{...p,y:p.y+.4},{...this.spot(d),y:this.spot(d).y+.4}):flat(d,p)<USE_RADIUS));}
 verb(d:DeviceDef){return d.kind==='sink'?(this.on.has(d.id)?'閉める':'開ける'):(this.on.has(d.id)?'消す':'点ける');}
 prompt(p:Position){const d=this.near(p);return d?`E ${d.label}を${this.verb(d)}`:'';}
 toggle(p:Position){const d=this.near(p);if(!d||this.taken.has(d.id)||this.operated.has(d.id))return null;if(this.on.has(d.id))this.off(d,'player');else{this.on.add(d.id);this.calledAt.set(d.id,-Infinity);}return d;}
 isBroken(id:string){return this.faults.has(id);}
 setBroken(id:string,broken:boolean){
  const d=this.devices.find(d=>d.id===id);
  if(!d||broken===this.isBroken(id))return false;
  this.off(d,'script','cancelled');
  this.operated.delete(id);
  this.inspected.delete(id);
  if(broken){this.faults.add(id);this.calledAt.delete(id);}
  else this.faults.delete(id);
  return true;
 }
 private releaseResponder(id:string){
  const job=this.assignments.get(id);
  this.assignments.delete(id);
  if(!job||job.npc.state!=='distracted'||job.npc.goal!==job.goal)return;
  job.npc.state='patrol';
  job.npc.goal=null;
  job.npc.arrived=false;
 }
 private off(d:DeviceDef,actor:string,outcome:'completed'|'cancelled'='completed'){
  if(actor==='player'){const n=this.assignments.get(d.id)?.npc;if(n)this.contacts.delete(n);}
  if(this.assignments.get(d.id)?.npc.id!==actor)this.releaseResponder(d.id);
  this.on.delete(d.id);this.assignments.delete(d.id);this.waterTime.delete(d.id);this.overflowing.delete(d.id);
  this.director.incidents.end(d,outcome,this.spot(d),actor);
 }
 step(dt:number){this.clock+=dt;this.notices=[];
  for(const [n,c] of this.contacts){
   if(c.seconds<0||!this.contact(n)||c.seconds+dt>=DEVICE_RELEASE_SECONDS)this.contacts.delete(n);
   else c.seconds+=dt;
  }
  for(const d of this.devices){
   const broken=this.isBroken(d.id);
   if(broken?this.inspected.has(d.id):!this.on.has(d.id)||this.operated.has(d.id))continue;
   if(!broken&&d.kind==='sink'&&!this.overflowing.has(d.id)){
    const t=(this.waterTime.get(d.id)??0)+dt;
    this.waterTime.set(d.id,t);
    if(t<SINK_OVERFLOW_SECONDS)continue;
    this.overflowing.add(d.id);
   }
   const at=this.spot(d),job=this.assignments.get(d.id),n=job?.npc;
   const near=!!n&&flat(n.pos,at)<.8&&Math.abs(n.pos.y-at.y)<.5&&
    segmentClear(this.director.boxes,{...n.pos,y:n.pos.y+.25},{...at,y:at.y+.25});
   if(job&&n?.active&&!n.busy&&!n.scriptedGoal&&n.state==='distracted'&&n.goal===job.goal&&(!n.arrived||near)){
    // Keep the investigation alive while the responder walks, then apply the device's usual wait.
    n.timer=Math.max(n.timer,1);
    if(!near){job.standing=0;continue;}
    const stand=broken?undefined:deviceContactSpot(d,at.y);
    const left=stand?flat(n.pos,stand):0;
    const canStep=stand&&left>.015&&this.director.nav.clear(n.pos,stand);
    const face=canStep?stand!:d;
    const want=Math.atan2(face.x-n.pos.x,face.z-n.pos.z);
    if(stand){
     const from=job.heading??n.heading,delta=Math.atan2(Math.sin(want-from),Math.cos(want-from));
     n.heading=job.heading=from+Math.sign(delta)*Math.min(Math.abs(delta),5*dt);
    }else n.heading=want;
    if(canStep&&stand){
     const step=Math.min(left,.85*dt);
     const moved=this.director.world.move(n.pos,(stand.x-n.pos.x)*step/left,(stand.z-n.pos.z)*step/left);
     const distance=flat(n.pos,moved);
     if(distance>1e-5){n.pos=moved;n.speed=distance/dt;job.standing=0;continue;}
    }
    job.standing+=dt;
    if(stand&&left<=.015)
     this.contacts.set(n,{device:d,goal:job.goal,seconds:Math.min(0,job.standing-DEVICE_KINDS[d.kind].stay)});
    if(job.standing>=(broken?OFF_SECONDS:DEVICE_KINDS[d.kind].stay)){
     if(broken)this.inspected.add(d.id);
     this.off(d,n.id);
     n.timer=Math.min(n.timer,1);
     if(!broken)this.notices.push(`${n.label}が${d.label}を${d.kind==='sink'?'閉めた':'消した'}。`);
    }
    continue;
   }
   // A different investigation, an interruption or an unreachable approach frees the device.
   const incidents=this.director.incidents,incident=incidents.identify(d,'equipment',d.id);
   if(job)incidents.write(incident,'released',at,job.npc.id);
   this.assignments.delete(d.id);
   if(this.clock-(this.calledAt.get(d.id)??-Infinity)<CALL_EVERY)continue;
   this.calledAt.set(d.id,this.clock);
   const replacement=this.director.noise(at,undefined,DEVICE_KINDS[d.kind].radius,
    candidate=>!candidate.scriptedGoal&&(candidate.state==='patrol'||candidate.state==='curious')&&this.director.board.free(candidate.id,incident.id)&&
     (d.responders===undefined||d.responders.includes(candidate.id))&&(broken||d.kind!=='sink'||this.cleaners.includes(candidate.id))&&
     this.canReach(candidate,at),incident,'device');
   if(replacement?.goal){
    this.assignments.set(d.id,{npc:replacement,goal:replacement.goal,standing:0});
    incidents.write(incident,'assigned',at,replacement.id);
   }
  }
 }
 private canReach(n:Npc,at:Position){
  const {nav}=this.director;
  if(nav.clear(n.pos,at))return true;
  const end=nav.find(n.pos,at)?.at(-1);
  return !!end&&nav.clear(end,at);
 }
 snapshot(){return {on:[...this.on],broken:[...this.faults],inspected:[...this.inspected],overflowing:[...this.overflowing],responders:Object.fromEntries([...this.responders].map(([k,n])=>[k,n.id]))};}
}
