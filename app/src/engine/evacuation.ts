// 2026-12-01 (backlog, crowd: 06-18 F05): where people run when there is shooting, as data of the map's script
// ("evacuation": {"exits": [{"id": "front", "at": {x,y,z}}], "congestion": 1.5, "avoid": 5}).
// Each exit is scored by the walking route to it, how close that route passes to the danger, and how many people are
// already headed there, so a crowd splits over several ways out instead of all taking the nearest one.
//  - Bystanders (non-guard NPCs the combat rules sent fleeing) run to the chosen exit instead of a spot straight away
//    from the shot, cower there, and go back to their schedule as before.
//  - The crowd (engine/crowd.ts) asks the same object for its routes.
import type {Director,Npc} from '../ai.ts';
import type {Position} from '../world.ts';

export type EvacExit={id:string;label?:string;at:Position};
export type EvacuationData={
 exits:EvacExit[];
 /** Metres a route counts as longer per person already headed to that exit (default 1.5). */
 congestion?:number;
 /** A route passing closer than this to the danger counts as longer (default 5 m). */
 avoid?:number;
};
/** cost: metres, plus the danger, plus (when counted) the people already headed there. */
export type EvacRoute={exit:EvacExit;path:Position[];metres:number;cost:number};

const flat=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.z-b.z);

export class Evacuation{
 readonly data:EvacuationData;
 /** Where the last trouble was (a shot), and when. */
 danger:{at:Position;time:number}|null=null;
 /** People headed to each exit now. */
 readonly load=new Map<string,number>();
 private readonly fleeing=new Map<Npc,string>();
 // Routes found, by start (to the metre) and exit, until the walls change (a door): a whole crowd panicking asks for
 // the same few routes, and the crowd asks for its own before anything happens (warm).
 private readonly found=new Map<string,Position[]|null>();
 private revision=-1;
 private now=0;
 private readonly director:Director;
 constructor(director:Director,data:EvacuationData){
  this.director=director;this.data=data;
  for(const e of data.exits)this.load.set(e.id,0);
 }
 /** Trouble at `at` (a shot); routes from now on keep away from it. */
 alarm(at:Position,time:number){this.danger={at:{...at},time};this.now=time;}
 /** Every exit someone at `from` can walk to, best first (`counted`: with the people headed there now). */
 routes(from:Position,counted=true):EvacRoute[]{
  if(this.revision!==this.director.world.revision){this.revision=this.director.world.revision;this.found.clear();}
  const out:EvacRoute[]=[],avoid=this.data.avoid??5,d=this.danger?.at;
  for(const exit of this.data.exits){
   const key=`${Math.round(from.x)},${Math.round(from.y)},${Math.round(from.z)}>${exit.id}`;
   if(!this.found.has(key))this.found.set(key,this.director.nav.find(from,exit.at));
   const path=this.found.get(key);if(!path)continue;
   let metres=0,near=Infinity,prev=from;
   for(const p of path){metres+=flat(prev,p);prev=p;if(d&&Math.abs(p.y-d.y)<1.5)near=Math.min(near,flat(p,d));}
   // Running past the shooter is worse than a longer way round; an exit nearer the danger than you are, too.
   const past=near<avoid?(avoid-near)*8:0,toward=d&&flat(exit.at,d)<flat(from,d)?6:0;
   out.push({exit,path,metres,cost:metres+past+toward+(counted?this.per*(this.load.get(exit.id)??0):0)});
  }
  return out.sort((a,b)=>a.cost-b.cost);
 }
 /** Find the routes from these places now (the crowd's clusters, at the start), so a panic does not wait for them. */
 warm(from:Position[]){for(const p of from)this.routes(p,false);}
 /** Metres a route counts as longer per person headed to its exit. */
 get per(){return this.data.congestion??1.5;}
 /** Count someone as headed to `exit` (or no longer, with -1). */
 book(exit:string,n=1){this.load.set(exit,Math.max(0,(this.load.get(exit)??0)+n));}
 /** A free spot round an exit, so people do not all stand on one point. */
 spotNear(at:Position,k:number){
  const w=this.director.world;
  for(let i=0;i<10;i++){
   const a=(k*2.399+i*.7)%(Math.PI*2),r=.6+((k+i)%4)*.55,x=at.x+Math.sin(a)*r,z=at.z+Math.cos(a)*r,y=w.surface(x,z,at.y);
   if(y!==null&&Math.abs(y-at.y)<.5&&!w.blocked(x,y,z))return {x,y,z};
  }
  return {...at};
 }
 /** Bystanders the combat rules just sent fleeing run to an exit instead (the VIP's own flight is not theirs). */
 step(time=this.now){
  this.now=time;
  for(const [n,exit] of this.fleeing)if(n.state!=='flee'||!n.active){this.fleeing.delete(n);this.book(exit,-1);}
  for(const n of this.director.npcs){
   if(n.state!=='flee'||!n.active||n.guard||n.target||this.fleeing.has(n)||n.timer>1e6)continue;
   const best=this.routes(n.pos)[0];if(!best)continue;
   n.goal=this.spotNear(best.exit.at,this.fleeing.size);n.arrived=false;
   this.fleeing.set(n,best.exit.id);this.book(best.exit.id);
  }
 }
 /** Who is running to which exit now. */
 snapshot(){return {danger:this.danger,load:Object.fromEntries(this.load),fleeing:[...this.fleeing].map(([n,e])=>({id:n.id,exit:e}))};}
}
