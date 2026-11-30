// 2026-12-01: routines (engine/routines.ts), mission scripts as data (engine/data-script.ts) and the scenario check
// (map-editor/scenario-checks.ts), with ids the club does not have where the engine is concerned.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {Director,type Mission,type Rules,type PlayerView} from '../src/ai.ts';
import {TraversalSchedule} from '../src/engine/schedule.ts';
import {MissionEvents} from '../src/events.ts';
import {NavGrid} from '../src/nav.ts';
import {MissionClock} from '../src/schedule.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld} from '../src/world.ts';
import {M3System} from '../src/m3.ts';
import {M4System,type Checkpoint} from '../src/m4.ts';
import {expandSchedule,planFromRoutine,type Routine} from '../src/engine/routines.ts';
import {DataScript,type ScriptData} from '../src/engine/data-script.ts';
import {checkScenario} from '../src/map-editor/scenario-checks.ts';
import {probeOf,type Doc} from '../src/map-editor/core.ts';
import {scenarioIssues} from '../scripts/scenario-check.ts';
import map from '../src/data/club-map.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};

const read=(n:string)=>JSON.parse(readFileSync(new URL('../src/data/'+n+'.json',import.meta.url),'utf8'));
const loop=rules.schedule.loop;

test('routines: a plan from 0 to the loop, back to back, the same every time for the same seed',()=>{
 const routine:Routine={steps:[{place:'{id}_a',do:'dance',seconds:[40,90],weight:2},{places:['bar_1','bar_2'],do:'drink',seconds:[30,60]},{place:'{id}_missing',do:'sit',seconds:[10,20]}]};
 const places={p1_a:{},bar_1:{},bar_2:{}};
 const a=planFromRoutine(routine,'p1',places,loop),b=planFromRoutine(routine,'p1',places,loop),c=planFromRoutine(routine,'p1',places,loop,99);
 assert.deepEqual(a,b);
 assert.notDeepEqual(a,c);
 assert.equal(a[0].from,0);assert.equal(a.at(-1)!.to,loop);
 for(let i=1;i<a.length;i++){assert.equal(a[i].from,a[i-1].to);assert.notEqual(a[i].place,a[i-1].place,'the same place twice in a row');}
 assert.ok(a.every(r=>r.place in places),'a step whose place the map lacks is skipped');
 assert.ok(a.some(r=>r.do==='drink')&&a.some(r=>r.do==='dance'));
});

test('the club guests and VIP tables are routines that give each of them a full plan in their own places',()=>{
 const source=read('club-schedule'),places=read('club-layout').schedulePlaces;
 const plans=expandSchedule(source,places,loop);
 const guests=Object.keys(source.actors).filter(id=>source.actors[id].routine);
 assert.equal(guests.length,20);
 for(const id of guests){
  const plan=plans.actors[id].plan;
  assert.equal(plan.at(-1)!.to,loop);
  assert.ok(plan.every(r=>r.place.startsWith(id+'_')),id);
 }
 // Staff keep their written plans.
 assert.deepEqual(plans.actors.technician,source.actors.technician);
});

test('the scenario check finds nothing wrong with the club and the test stage',()=>{
 for(const name of ['club','test-stage']){
  const errors=scenarioIssues(name).filter(i=>i.level==='error');
  assert.deepEqual(errors,[],name);
 }
});

test('the scenario check names broken places, unset flags, bad routines and a target that cannot make it in time',()=>{
 const doc={...read('club-layout'),devices:read('club-mission').devices} as Doc;
 const input={doc,schedule:read('club-schedule'),script:read('club-stage3'),chances:read('club-chances'),dialogue:read('club-dialogue'),rules:rules.schedule,probe:probeOf(doc)};
 input.script.scenes.drop.starts[0].lead=8;
 input.script.scenes.meet.stages[0].enter[0].order[0].to='nowhere';
 input.chances.drop.steps[1].done={flag:'never_set'};
 input.schedule.routines.guest.steps[0].seconds=[0,5];
 input.script.heard.no_such_line=[{flag:'drop_tech'}];
 const text=checkScenario(input).map(i=>`${i.level} ${i.text}`).join('\n');
 assert.match(text,/error .*場所がありません: nowhere/);
 assert.match(text,/error .*never_set を立てるものがありません/);
 assert.match(text,/error ルーティン guest の dance/);
 assert.match(text,/warning 場面 drop.*遅れます/);
 assert.match(text,/warning 聞いた時 no_such_line/);
});

// A tiny scene on the club's floor with people and names the club does not have.
function world(){
 const places=read('club-layout').schedulePlaces as Record<string,{x:number;y:number;z:number}>;
 const home=places.guest_01_0,bar=places.bartender_1_1;
 const base=map.npcs[0];
 const mission={...map,npcs:[{...base,id:'courier',label:'配達人',route:[[home.x,home.z,0]],floor:0}]} as unknown as Mission;
 const w=new CollisionWorld(mission),director=new Director(mission,w,new NavGrid(w),sightBoxes(mission),rules as Rules);
 const events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const schedulePlaces={home:{...home,heading:0,label:'家',outdoor:false}};
 const schedule=new TraversalSchedule({actors:{courier:{plan:[{from:0,to:loop,place:'home',do:'idle'}]}}},schedulePlaces,director,clock,events,[]);
 const m3=new M3System(director,map.hides,rules.m3),m4=new M4System(director,map.checkpoints as Checkpoint[],rules.m4,map.hides);
 const data:ScriptData={
  points:{counter:bar},
  acts:[{id:'bell',label:'ベルを鳴らす',at:{x:home.x+.5,y:0,z:home.z},seconds:.2}],
  holds:{bell:{blocked:[{if:{flag:'delivered'},text:'もう届いた。'}],done:[{start:{scene:'delivery',dueIn:20}}]}},
  scenes:{delivery:{starts:[{every:[600],lead:60,grace:5}],stages:[
   {enter:[{order:{npc:'courier',to:'counter',do:'idle'}}],next:{arrived:'courier'},stop:[{if:{late:60}}]},
   {enter:[{flag:'delivered',say:'届いた。'}],stop:[{if:{sinceStage:3}}]}]}},
 };
 const script=new DataScript({director,m3,m4,clock,events,schedule},{},data);
 const courier=director.npcs.find(n=>n.id==='courier')!;
 const p:PlayerView={x:home.x,y:0,z:home.z,floor:0,disguise:'suit',speed:0,running:false,crouched:false,tampering:false};
 const step=1/30;
 const run=(seconds:number,keys=new Set<string>())=>{for(let t=0;t<seconds;t+=step){
  script.step(step,p,keys);clock.step(step);script.beforeAi();schedule.sync(step);schedule.step(step);director.step(step,p);schedule.sync(0);script.afterAi(p);
 }};
 return {script,clock,courier,run,home,bar,p};
}

test('a data scene: a timed start sends someone off their schedule, arriving sets a flag, then they go back',()=>{
 const g=world();
 g.clock.jump(530);g.script.seek();
 g.run(5);
 assert.equal(g.script.scene,null,'not before the lead time');
 g.run(10);
 assert.equal(g.script.scene?.id,'delivery');
 assert.ok(g.courier.scriptedGoal,'sent off the schedule');
 g.run(60);
 assert.ok(g.script.flags.has('delivered'));
 assert.equal(g.script.reactionText,'届いた。');
 g.run(5);
 assert.equal(g.script.scene,null);
 assert.equal(g.courier.scriptedGoal,null,'back on the schedule');
});

test('a data hold spot: E starts a scene early, and its blocked line follows a flag',()=>{
 const g=world();
 assert.match(g.script.prompt(g.p)?.text??'',/ベルを鳴らす/);
 g.run(.4,new Set(['KeyE']));
 assert.ok(g.script.flags.has('bell'));
 assert.equal(g.script.scene?.id,'delivery');
 g.run(60);
 assert.ok(g.script.flags.has('delivered'));
});

test('timeline edits keep a plan back to back: move an edge, split, remove, write out a routine',async()=>{
 const ops=await import('../src/map-editor/schedule-edit.ts');
 const doc={...read('club-layout')} as Doc;
 const plan=()=>(doc.actors as Record<string,{plan:{from:number;to:number;place:string;do:string}[]}>).technician.plan;
 const whole=(p:{from:number;to:number}[])=>{assert.equal(p[0].from,0);assert.equal(p.at(-1)!.to,loop);for(let i=1;i<p.length;i++)assert.equal(p[i].from,p[i-1].to);};
 const edge=plan()[1].from;
 assert.ok(ops.moveBoundary(doc,'technician',1,edge+20));
 assert.equal(plan()[0].to,edge+20);assert.equal(plan()[1].from,edge+20);
 // An edge cannot squeeze a row under the shortest length.
 ops.moveBoundary(doc,'technician',1,-50);assert.equal(plan()[0].to,plan()[0].from+ops.MIN_ROW);
 const rows=plan().length;
 assert.ok(ops.splitRow(doc,'technician',2,(plan()[2].from+plan()[2].to)/2));assert.equal(plan().length,rows+1);whole(plan());
 assert.ok(ops.removeRow(doc,'technician',0));assert.equal(plan()[0].from,0);whole(plan());
 assert.ok(ops.setRow(doc,'technician',0,{do:'repair'}));assert.equal(plan()[0].do,'repair');
 // A routine guest written out gets exactly the plan the game would have made.
 const before=ops.expandedPlans(doc,loop).guest_03.plan;
 assert.ok(ops.routineToPlan(doc,'guest_03',loop));
 assert.deepEqual((doc.actors as Record<string,{plan:unknown}>).guest_03.plan,before);
 assert.ok(ops.useRoutine(doc,'guest_03','guest',5));
 assert.notDeepEqual(ops.expandedPlans(doc,loop).guest_03.plan,before);
});
