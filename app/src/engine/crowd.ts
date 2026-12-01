import type { Director, Npc, PlayerView } from '../ai.ts';
import { segmentClear } from '../sight.ts';
import { carryPointClear } from '../carry-sight.ts';
import type { Position } from '../world.ts';
import type { Evacuation } from './evacuation.ts';
import { facing, newLife, nextTurn, talkEnergy, walkTrip, type Life, type Talk, type Wander } from './crowd-life.ts';
import { seeded, seedOf } from './routines.ts';
import { CrowdStandIns, type StandInData } from './crowd-stand-in.ts';

type Point = { x:number; z:number; heading:number; phase:number; speed:number; height:number; pose:string; seat:boolean; group?:string };
export type CrowdPlace = { id:string; zone:string; x:number; z:number; width:number; depth:number; floor:number; count:number; pose:string; points:Point[] };
export type CrowdData = {
 places:CrowdPlace[]; ghostWitness:boolean; hear:number; see:number; calm:number; guardHear:number;
 sight:{touch:number;frontDot:number;floorTolerance:number};
 occlusion:{density:number;depth:number;bottom:number;top:number};
 blend:{radius:number;people:number};
 // 2026-12-01 (backlog, crowd), all optional; left out, the crowd behaves as before:
 /** F02: the clusters that heard the first ones scream pass it on after this many seconds, and so on (a chain);
  *  left out, only the first ones are heard. */
 relay?:number;
 /** F03: someone who saw the violence walks to the nearest guard and tells them where it happened. */
 reporters?:boolean;
 /** F05/F07: seconds people wait at the exit they ran to before walking back (default 20). */
 stay?:number;
 /** F06: people who hear and see a noise turn to it for `seconds`. */
 glance?:{radius:number;seconds:number};
 /** F09: two people of the same small group who are not dancing talk in turns. */
 chatter?:boolean;
 /** 01-07: now and then someone walks from their group to another place and back. */
 wander?:Wander;
 /** HD32 (round 2): someone picked to report becomes a real NPC, at most `max` at a time (engine/crowd-stand-in.ts). */
 standIn?:StandInData;
};
export type Extra = Point & { home:Point; place:CrowdPlace; y:number; crouch:boolean;
 /** Running (drawn in the running pose), how much they move on the spot (1 = as authored), and their own state. */
 run:boolean; energy:number; life:Life };
type Cluster = { place:CrowdPlace; people:Extra[]; until:number; started:number; origin:Position|null; relayAt:number|null; wanderAt:number };
type Reaction = (id:string,action:string,reason:string,sense:'sight'|'sound',distance:number,at:Position)=>void;
const distance=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export class ClubCrowd {
 readonly clusters:Cluster[];
 readonly people:Extra[];
 changed=false;
 // Dark zones (engine/lighting.ts): how far the crowd sees in each, 0..1 of normal.
 zoneSight:Record<string,number>={};
 reaction?:Reaction;
 // A cluster screamed (the VIP lockdown listens: config.vip.lockdown.screamRadius).
 onPanic?:(at:Position,time:number)=>void;
 witnessed?: (id:string)=>void;
 /** Ways out (the map's script data `evacuation`); without it, people only duck away from trouble. */
 get evacuation(){return this.exits;}
 set evacuation(e:Evacuation|null){
  this.exits=e;
  // The routes from each cluster are found now, not in the frame of the first shot.
  e?.warm(this.clusters.map(c=>({x:c.place.x,y:c.place.floor*3.5,z:c.place.z})));
 }
 private exits:Evacuation|null=null;
 /** Conversations of two (F09). */
 readonly talks:Talk[]=[];
 private next=0;
 private readonly random:()=>number;
 private readonly reports=new Map<Extra,{guard:Npc;at:Position;asked:number}>();
 private readonly director:Director;
 readonly data:CrowdData;
 /** HD32: the real NPCs standing in for reporters (null without `standIn` in the data). */
 readonly standIns:CrowdStandIns|null;
 constructor(director:Director,data:CrowdData,multiplier:number){
  this.director=director;this.data=data;this.standIns=data.standIn?new CrowdStandIns(director,data.standIn):null;
  this.clusters=data.places.map(place=>({place,until:0,started:0,origin:null,relayAt:null,wanderAt:-1,
   people:place.points.slice(0,place.count*multiplier).map((home,i)=>({...home,home,place,y:place.floor*3.5,crouch:false,run:false,energy:1,life:newLife(place.id,i)}))}));
  this.people=this.clusters.flatMap(c=>c.people);
  this.random=seeded(seedOf('crowd'));
  // F09: pairs in the same small group who are not dancing.
  if(data.chatter)for(const c of this.clusters){
   const free=c.people.filter(n=>n.group&&!n.seat&&['chat','glass','phone','lean'].includes(n.pose)),used=new Set<Extra>();
   for(const a of free){
    if(used.has(a))continue;
    const b=free.find(x=>x!==a&&!used.has(x)&&x.group===a.group);if(!b)continue;
    used.add(a);used.add(b);
    const t:Talk={a:this.people.indexOf(a),b:this.people.indexOf(b),state:'pause',next:0,random:seeded(seedOf(c.place.id+a.group+this.talks.length))};
    nextTurn(t,0);this.talks.push(t);
   }
  }
 }
 // A guard who staffs a checkpoint stays at it (the club's door frisk).
 private staffing(id:string){return ((this.director.mission as {checkpoints?:{guardId?:string}[]}).checkpoints??[]).some(c=>c.guardId===id);}
 private sees(person:Extra,p:PlayerView){
  if(person.life.phase==='npc')return false;
  const x=p.x-person.x,z=p.z-person.z,d=Math.hypot(x,z);
  const {touch,frontDot,floorTolerance}=this.data.sight;
  return Math.abs(p.y-person.y)<floorTolerance&&d<=this.data.see*(this.zoneSight[person.place.zone]??1)&&
   (d<touch||x*Math.sin(person.heading)+z*Math.cos(person.heading)>=d*frontDot)&&
   segmentClear(this.director.boxes,{...person,y:person.y+(person.crouch?.88:1.57)},{...p,y:p.y+(p.crouched?.82:1.3)});
 }
 sight(p:PlayerView){
  const places:string[]=[];let visible=0;
  for(const c of this.clusters){
   const n=c.people.reduce((sum,person)=>sum+Number(this.sees(person,p)),0);
   if(n){places.push(c.place.id);visible+=n;}
  }
  return {visible,places};
 }
 blends(p:Position){
  const {radius,people}=this.data.blend;
  return this.clusters.some(c=>!c.origin&&Math.abs(p.y-c.place.floor*3.5)<.5&&
   c.people.filter(n=>Math.abs(n.x-p.x)<radius&&Math.abs(n.z-p.z)<radius&&Math.hypot(n.x-p.x,n.z-p.z)<radius).length>=people);
 }
 occludes=(a:Position,b:Position)=>{
  const length=Math.hypot(b.x-a.x,b.z-a.z);
  const {density,depth,bottom,top}=this.data.occlusion;
  if(length<=depth)return;
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z);
  const y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y);
  for(const c of this.clusters){
   const p=c.place,y=p.floor*3.5;
   if(c.origin||c.people.length/(p.width*p.depth)<density||y0>y+top||y1<y+bottom)continue;
   const left=p.x-p.width/2,right=p.x+p.width/2,front=p.z-p.depth/2,back=p.z+p.depth/2;
   if(x1<left||x0>right||z1<front||z0>back)continue;
   let low=0,high=1;
   for(const [s,t,min,max] of [[a.x,b.x,left,right],[a.z,b.z,front,back],[a.y,b.y,y+bottom,y+top]]){
    if(Math.abs(t-s)<1e-6){if(s<min||s>max){high=-1;break;}continue;}
    const u=(min-s)/(t-s),v=(max-s)/(t-s);
    low=Math.max(low,Math.min(u,v));high=Math.min(high,Math.max(u,v));
   }
   if((high-low)*length>depth)return p.id;
  }
 };
 private scare(c:Cluster,at:Position,time:number,reason:string,sense:'sight'|'sound',d:number,witness?:Extra){
  if(c.origin)return false;
  c.origin={...at};c.started=time;c.until=time+this.data.calm;
  // A cluster that only heard another one scream passes it on a moment later (the first ones spread at once).
  if(this.data.relay!==undefined&&reason==='crowd_scream')c.relayAt=time+this.data.relay;
  this.panic(c,at,time,witness&&sense==='sight'&&this.data.reporters?witness:undefined);
  const p=c.place,noise={x:p.x,y:p.floor*3.5,z:p.z};
  this.reaction?.(p.id,'scream',reason,sense,d,at);
  this.reaction?.(p.id,'flee',reason,sense,d,at);
  this.onPanic?.(noise,time);
  const guards=this.director.npcs.filter(n=>n.active&&!n.busy&&n.guard&&n.state==='patrol'&&n.securityRole!=='escort'&&!this.staffing(n.id))
   .map(n=>({n,d:distance(n.pos,noise)})).filter(({n,d})=>d<=this.data.guardHear&&Math.abs(n.pos.y-noise.y)<1.5)
   .sort((a,b)=>a.d-b.d);
  const g=guards.find(({n,d})=>d<this.data.guardHear*.45||segmentClear(this.director.boxes,{...n.pos,y:n.pos.y+1.5},{...noise,y:noise.y+1.4}));
  if(g){
   g.n.radio(noise,this.director.rules,{eventType:'report',estimatedOrigin:noise,confirmedActor:false,confidence:.5,observedAt:time});
   this.reaction?.(g.n.id,'investigate','crowd_scream','sound',g.d,noise);
  }
  return true;
 }
 // F05/05-17: each person reacts after a moment of their own. With exits in the data they run to one, spread over all
 // of them by how many are already headed there; without, they duck away from the trouble. Some freeze where they
 // are. A witness may go and tell a guard instead (F03).
 private panic(c:Cluster,at:Position,_time:number,witness?:Extra){
  const e=this.evacuation,routes=e?e.routes({x:c.place.x,y:c.place.floor*3.5,z:c.place.z},false):[];
  const reporter=witness&&this.reporterGuard(witness)?witness:undefined;
  c.people.forEach((n,k)=>{
   const L=n.life;
   if(L.phase==='npc')return;
   if(L.exit){e?.book(L.exit,-1);L.exit='';}
   this.reports.delete(n);
   L.gaze=null;L.trip=null;
   if(n===reporter){this.startReport(n,at);return;}
   if(L.mood.freeze||!e||!routes.length){L.phase=L.mood.freeze?'cower':'flee';return;}
   const best=routes.map(r=>({r,cost:r.cost+e.per*(e.load.get(r.exit.id)??0)})).sort((a,b)=>a.cost-b.cost)[0].r;
   const spot=e.spotNear(best.exit.at,k+(e.load.get(best.exit.id)??0));
   L.phase='evac';L.exit=best.exit.id;e.book(best.exit.id);
   L.trip={path:[...best.path.map(q=>({...q})),spot],i:0,stuck:0};
  });
 }
 /** The guard a reporter walks to: the nearest one on their feet and not fighting. */
 private reporterGuard(n:Extra){
  return this.director.npcs.filter(g=>g.active&&g.guard&&!g.busy&&g.state!=='combat')
   .sort((a,b)=>distance(a.pos,n)-distance(b.pos,n))[0] as Npc|undefined;
 }
 private startReport(n:Extra,at:Position){
  // HD32: a real NPC takes their place and goes instead, while there is one to spare.
  if(this.standIns?.take(n,at))return;
  const g=this.reporterGuard(n),path=g&&this.director.nav.find(n,g.pos);
  if(!g||!path){n.life.phase=n.life.mood.freeze?'cower':'flee';return;}
  n.life.phase='report';n.life.trip={path,i:0,stuck:0};
  this.reports.set(n,{guard:g,at:{...at},asked:0});
 }
 private spread(sources:Cluster[],time:number){
  const range=this.data.hear*.6;
  for(const source of sources){
   const {x,z,floor}=source.place,at={x,y:floor*3.5,z};
   for(const c of this.clusters){
    if(c.origin||c.place.floor!==floor)continue;
    const listener=c.people.find(n=>distance(n,at)<=range&&
     segmentClear(this.director.boxes,{...n,y:n.y+1.5},{...at,y:at.y+1.4}));
    if(listener)this.scare(c,at,time,'crowd_scream','sound',distance(listener,at),listener);
   }
  }
 }
 gunshot(at:Position,time:number,kind:'small'|'loud'){
  const range=this.data.hear*(kind==='small'?.6:1),sources:Cluster[]=[];
  for(const c of this.clusters){
   const n=c.people.find(n=>{
    const d=distance(n,at);
    return d<=range&&(d<range*.38||segmentClear(this.director.boxes,{...n,y:n.y+1.5},{...at,y:at.y+1.4}));
   });
   if(n&&this.scare(c,at,time,'gunshot','sound',distance(n,at),n))sources.push(c);
  }
  this.spread(sources,time);
 }
 violence(p:PlayerView,time:number,reason:'kill'|'gun_drawn'){
  const gun=reason==='gun_drawn'?p.carrySight?.drawn:undefined,sources:Cluster[]=[];
  for(const c of this.clusters){
   const n=c.people.find(n=>this.sees(n,p)&&(!gun||carryPointClear(p,gun,{...n,y:n.y+(n.crouch?.88:1.57)},this.director.boxes)));
   if(!n)continue;
   if(reason==='kill'&&this.data.ghostWitness)this.witnessed?.(c.place.id);
   if(this.scare(c,p,time,reason,'sight',distance(n,p),n))sources.push(c);
  }
  this.spread(sources,time);
 }
 // Dancers step aside for anyone walking through (the target and their escort above all), then drift back: up to
 // 0.9 m away from a walker within 1.2 m (2026-11-03: the investor walked through people to the stage).
 private makeWay(){
  const walkers=this.director.npcs.filter(n=>n.active&&!n.busy&&n.speed>.1);
  for(const c of this.clusters){
   if(c.origin)continue;
   const y=c.place.floor*3.5,near=walkers.filter(w=>Math.abs(w.pos.y-y)<1&&Math.abs(w.pos.x-c.place.x)<c.place.width/2+1.5&&Math.abs(w.pos.z-c.place.z)<c.place.depth/2+1.5);
   for(const n of c.people){
    if(n.life.phase!=='home')continue;
    let ox=0,oz=0;
    for(const w of near){const dx=n.home.x-w.pos.x,dz=n.home.z-w.pos.z,d=Math.hypot(dx,dz);if(d<1.2&&d>1e-3){ox+=dx/d*(1.2-d);oz+=dz/d*(1.2-d);}}
    const k=Math.hypot(ox,oz);if(k>.9){ox*=.9/k;oz*=.9/k;}
    const tx=n.home.x+ox,tz=n.home.z+oz,dx=tx-n.x,dz=tz-n.z,d=Math.hypot(dx,dz);
    if(d<.01)continue;
    const step=Math.min(d,k?.16:.06),x=n.x+dx/d*step,z=n.z+dz/d*step;
    if(this.director.world.blocked(x,n.y,z,1.1))continue;
    n.x=x;n.z=z;this.changed=true;
   }
  }
 }
 // The target falls: dancers within reach stop facing the stage and turn to look (not a panic; nobody is blamed).
 private look:{until:number}|null=null;
 gasp(at:Position,time:number,seconds=45){
  for(const c of this.clusters){
   const p=c.place,d=Math.hypot(Math.max(0,Math.abs(at.x-p.x)-p.width/2),Math.max(0,Math.abs(at.z-p.z)-p.depth/2));
   if(c.origin||d>14||Math.abs(at.y-p.floor*3.5)>1.5||!c.people.some(n=>this.sees(n,{...at,floor:p.floor,disguise:'',speed:0,running:false,crouched:false,tampering:false})))continue;
   for(const n of c.people)n.heading=Math.atan2(at.x-n.x,at.z-n.z);
   this.changed=true;
   this.reaction?.(p.id,'gasp','target_down','sight',d,at);
  }
  this.look={until:time+seconds};
 }
 // F06: a noise (a coin, a door, a radio): those who can hear it and see the spot turn to it, one after another.
 glance(at:Position,time:number,radius=this.data.glance?.radius??0,seconds=this.data.glance?.seconds??4){
  if(radius<=0)return 0;
  let turned=0;
  for(const c of this.clusters){
   if(c.origin||Math.abs(at.y-c.place.floor*3.5)>1.5)continue;
   for(const n of c.people){
    if(n.life.phase!=='home'||distance(n,at)>radius)continue;
    if(!segmentClear(this.director.boxes,{...n,y:n.y+1.5},{...at,y:at.y+.6}))continue;
    const from=time+n.life.mood.delay*1.5;
    n.life.gaze={x:at.x,z:at.z,from,until:from+seconds*n.life.mood.pace};turned++;
   }
  }
  return turned;
 }
 /** What one person does this tick (their cluster's timing decides when they may go back). */
 private stepPerson(n:Extra,c:Cluster,time:number,p:PlayerView){
  const L=n.life,m=L.mood,w=this.director.world,origin=c.origin;
  const crouch=(v:boolean)=>{if(n.crouch!==v){n.crouch=v;this.changed=true;}};
  const run=(v:boolean)=>{if(n.run!==v){n.run=v;this.changed=true;}};
  const face=(h:number)=>{if(Math.abs(n.heading-h)>.02){n.heading=h;this.changed=true;}};
  const walk=(pace:number)=>{const x=n.x,z=n.z,done=walkTrip(n,pace,w);if(x!==n.x||z!==n.z)this.changed=true;return done;};
  // Home again at a walk: back along the way they came (`path`, reversed), then to their own spot.
  const back=(path:Position[]=[])=>{
   L.trip={path:[...path,{x:n.home.x,y:c.place.floor*3.5,z:n.home.z}],i:0,stuck:0};
   if(L.exit){this.evacuation?.book(L.exit,-1);L.exit='';}
   L.phase='back';run(false);
  };
  const reacting=!!origin&&time<c.started+m.delay;
  // Away from their spot they stop dancing.
  const energy=L.phase==='home'?n.energy===.3?1:n.energy:.3;
  if(energy!==n.energy){n.energy=energy;this.changed=true;}
  switch(L.phase){
   case 'flee':{
    if(reacting||!origin)break;
    crouch(true);
    if(time-c.started-m.delay>=1.45){L.phase='cower';break;}
    const dx=n.x-origin.x,dz=n.z-origin.z,d=Math.hypot(dx,dz)||1,pace=.13*m.pace;
    const q=w.move(n,dx/d*pace,dz/d*pace,1.1);
    if((n.x!==q.x||n.z!==q.z)&&this.director.zone({...p,...q,floor:c.place.floor})?.type==='public'){n.x=q.x;n.z=q.z;this.changed=true;}
    break;
   }
   case 'cower':
    if(reacting)break;
    crouch(true);
    // F07: back one by one once it is calm, not all at the same moment.
    if(time>=c.until+m.delay*1.5)back();
    break;
   case 'evac':
    if(reacting)break;
    run(true);
    if(walk(.32*m.pace)){
     L.phase='out';run(false);
     L.until=Math.max(time,c.until)+(this.data.stay??20)*(.8+m.delay);
     if(origin)face(facing(n,origin));
    }
    break;
   case 'out':
    if(time>=L.until)back([...L.trip?.path??[]].reverse().slice(1));
    break;
   case 'report':{
    const r=this.reports.get(n);
    if(!r||!r.guard.active||r.guard.state==='combat'){this.reports.delete(n);back();break;}
    run(true);
    if(distance(n,r.guard.pos)<1.8){
     // F03: one person tells a guard where it happened (not who: naming an outfit is not the crowd's to do).
     r.guard.radio(r.at,this.director.rules,{eventType:'report',estimatedOrigin:{...r.at},confirmedActor:false,confidence:.7,observedAt:time,sourceNpcId:'crowd:'+c.place.id});
     this.reaction?.(c.place.id,'report','crowd_witness','sight',distance(n,r.at),r.at);
     this.reports.delete(n);face(facing(n,r.guard.pos));
     back();break;
    }
    // The guard walked on: a new route to where they are now, at most every two seconds.
    const end=L.trip?.path.at(-1);
    if((!end||distance(end,r.guard.pos)>2.5)&&time>=r.asked){
     r.asked=time+2;const path=this.director.nav.find(n,r.guard.pos);if(path)L.trip={path,i:0,stuck:0};
    }
    walk(.3*m.pace);
    break;
   }
   case 'wander':
    if(walk(.11*m.pace)){L.phase='visit';L.until=time+this.wanderStay(m.delay);}
    break;
   case 'visit':
    if(origin||time>=L.until)back([...L.trip?.path??[]].reverse().slice(1));
    break;
   case 'back':
    // Still frightened: they stay down until the cluster calms.
    if(origin&&time<c.until){crouch(true);break;}
    crouch(false);run(false);
    if(walk(.17*m.pace)){
     L.phase='home';L.trip=null;
     if(n.x!==n.home.x||n.z!==n.home.z){n.x=n.home.x;n.z=n.home.z;this.changed=true;}
     n.y=c.place.floor*3.5;face(n.home.heading);
    }
    break;
   case 'home':{
    const g=L.gaze;
    if(g&&time>=g.until){L.gaze=null;face(n.home.heading);}
    else if(g&&time>=g.from)face(facing(n,g));
    break;
   }
  }
 }
 private wanderStay(delay:number){const s=this.data.wander?.stay??[10,20];return s[0]+(s[1]-s[0])*Math.min(1,delay/.6);}
 // 01-07: now and then one person of a calm cluster walks to another place in the data and back.
 private stepWander(c:Cluster,time:number){
  const wd=this.data.wander;if(!wd||c.origin)return;
  const gap=()=>wd.every[0]+this.random()*(wd.every[1]-wd.every[0]);
  if(c.wanderAt<0){c.wanderAt=time+gap();return;}
  if(time<c.wanderAt)return;
  c.wanderAt=time+gap();
  if(c.people.filter(n=>n.life.phase!=='home').length>=Math.max(1,Math.round(c.people.length*wd.share)))return;
  const who=c.people.filter(n=>n.life.phase==='home'&&!n.seat&&!n.life.gaze&&!['jump','raise'].includes(n.pose));
  const to=this.clusters.filter(x=>x!==c&&wd.places.includes(x.place.id)&&x.place.floor===c.place.floor);
  const n=who[Math.floor(this.random()*who.length)];
  if(!n||!to.length)return;
  const t=to[Math.floor(this.random()*to.length)].place,y=t.floor*3.5;
  for(let k=0;k<6;k++){
   const x=t.x+(this.random()-.5)*t.width*.8,z=t.z+(this.random()-.5)*t.depth*.8;
   if(this.director.world.blocked(x,y,z,1.1))continue;
   const path=this.director.nav.find(n,{x,y,z});if(!path)return;
   n.life.phase='wander';n.life.trip={path,i:0,stuck:0};this.changed=true;return;
  }
 }
 // F09: conversations take turns; the speaker gestures, the listener stays still, now and then both laugh.
 private stepTalks(time:number){
  for(const t of this.talks){
   const a=this.people[t.a],b=this.people[t.b];
   const free=a.life.phase==='home'&&b.life.phase==='home'&&!a.life.gaze&&!b.life.gaze&&!this.look;
   if(time>=t.next)nextTurn(t,time);
   for(const [n,who] of [[a,'a'],[b,'b']] as const){
    const e=free?talkEnergy(t,who):1;
    if(Math.abs(n.energy-e)>1e-3){n.energy=e;this.changed=true;}
   }
  }
 }
 /** For the debug panel and tests: how many people are doing what now. */
 phases(){const out:Record<string,number>={};for(const n of this.people)out[n.life.phase]=(out[n.life.phase]??0)+1;return out;}
 step(time:number,p:PlayerView){
  if(!this.people.length||time<this.next)return;
  this.next=time+.1;
  if(this.look&&time>=this.look.until){for(const n of this.people)n.heading=n.home.heading;this.look=null;this.changed=true;}
  if(p.weaponDrawn)this.violence(p,time,'gun_drawn');
  // F02: a cluster that screamed a moment ago is heard by the next ones, which scream in turn.
  const relayed=this.clusters.filter(c=>c.relayAt!==null&&time>=c.relayAt);
  for(const c of relayed)c.relayAt=null;
  if(relayed.length)this.spread(relayed,time);
  this.makeWay();
  this.standIns?.step();
  this.stepTalks(time);
  for(const c of this.clusters){
   this.stepWander(c,time);
   for(const n of c.people){const phase=n.life.phase;this.stepPerson(n,c,time,p);if(n.life.phase!==phase)this.changed=true;}
   if(!c.origin)continue;
   // Calm again once everyone is home; anyone still away long after is put back.
   const late=time>=c.until+3+(this.evacuation||this.data.reporters?(this.data.stay??20)*2+60:0);
   if(time>=c.until&&(late||c.people.every(n=>n.life.phase==='home'||n.life.phase==='npc'))){
    c.origin=null;
    for(const n of c.people){
     if(n.life.phase==='npc')continue;
     if(n.life.exit)this.evacuation?.book(n.life.exit,-1);
     this.reports.delete(n);
     Object.assign(n.life,{phase:'home',trip:null,exit:'',gaze:null});
     n.x=n.home.x;n.z=n.home.z;n.y=c.place.floor*3.5;n.crouch=false;n.run=false;n.heading=n.home.heading;
    }
    this.changed=true;
   }
  }
 }
}
