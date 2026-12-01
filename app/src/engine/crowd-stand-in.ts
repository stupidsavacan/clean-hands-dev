// 2026-12-01 (round 2, crowd: HD32): a crowd member picked to report becomes a real NPC.
// The crowd is drawn as instanced, baked figures (engine/crowd-view.ts) that nobody can look at closely, knock out or
// stop. HITMAN's crowds are people. So when someone in the crowd is picked to run and tell a guard (F03), a real NPC
// (engine Npc, with its own view) takes their place where they stand, in the same clothes, and the figure is hidden:
//  - the NPC runs to the nearest guard as any witness does (detection.ts): seen, followed, knocked out on the way, it
//    never arrives. It says where it happened, not who (no outfit named, as the crowd's own report).
//  - told, it walks back to the figure's spot; there the figure comes back and the NPC is put away (hidden, inactive)
//    for the next report in those clothes. Knocked out or dead, it stays a body and the figure stays gone.
// At most `max` real NPCs at a time (the draw cost of a full NPC); beyond that the crowd's light reporter is used.
// Data: club-crowd.json "standIn": {"max": 2, "label": "客"}. Left out, the crowd behaves as before.
import type {Director,Npc} from '../ai.ts';
import type {Position} from '../world.ts';

export type StandInData={max:number;label?:string};
/** The models a crowd pose is drawn with (engine/crowd-view.ts picks one per person by their phase). */
export const CROWD_WARDROBE:Record<string,string[]>={
 bounce:['photographer','guest_dress'],twist:['wine_merchant','pool_guest_resort'],
 raise:['guest_dress','lawyer'],jump:['photographer','guest_dress','lawyer','pool_guest_resort'],glass:['guest_suit','lawyer','wine_merchant'],
 chat:['photographer','pool_guest_resort','guest_dress'],phone:['lawyer','guest_dress'],
 lean:['wine_merchant','guest_suit'],sit:['guest_dress','photographer'],
};
/** The model this crowd member is drawn with. */
export function crowdModel(n:{pose:string;phase:number}){
 const variants=CROWD_WARDROBE[n.pose]??['guest_suit'];
 return variants[Math.floor(n.phase/(2*Math.PI)*variants.length)%variants.length];
}

/** What the stand-in needs of a crowd member (engine/crowd.ts Extra). */
export type Figure={x:number;y:number;z:number;heading:number;pose:string;phase:number;home:{x:number;z:number;heading:number};place:{id:string;floor:number};life:{phase:string}};
type Live={npc:Npc;figure:Figure;home:Position;back:boolean};

export class CrowdStandIns{
 /** NPC id -> model, for the engine to draw a stand-in made during play. */
 readonly models=new Map<string,string>();
 readonly live:Live[]=[];
 /** Stand-ins put away, ready for the next report in the same clothes. */
 private readonly spare:Npc[]=[];
 private made=0;
 private readonly director:Director;readonly data:StandInData;
 constructor(director:Director,data:StandInData){this.director=director;this.data=data;}
 /** A real NPC takes `figure`'s place and runs to report what happened at `at`. False: the limit is reached. */
 take(figure:Figure,at:Position){
  if(this.live.length>=this.data.max)return false;
  const model=crowdModel(figure),y=figure.place.floor*3.5;
  let n=this.spare.find(s=>this.models.get(s.id)===model);
  if(n)this.spare.splice(this.spare.indexOf(n),1);
  else{
   const id=`crowd_${++this.made}`;
   n=this.director.addNpc({id,role:'guest',label:this.data.label??'客',floor:figure.place.floor,model,route:[[figure.x,figure.z,figure.place.floor]],
    knowsFaces:[],faction:'civilian',combatProfile:'civilian',disguiseId:'suit'});
   this.models.set(id,model);
  }
  Object.assign(n,{scheduledAway:false,life:'active',bodyMode:'ground',busy:false,suspicion:0,goal:null,arrived:false,
   scriptedGoal:null,scriptedAction:'',scriptedHeading:null,witnessCooldown:0});
  n.pos={x:figure.x,y,z:figure.z};n.heading=figure.heading;
  // A witness of a crime, as anyone who saw one (detection.ts runs them to the nearest guard): where, not who.
  n.state='report';n.witness={what:'act',at:{...at},key:'act:'+n.id};
  figure.life.phase='npc';
  this.live.push({npc:n,figure,home:{x:figure.home.x,y,z:figure.home.z},back:false});
  return true;
 }
 step(){
  for(const l of [...this.live]){
   const n=l.npc;
   // Down (or taken off the map by something else): the body stays a real body, the figure stays gone.
   if(!n.active){if(n.life!=='active'||!n.scheduledAway)this.live.splice(this.live.indexOf(l),1);continue;}
   if(n.state==='report'&&n.witness)continue;
   // Told (or gave up): home again at a walk, once nothing else has them.
   if(n.state!=='patrol'||n.busy)continue;
   l.back=true;
   if(!n.scriptedGoal||n.scriptedGoal.x!==l.home.x||n.scriptedGoal.z!==l.home.z){n.scriptedGoal={...l.home};n.scriptedAction='';n.scriptedHeading=l.figure.home.heading;}
   if(Math.hypot(n.pos.x-l.home.x,n.pos.z-l.home.z)<.7&&Math.abs(n.pos.y-l.home.y)<.5)this.putAway(l);
  }
 }
 private putAway(l:Live){
  const n=l.npc;
  n.scriptedGoal=null;n.scriptedAction='';n.scriptedHeading=null;n.scheduledAway=true;n.speed=0;n.state='patrol';
  Object.assign(l.figure,{x:l.home.x,z:l.home.z,heading:l.figure.home.heading});
  l.figure.life.phase='home';
  this.live.splice(this.live.indexOf(l),1);this.spare.push(n);
 }
}
