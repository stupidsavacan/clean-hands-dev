// 2026-12-01 (round 2, crowd: HD31): the club's investor gets the escort rules the test stage had (A13 A14 A15):
// the escort waits outside the room the investor goes into (the toilet), a second guard walks with the investor while
// they are downstairs, and the escort goes looking when the investor is out of sight for long.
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
import {CollisionWorld,floorOf,type Position} from '../src/world.ts';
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
 // The agent stands out of everyone's way on the street.
 const p=():PlayerView=>({x:46,y:0,z:2,floor:0,disguise:'suit',speed:0,running:false,crouched:false,tampering:false});
 const npc=(id:string)=>director.npcs.find(n=>n.id===id)!;
 function tick(){
  field.step(step,p(),none);clock.step(step);field.beforeAi();schedule.sync(step);schedule.step(step);
  director.step(step,p());schedule.sync(0);field.afterAi(p());
 }
 const run=(seconds:number)=>{for(let i=0;i<Math.ceil(seconds/step);i++)tick();};
 const until=(ok:()=>boolean,max:number)=>{for(let t=0;t<max&&!ok();t+=.5)run(.5);return ok();};
 const jump=(time:number)=>{clock.jump(time);field.seek();schedule.sync(0);};
 return {director,field,schedule,clock,npc,run,until,jump};
}
const toilet=map.schedulePlaces.investor_3,door=stage.vip.waits[0].at,facingDoor=stage.vip.waits[0].heading;

test('HD31: club bodyguards wait at the door and walk in formation',()=>{
 const g=club(),investor=g.npc('investor'),escort=g.npc('escort'),guard=g.npc('patrol');
 const rules=g.field.vip!.escortRules!;
 assert.ok(rules,'the club has calm-time escort rules');
 // 5:11: the investor goes down to the floor; the patrolling bouncer walks behind, left.
 g.jump(305);
 assert.ok(g.until(()=>floorOf(investor.pos.y)===0&&gap(investor.pos,map.schedulePlaces.investor_1)<8,90),'downstairs '+JSON.stringify(investor.pos));
 g.run(4);
 assert.ok(gap(guard.pos,investor.pos)<3.2,'the bouncer is with the investor '+JSON.stringify([guard.pos,investor.pos]));
 assert.ok(gap(escort.pos,investor.pos)<2.5,'and the escort too');
 // 14:35: the toilet. The escort waits outside the door, facing it; the bouncer stands by.
 g.jump(870);
 assert.ok(g.until(()=>gap(investor.pos,toilet)<1,120),'the investor reached the toilet '+JSON.stringify(investor.pos));
 g.run(6);
 assert.equal(rules.waiting()?.place,'investor_3');
 assert.ok(gap(escort.pos,door)<.8,'the escort waits at the door '+JSON.stringify(escort.pos));
 assert.ok(Math.abs(Math.atan2(Math.sin(escort.heading-facingDoor),Math.cos(escort.heading-facingDoor)))<.4,'facing the door');
 assert.ok(gap(guard.pos,door)<3,'the bouncer waits round the door '+JSON.stringify(guard.pos));
 // Behind the screen for a minute: the escort knows where the investor is and does not go in to look.
 g.run(45);
 assert.ok(!g.field.flags.has('minder_missing'),'not missing while inside');
 assert.ok(gap(escort.pos,door)<.8,'still at the door');
 // Back upstairs to the VIP seats: the wait is over and the bouncer goes back to his rounds.
 assert.ok(g.until(()=>floorOf(investor.pos.y)===1,120),'back upstairs');
 assert.equal(rules.waiting(),null);
 assert.ok(gap(escort.pos,investor.pos)<2.5||floorOf(escort.pos.y)===1,'the escort follows again');
 assert.equal(g.field.errands.holders('formation').length,0,'the bouncer is off the formation');
});

test('HD31: in the club the escort looks for an investor taken out of sight',()=>{
 const g=club(),investor=g.npc('investor'),escort=g.npc('escort');
 g.jump(870);
 assert.ok(g.until(()=>gap(investor.pos,toilet)<1,120));
 g.run(4);
 // Something takes the investor away from the toilet, out of the escort's sight (a noise in the kitchen corridor).
 investor.state='distracted';investor.goal={x:42,y:0,z:7.5};investor.arrived=false;investor.timer=90;
 assert.ok(g.until(()=>g.field.flags.has('minder_missing'),40),'the escort noticed '+JSON.stringify([escort.pos,investor.pos]));
 assert.ok(g.until(()=>g.field.flags.has('minder_found'),60),'and found the investor');
});
