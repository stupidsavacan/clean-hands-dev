// 2026-12-01 (round 2, crowd): the club's new jobs, written as its script data (club-stage3.json "jobs"): the rigged
// drop lights bring the technician to check them (and put them back), with the manager standing in; the blackout at
// the drop sends one of them to look at the lights from the DJ booth.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {ClubChances} from '../src/club/chances.ts';
import {TraversalSchedule} from '../src/engine/schedule.ts';
import {MissionEvents} from '../src/events.ts';
import {M3System} from '../src/m3.ts';
import {M4System,type Checkpoint} from '../src/m4.ts';
import {NavGrid} from '../src/nav.ts';
import {MissionClock} from '../src/schedule.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld,type Position} from '../src/world.ts';
import map from '../src/data/club-map.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};
import stage from '../src/data/club-stage3.json' with {type:'json'};
import plans from '../src/data/club-schedule.json' with {type:'json'};
import chances from '../src/data/club-chances.json' with {type:'json'};

const step=1/30,none=new Set<string>();
const gap=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.z-b.z);
function club(){
 const mission=map as unknown as Mission,world=new CollisionWorld(mission),nav=new NavGrid(world);
 const director=new Director(mission,world,nav,sightBoxes({...mission,walls:mission.walls.filter(w=>!map.collisionOnlyIds.includes(w.id))}),rules as Rules);
 const events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const m3=new M3System(director,map.hides,rules.m3),m4=new M4System(director,map.checkpoints as Checkpoint[],rules.m4,map.hides);
 const schedule=new TraversalSchedule(plans,map.schedulePlaces,director,clock,events,map.traversals);
 const field=new ClubChances(director,m3,m4,clock,events,chances,schedule);
 const said:string[]=[];
 let disguise='suit';
 const p=():PlayerView=>({x:46,y:0,z:2,floor:0,disguise,speed:0,running:false,crouched:false,tampering:false});
 function tick(){
  field.step(step,p(),none);clock.step(step);field.beforeAi();schedule.sync(step);schedule.step(step);
  director.step(step,p());schedule.sync(0);field.afterAi(p());
  if(field.reactionUntil>clock.elapsed&&said.at(-1)!==field.reactionText)said.push(field.reactionText);
 }
 const run=(s:number)=>{for(let i=0;i<Math.ceil(s/step);i++)tick();};
 const until=(ok:()=>boolean,max:number)=>{for(let t=0;t<max&&!ok();t+=.5)run(.5);return ok();};
 return {field,said,run,until,npc:(id:string)=>director.npcs.find(n=>n.id===id)!,flags:()=>field.flags,dress:(d:string)=>{disguise=d;}};
}
/** The agent has just rigged the drop lights (the hold-E spot is used up). */
function rig(g:ReturnType<typeof club>){g.field.holds.done.add('drop_lights');g.field.run([{flag:'drop_lights'}]);}
const rigAt=stage.points.lightRig;

test('club job: rigged drop lights bring the technician to check them, and he puts them back',()=>{
 const g=club(),tech=g.npc('technician');
 g.run(1);rig(g);
 g.run(35);
 assert.ok(!g.flags().has('check_drop_lights_started'),'not at once (after 40 s)');
 g.run(6);
 assert.equal(g.field.jobs!.workerOf('check_drop_lights'),'technician');
 assert.ok(g.said.some(s=>s.includes('照明の具合を見に行く')),g.said.join(' / '));
 assert.ok(g.until(()=>g.flags().has('check_drop_lights_done'),120),'checked '+JSON.stringify(tech.pos));
 assert.ok(gap(tech.pos,rigAt)<1.2,'at the light rig');
 assert.ok(!g.flags().has('drop_lights'),'the rig is undone');
 assert.ok(!g.field.holds.done.has('drop_lights'),'and the agent can rig it again');
});

test('club job: with the technician down the manager stands in; with both down, the agent in overalls is asked',()=>{
 const g=club();
 g.npc('technician').life='unconscious';
 g.run(1);rig(g);
 g.run(41);
 assert.equal(g.field.jobs!.workerOf('check_drop_lights'),'manager','the manager comes instead');
 assert.ok(g.until(()=>g.flags().has('check_drop_lights_done'),150),'checked by the manager '+JSON.stringify(g.npc('manager').pos));
 // Again, nobody left: in the technician's clothes the agent is asked.
 g.npc('manager').life='unconscious';g.dress('technician');
 rig(g);
 g.run(42);
 assert.ok(g.flags().has('check_drop_lights_asked'));
 assert.ok(g.said.some(s=>s.includes('技術の人')),g.said.join(' / '));
 assert.ok(g.flags().has('drop_lights'),'nobody undid it');
});

test('club job: after the drop blackout someone checks the lights from the DJ booth, once',()=>{
 const g=club(),tech=g.npc('technician');
 g.run(1);
 g.field.run([{flag:'drop_blackout'}]);
 g.run(6);
 assert.equal(g.field.jobs!.workerOf('check_house_lights'),'technician');
 assert.ok(g.until(()=>g.flags().has('check_house_lights_done'),120),'checked '+JSON.stringify(tech.pos));
 assert.ok(gap(tech.pos,map.schedulePlaces.technician_1)<1.2,'at the DJ booth');
 g.run(10);
 assert.equal(g.field.jobs!.workerOf('check_house_lights'),undefined,'only once');
});
