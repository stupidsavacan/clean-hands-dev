import {Director,type Mission,type Rules,type PlayerView} from '../src/ai.ts';
import {DialogueSystem} from '../src/dialogue.ts';
import {DoorSystem,type DoorDef} from '../src/doors.ts';
import {DataScript,type ScriptData} from '../src/engine/data-script.ts';
import {TraversalSchedule,type NpcTraversal} from '../src/engine/schedule.ts';
import {applyDarkZones} from '../src/engine/lighting.ts';
import {MissionEvents} from '../src/events.ts';
import {M3System,type M3Rules} from '../src/m3.ts';
import {M4System,type M4Rules} from '../src/m4.ts';
import {buildGameMap,assertMapLayout} from '../src/map-layout.ts';
import {NavGrid} from '../src/nav.ts';
import {MissionClock} from '../src/schedule.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld,floorOf,type Position} from '../src/world.ts';
import layout from '../src/data/ferry-layout.json' with {type:'json'};
import plans from '../src/data/ferry-schedule.json' with {type:'json'};
import mission from '../src/data/ferry-mission.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};
import chances from '../src/data/ferry-chances.json' with {type:'json'};
import lines from '../src/data/ferry-dialogue.json' with {type:'json'};
import {stepWaterPush} from '../src/engine/water.ts';

export function ferry(){
 assertMapLayout(layout);
 const map=buildGameMap(layout),world=new CollisionWorld(map),nav=new NavGrid(world),boxes=sightBoxes(map);
 const permissions={...rules.disguises,...mission.disguises,bodyguard:{...rules.disguises.bodyguard,regulated:'allow'}};
 const director=new Director(map as unknown as Mission,world,nav,boxes,{...rules,disguises:permissions} as Rules);
 const doors=new DoorSystem(world,boxes,layout.doors as DoorDef[]);
 director.doors=doors;
 const events=new MissionEvents(),clock=new MissionClock({...rules.schedule,...mission.scheduleRules},events);
 const schedule=new TraversalSchedule(plans,layout.schedulePlaces,director,clock,events,layout.traversals as NpcTraversal[]);
 const m3=new M3System(director,layout.hides,rules.m3 as M3Rules);
 const m4=new M4System(director,layout.checkpoints,rules.m4 as M4Rules,layout.hides);
 const script=new DataScript({director,m3,m4,clock,events,schedule},chances,mission satisfies ScriptData,{clothes:mission.clothes});
 script.poison=0;
 let held='';
 m3.heldItem=()=>held;
 script.consumeHeld=id=>{if(held!==id)return false;held='';return true;};
 const extra=m4.extraInventory;
 m4.extraInventory=()=>[...(extra?.()??[]),...(held?[held]:[])];
 m3.onFound=body=>events.emit({type:'body.found',time:clock.elapsed,id:body.id});
 const dialogue=new DialogueSystem(lines,layout.schedulePlaces,director,clock,rules.dialogue,events);
 dialogue.test=c=>script.test(c);
 const player:PlayerView={...layout.spawn,floor:1,speed:0,running:false,crouched:false,tampering:false,disguise:'suit',hidden:true};
 const crowd={zoneSight:{}};
 const run=(seconds:number,keys:readonly string[]=[])=>{
  const input=new Set(keys),step=1/15;
  for(let t=0;t<seconds-1e-9;t+=step){
   script.step(step,player,input);
   clock.step(step);script.beforeAi();applyDarkZones(director,crowd,script.darkZones());
   schedule.sync(step);schedule.step(step);director.step(step,player);schedule.sync(0);dialogue.step(step,player,m3.hotel.level);
   script.afterAi(player);
   m3.step(step,player,0,new Set());
  }
 };
 const walkPlayer=(at:Position)=>Object.assign(player,at,{floor:floorOf(at.y)});
 const action=(id:string,seconds=3)=>{const act=mission.acts.find(a=>a.id===id)!;walkPlayer(act.at);run(.15);run(seconds,['KeyE']);run(.15);};
 const disguise=(id:string)=>{m4.disguise=player.disguise=id;};
 const npc=(id:string)=>director.npcs.find(n=>n.id===id)!;
 const skip=(time:number)=>{clock.jump(time);script.seek();schedule.sync(0);dialogue.seek();};
 return {player,npc,world,director,events,clock,script,m3,m4,schedule,dialogue,run,action,skip,walkPlayer,disguise,
  setHeld:(item:string)=>{held=item;},
  push:(heading:number)=>stepWaterPush(layout.water,layout.waterPushes,director,player,heading)};
}
