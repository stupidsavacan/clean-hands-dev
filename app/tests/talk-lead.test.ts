// 2026-12-01 (round 2, crowd: HD24): leading someone away by talking is a chance's script (data), never a general
// "talk to anyone" option. Ordinary leading is done with things, noise and being half-seen (the AI's own reactions).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {ACTION_RANK} from '../src/action-prompts.ts';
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
import clubLines from '../src/data/club-dialogue.json' with {type:'json'};
import stageLines from '../src/data/test-stage-dialogue.json' with {type:'json'};

const step=1/30;
function club(){
 const mission=map as unknown as Mission,world=new CollisionWorld(mission),nav=new NavGrid(world);
 const director=new Director(mission,world,nav,sightBoxes({...mission,walls:mission.walls.filter(w=>!map.collisionOnlyIds.includes(w.id))}),rules as Rules);
 const events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const m3=new M3System(director,map.hides,rules.m3),m4=new M4System(director,map.checkpoints as Checkpoint[],rules.m4,map.hides);
 const schedule=new TraversalSchedule(plans,map.schedulePlaces,director,clock,events,map.traversals);
 const field=new ClubChances(director,m3,m4,clock,events,chances,schedule);
 let pos:Position={x:46,y:0,z:2},disguise='suit';
 const p=():PlayerView=>({...pos,floor:floorOf(pos.y),disguise,speed:0,running:false,crouched:false,tampering:false});
 function tick(keys:Set<string>){
  field.step(step,p(),keys);clock.step(step);field.beforeAi();schedule.sync(step);schedule.step(step);
  director.step(step,p());schedule.sync(0);field.afterAi(p());
 }
 const run=(s:number,keys=new Set<string>())=>{for(let i=0;i<Math.ceil(s/step);i++)tick(keys);};
 return {director,field,run,p,npc:(id:string)=>director.npcs.find(n=>n.id===id)!,
  stand:(at:Position,d:string)=>{pos={...at};disguise=d;}};
}

test('HD24: leading by talk only happens in chance scripts',()=>{
 // No general way to talk to people: no prompt kind for it, and the stages' conversations only play lines.
 for(const kind of ['talk','invite','lead','persuade'])assert.ok(!(kind in ACTION_RANK),kind);
 const lineKeys=new Set(['place','speakers','lines','trigger','window','broadcastZone','if','variants']);
 for(const lines of [clubLines,stageLines])for(const [id,d] of Object.entries(lines as Record<string,object>))
  for(const k of Object.keys(d))assert.ok(lineKeys.has(k),`dialogue ${id}: ${k} (a conversation moves nobody)`);

 // Standing next to anyone and pressing the talk key (J) or E does nothing to them.
 const g=club();
 g.run(1);
 for(const id of ['bartender_1','gate_watch','investor','dj']){
  const n=g.npc(id),goal=n.scriptedGoal;
  g.stand({x:n.pos.x+.9,y:n.pos.y,z:n.pos.z},'manager');
  assert.equal(g.field.prompt(g.p()),null,`nothing to say to ${id}`);
  g.run(.5,new Set(['KeyJ','KeyE']));
  assert.equal(n.scriptedGoal,goal,`${id} goes nowhere`);
 }

 // The club's chance does it: the office phone, in the manager's (or a bouncer's) clothes, calls the investor away.
 const call=stage.acts.find(a=>a.id==='meet_call')!;
 const h=club(),investor=h.npc('investor');
 h.run(1);
 h.stand(call.at,'suit');
 assert.match(h.field.prompt(h.p())?.text??'',/店長か用心棒/,'blocked in a suit');
 h.run(3,new Set(['KeyE']));
 assert.equal(h.field.scene,null);
 h.stand(call.at,'manager');
 h.run(.2);
 h.run(call.seconds+.5,new Set(['KeyE']));
 assert.ok(h.field.flags.has('meet_call'),'the call was made');
 assert.equal(h.field.scene?.id,'meet','the chance scene leads the investor');
 h.run(1);
 assert.ok(investor.scriptedGoal,'the investor is on the way');
});
