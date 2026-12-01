// 2026-12-01 (backlog, crowd: A18 01-08 01-09 01-11 01-13 04-01 05-04 05-07 05-14 05-15 07-16 09-12 09-13 09-15):
// what people say, do and when, following what happened, on the test stage's data (the map the club's code is not).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {DeviceSystem,type DeviceDef} from '../src/devices.ts';
import {DataScript,type ScriptData} from '../src/engine/data-script.ts';
import {TraversalSchedule,type NpcTraversal} from '../src/engine/schedule.ts';
import {DialogueSystem,type DialogueData} from '../src/dialogue.ts';
import {MissionEvents} from '../src/events.ts';
import {M3System} from '../src/m3.ts';
import {M4System,type Checkpoint} from '../src/m4.ts';
import {NavGrid} from '../src/nav.ts';
import {MissionClock} from '../src/schedule.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld,floorOf,type Position} from '../src/world.ts';
import {buildGameMap,type MapLayout} from '../src/map-layout.ts';
import layout from '../src/data/test-stage-layout.json' with {type:'json'};
import plans from '../src/data/test-stage-schedule.json' with {type:'json'};
import stage from '../src/data/test-stage-mission.json' with {type:'json'};
import lines from '../src/data/test-stage-dialogue.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};

const step=1/30,none=new Set<string>();
function testStage(){
 const map=buildGameMap(layout as unknown as MapLayout&Record<string,unknown>,{section:{id:'test',label:'検証ステージ',surface:'carpet'}});
 const mission=map as unknown as Mission,world=new CollisionWorld(mission),nav=new NavGrid(world);
 const director=new Director(mission,world,nav,sightBoxes(mission),rules as Rules);
 const events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const m3=new M3System(director,map.hides as never,rules.m3 as never),m4=new M4System(director,(map.checkpoints??[]) as Checkpoint[],rules.m4 as never,map.hides as never);
 const schedule=new TraversalSchedule(plans as never,map.schedulePlaces as never,director,clock,events,map.traversals as NpcTraversal[]);
 const field=new DataScript({director,m3,m4,clock,events,schedule},{},stage as unknown as ScriptData);
 const dialogue=new DialogueSystem(lines as unknown as DialogueData,map.schedulePlaces as never,director,clock,rules.dialogue,events);
 dialogue.test=c=>field.test(c as never);
 const looks:Position[]=[];field.onCrowd=at=>looks.push(at);
 const said:string[]=[];
 const flags=()=>[...field.flags];
 let disguise='suit';
 const pos={x:15,y:0,z:2};
 const p=():PlayerView=>({...pos,floor:floorOf(pos.y),disguise,speed:0,running:false,crouched:false,tampering:false});
 function tick(){
  field.step(step,p(),none);
  clock.step(step);field.beforeAi();schedule.sync(step);schedule.step(step);
  director.step(step,p());schedule.sync(0);
  dialogue.step(step,p(),m3.hotel.level);field.afterAi(p());
  if(field.reactionUntil>clock.elapsed&&said.at(-1)!==field.reactionText)said.push(field.reactionText);
 }
 const run=(seconds:number)=>{for(let i=0;i<Math.ceil(seconds/step);i++)tick();};
 const until=(test:()=>boolean,max:number)=>{for(let t=0;t<max&&!test();t+=.5)run(.5);return test();};
 const jump=(time:number)=>{clock.jump(time);field.seek();schedule.sync(0);dialogue.seek();};
 const npc=(id:string)=>director.npcs.find(n=>n.id===id)!;
 return {director,m3,field,dialogue,clock,events,schedule,looks,said,flags,run,until,jump,npc,setDisguise:(d:string)=>{disguise=d;}};
}
const breaker=stage.jobs.fix_breaker.to as Position;
const gap=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.z-b.z);

test('07-16/05-15: a tripped breaker sends the rigger down to fix it, the light comes back, and he goes back to work',()=>{
 const g=testStage();
 g.run(130);
 const rigger=g.npc('rigger');
 assert.equal(floorOf(rigger.pos.y),1,'up on the gallery by his schedule');
 g.field.run([{flag:'breaker'}]);
 assert.equal(g.field.darkZones().works,.45);
 g.run(3);
 assert.ok(!g.flags().includes('fix_breaker_started'),'not at once (after)');
 g.run(4);
 assert.ok(g.flags().includes('fix_breaker_started'));
 assert.ok(g.said.some(s=>s.includes('ブレーカーを直しに行く')),g.said.join(' / '));
 assert.ok(g.until(()=>g.flags().includes('fix_breaker_done'),90),'fixed '+JSON.stringify(rigger.pos));
 assert.ok(!g.flags().includes('fix_breaker_handover'),'climbing down the ladder is not dropping out');
 assert.ok(!g.field.flags.has('breaker'),'the flag is cleared');
 assert.equal(g.field.darkZones().works,undefined,'and the light is back');
 assert.ok(g.until(()=>floorOf(rigger.pos.y)===1,60),'back up to the gallery');
});

test('HD23: the breaker job repairs authored equipment and the wrench-only radio stays broken',()=>{
 const g=testStage(),devices=new DeviceSystem(g.director,layout.devices as DeviceDef[],()=>0);
 g.field.setDeviceFault=(id,broken)=>devices.setBroken(id,broken);
 g.field.isDeviceBroken=id=>devices.isBroken(id);
 let held='';g.m3.heldItem=()=>held;
 const radio=stage.acts.find(a=>a.id==='sabotage_radio')!;
 const player:PlayerView={...radio.at,floor:0,disguise:'suit',speed:0,running:false,crouched:false,tampering:false};
 const e=new Set(['KeyE']);
 assert.ok(layout.worldItems.some(w=>w.item==='wrench'));
 assert.equal(g.field.step(.02,player,e),false);
 assert.ok(!g.field.action);
 held='wrench';
 assert.equal(g.field.step(.02,player,e),true);
 held='';
 g.field.step(1,player,e);
 assert.ok(!g.field.action);
 assert.equal(devices.isBroken('test-radio'),false);
 g.field.step(.02,player,none);held='wrench';
 g.field.step(.02,player,e);g.field.step(2,player,e);
 assert.equal(devices.isBroken('test-radio'),true);
 g.field.step(.02,player,none);
 g.run(130);
 const at={...player,...stage.acts.find(a=>a.id==='breaker')!.at};
 g.field.step(.02,at,e);g.field.step(3.1,at,e);
 assert.equal(devices.isBroken('breaker'),true);
 assert.equal(g.field.darkZones().works,.45);
 assert.ok(g.until(()=>!devices.isBroken('breaker'),90),'only the scripted job repairs the breaker');
 assert.equal(g.field.darkZones().works,undefined);
 assert.equal(devices.isBroken('test-radio'),true);
});

test('05-14: the rigger knocked out on the way, the next on the list takes the job over; nobody left, the agent in overalls is asked',()=>{
 const g=testStage();
 g.run(2);
 g.field.run([{flag:'breaker'}]);
 g.run(7);
 assert.equal(g.field.jobs!.workerOf('fix_breaker'),'rigger');
 g.npc('rigger').life='unconscious';
 g.run(1);
 assert.ok(g.flags().includes('fix_breaker_handover'));
 assert.equal(g.field.jobs!.workerOf('fix_breaker'),'clerk','the clerk stands in');
 assert.ok(g.until(()=>g.flags().includes('fix_breaker_done'),90),'fixed by the stand-in '+JSON.stringify(g.npc('clerk').pos));
 assert.ok(gap(g.npc('clerk').pos,breaker)<1.5);
 // Again, with both down: nobody comes; in the technician's overalls the agent is asked (04-01).
 g.npc('clerk').life='unconscious';
 g.field.run([{flag:'breaker'}]);
 g.run(8);
 assert.equal(g.field.jobs!.workerOf('fix_breaker'),undefined);
 assert.ok(!g.flags().includes('fix_breaker_asked'),'not in a suit');
 g.setDisguise('technician');g.run(1);
 assert.ok(g.flags().includes('fix_breaker_asked'));
 assert.ok(g.said.at(-1)?.includes('明かりを見てくれ'));
});

test('05-14/05-04: the toast is put off while the works are dark, at most twice, and starts on time otherwise',()=>{
 const on=testStage();
 on.jump(560);on.run(45);
 assert.equal(on.field.scene?.id,'toast','starts by its time');
 assert.ok(on.until(()=>on.flags().includes('toast'),60),'the host is in the lobby');
 assert.ok(on.looks.length>0,'the crowd is told to look (01-13)');
 const off=testStage();
 // Nobody can fix it: the rigger and the clerk are down.
 off.npc('rigger').life='unconscious';off.npc('clerk').life='unconscious';
 off.field.run([{flag:'breaker'}]);
 off.jump(560);off.run(45);
 assert.equal(off.field.scene,null,'put off');
 assert.ok(off.flags().includes('toast_delayed'));
 assert.ok(off.said.some(s=>s.includes('乾杯は待とう')));
 off.run(60);
 assert.equal(off.field.scene,null,'put off a second time');
 off.run(62);
 assert.equal(off.field.scene?.id,'toast','after maxDelays it goes ahead in the dark');
});

test('A18/05-07: what the host and the bodyguard say at the toast follows what happened',()=>{
 const said=(prepare:(g:ReturnType<typeof testStage>)=>void)=>{
  const g=testStage();prepare(g);
  g.jump(560);
  g.until(()=>!!g.dialogue.playback.get('toast_talk')?.playing,120);
  return g.dialogue.linesOf('toast_talk')[0][1];
 };
 assert.equal(said(()=>{}),'今夜は静かでいい');
 assert.equal(said(g=>g.field.run([{flag:'fix_breaker_done'}])),'さっきの停電は何だった？');
 assert.equal(said(g=>g.events.emit({type:'body.found',time:0,id:'clerk',life:'dead',judgement:'murder'})),'倒れた人がいたと聞いた');
 // Outside the toast they do not talk (if).
 const g=testStage();g.run(30);
 assert.equal(g.dialogue.playback.get('toast_talk')?.playing,false);
});

test('01-09: the lobby lights dim for the last part of the night (between), and conditions read the time',()=>{
 const g=testStage();
 g.jump(1400);g.run(1);
 assert.equal(g.field.darkZones().lobby,undefined);
 g.jump(1550);g.run(1);
 assert.equal(g.field.darkZones().lobby,.7);
 assert.equal(g.field.test({between:[1700,100]}),false);
 g.jump(1750);assert.equal(g.field.test({between:[1700,100]}),true,'a window past the end of the loop wraps');
 assert.equal(g.field.test({down:'clerk'}),false);
 g.npc('clerk').life='dead';assert.equal(g.field.test({down:'clerk'}),true);
});

test('09-12/09-15: with the host down, the clerk stands in for the toast',()=>{
 const g=testStage();
 g.npc('host').life='unconscious';
 g.jump(560);g.run(45);
 assert.equal(g.field.scene?.id,'toast');
 assert.ok(g.flags().includes('stand_in'));
 assert.ok(g.until(()=>g.flags().includes('toast'),80),'the clerk reached the lobby '+JSON.stringify(g.npc('clerk').pos));
 assert.ok(gap(g.npc('clerk').pos,{x:8,y:0,z:6})<1.5);
});

test('the scenario check reads jobs, stand-ins, delays and the new conditions',async()=>{
 const {checkScenario}=await import('../src/map-editor/scenario-checks.ts');
 const base={doc:layout as never,schedule:plans as never,chances:{},dialogue:lines as never,rules:rules.schedule};
 assert.deepEqual(checkScenario({...base,script:stage as never}).filter(i=>i.level==='error'),[]);
 const broken={...stage,standIns:{host:['nobody']},
  jobs:{bad:{when:{job:'missing',between:[10]},by:['ghost'],to:'nowhere',seconds:0,done:[{crowd:{look:'nowhere'}}]}}};
 const text=checkScenario({...base,script:broken as never}).filter(i=>i.level==='error').map(i=>i.text).join('\n');
 for(const word of ['nobody','ghost','missing','between','nowhere','seconds'])assert.match(text,new RegExp(word));
});
