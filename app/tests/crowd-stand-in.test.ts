// 2026-12-01 (round 2, crowd: HD32): a crowd member picked to report becomes a real NPC (engine/crowd-stand-in.ts).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {ClubCrowd,type CrowdData,type Extra} from '../src/engine/crowd.ts';
import {crowdModel} from '../src/engine/crowd-stand-in.ts';
import {TraversalSchedule} from '../src/engine/schedule.ts';
import {DetectionSystem,type DetectionData} from '../src/detection.ts';
import {MissionEvents} from '../src/events.ts';
import {M3System} from '../src/m3.ts';
import {NavGrid} from '../src/nav.ts';
import {MissionClock} from '../src/schedule.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld,type Position} from '../src/world.ts';
import map from '../src/data/club-map.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};
import plans from '../src/data/club-schedule.json' with {type:'json'};
import crowdData from '../src/data/club-crowd.json' with {type:'json'};
import detectionData from '../src/data/club-detection.json' with {type:'json'};

const step=1/30;
function club(data:CrowdData=crowdData as unknown as CrowdData){
 const mission=map as unknown as Mission,world=new CollisionWorld(mission),nav=new NavGrid(world);
 const director=new Director(mission,world,nav,sightBoxes({...mission,walls:mission.walls.filter(w=>!map.collisionOnlyIds.includes(w.id))}),rules as Rules);
 const events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const m3=new M3System(director,map.hides,rules.m3);
 const schedule=new TraversalSchedule(plans,map.schedulePlaces,director,clock,events,map.traversals);
 const crowd=new ClubCrowd(director,data,1);
 const detection=new DetectionSystem(director,events,m3.hotel,[],detectionData as unknown as DetectionData,map as never);
 const log:string[]=[];events.on(e=>{if(e.type.startsWith('witness.'))log.push(e.type+':'+e.id);});
 let pos:Position={x:46,y:0,z:2};
 const p=():PlayerView=>({...pos,floor:0,disguise:'suit',speed:0,running:false,crouched:false,tampering:false});
 function tick(){
  clock.step(step);schedule.sync(step);schedule.step(step);director.step(step,p());schedule.sync(0);
  crowd.step(clock.elapsed,p());
  detection.step(step,p(),{illegal:false,trespass:false,carrying:false},clock.elapsed,false,false);
 }
 const run=(s:number)=>{for(let i=0;i<Math.ceil(s/step);i++)tick();};
 const until=(ok:()=>boolean,max:number)=>{for(let t=0;t<max&&!ok();t+=.5)run(.5);return ok();};
 /** The agent kills someone right in front of a dancer on the main floor; the agent then walks off the street. */
 function kill(){
  const n=crowd.people.find(x=>x.place.floor===0&&x.place.zone==='C'&&!x.seat)!;
  pos={x:n.x+Math.sin(n.heading)*2,y:0,z:n.z+Math.cos(n.heading)*2};
  crowd.violence(p(),clock.elapsed,'kill');
  pos={x:46,y:0,z:2};
  return {x:n.x+Math.sin(n.heading)*2,y:0,z:n.z+Math.cos(n.heading)*2};
 }
 return {director,crowd,detection,clock,log,run,until,kill,m3};
}
const standInOf=(g:ReturnType<typeof club>)=>g.crowd.standIns!.live[0];

test('HD32: a crowd member picked as reporter becomes a full NPC',()=>{
 const g=club(),before=g.director.npcs.length;
 g.run(1);
 g.kill();
 const live=standInOf(g);
 assert.ok(live,'someone stands in');
 const n=live.npc,figure=live.figure as Extra;
 const live2=g.crowd.standIns!.live.length;
 assert.ok(live2>=1&&live2<=g.crowd.standIns!.data.max,'one per cluster that saw it, at most max');
 assert.equal(g.director.npcs.length,before+live2,'real NPCs were added to the director');
 assert.equal(figure.life.phase,'npc','the figure is hidden while the NPC stands in');
 assert.equal(g.crowd.standIns!.models.get(n.id),crowdModel(figure),'in the same clothes');
 assert.ok(Math.hypot(n.pos.x-figure.x,n.pos.z-figure.z)<.01,'where the figure stood');
 assert.equal(n.state,'report');assert.ok(n.active);
 assert.equal(n.witness?.disguise,undefined,'they say where, not who');
 // A real witness: runs to a guard (detection.ts), tells them, walks back and becomes a figure again.
 assert.ok(g.until(()=>g.log.includes('witness.reported:'+n.id),60),'told a guard '+JSON.stringify(n.pos));
 assert.ok(g.log.includes('witness.started:'+n.id));
 assert.ok(g.m3.hotel.level>0||g.director.npcs.some(x=>x.guard&&x.state!=='patrol'),'the guards know');
 assert.ok(g.until(()=>figure.life.phase!=='npc',90),'back home '+JSON.stringify([n.pos,figure.home]));
 assert.equal(n.active,false,'the NPC is put away');
 assert.equal(g.crowd.standIns!.live.length,0);
});

test('HD32: the stand-in can be knocked out on the way; the report never arrives and the figure stays gone',()=>{
 const g=club();
 g.run(1);
 g.kill();
 const {npc:n,figure}=standInOf(g);
 g.run(.2);
 n.life='unconscious';
 g.run(20);
 assert.ok(!g.log.includes('witness.reported:'+n.id),'nobody was told');
 assert.equal(figure.life.phase,'npc','the figure stays hidden: the person lies there as a body');
 assert.equal(g.crowd.standIns!.live.length,0);
 // The cluster calms down without them.
 assert.ok(g.until(()=>!g.crowd.clusters.some(c=>c.origin),240),'calm again');
 assert.equal(figure.life.phase,'npc');
});

test('HD32: at most `max` real NPCs at a time; without standIn the crowd keeps its light reporter',()=>{
 const g=club({...(crowdData as unknown as CrowdData),standIn:{max:0}}),before=g.director.npcs.length;
 g.run(1);
 g.kill();
 assert.equal(g.director.npcs.length,before,'no NPC added');
 assert.ok(g.crowd.people.some(n=>n.life.phase==='report'),'a light reporter runs instead');
 const off=club({...(crowdData as unknown as CrowdData),standIn:undefined});
 assert.equal(off.crowd.standIns,null);
});
