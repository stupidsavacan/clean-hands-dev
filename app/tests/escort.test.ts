// 2026-12-01 (backlog, crowd): VIP protection beyond the first safe room (A13-A17, 06-18, 09-07), on NPC ids the club
// does not have, so the engine parts stay map-free.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Director,type Mission,type Rules} from '../src/ai.ts';
import {TraversalSchedule} from '../src/engine/schedule.ts';
import {MissionEvents} from '../src/events.ts';
import {NavGrid} from '../src/nav.ts';
import {MissionClock,type ScheduleData} from '../src/schedule.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld,type Position} from '../src/world.ts';
import {Errands} from '../src/engine/errands.ts';
import {VipProtection,type VipConfig} from '../src/engine/vip.ts';
import {M3System} from '../src/m3.ts';
import {EscortRules} from '../src/engine/escort.ts';
import {scenarioIssues} from '../scripts/scenario-check.ts';
import map from '../src/data/club-map.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};
import stage3 from '../src/data/club-stage3.json' with {type:'json'};

type Who={id:string;at:[number,number];role?:string};
type Row=[number,number,string];
export function escortStage(npcs:Who[],places:Record<string,Position>,plans:Record<string,string|Row[]|{follow:string;offset?:number[]}>){
 const base=map.npcs.find(n=>n.role==='guest')!,guard=map.npcs.find(n=>n.role==='guard')!;
 const mission={...map,npcs:npcs.map(n=>({...(n.role==='guard'?guard:base),id:n.id,label:n.id,route:[[n.at[0],n.at[1],0]],floor:0}))} as unknown as Mission;
 const world=new CollisionWorld(mission),director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),rules as Rules);
 const loop=rules.schedule.loop,events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const allPlaces=Object.fromEntries(Object.entries(places).map(([k,p])=>[k,{...p,heading:0,label:k,outdoor:false}]));
 const data:ScheduleData={actors:Object.fromEntries(Object.entries(plans).map(([id,p])=>[id,typeof p==='string'?{plan:[{from:0,to:loop,place:p,do:'idle'}]}:Array.isArray(p)?{plan:p.map(([from,to,place])=>({from,to:to<0?loop:to,place,do:'idle'}))}:{plan:[],follow:p.follow,offset:p.offset}]))};
 const schedule=new TraversalSchedule(data,allPlaces,director,clock,events,[]);
 const far={x:0,y:0,z:0,floor:0,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
 const after:((t:number)=>void)[]=[];
 const run=(seconds:number)=>{for(let t=0;t<seconds;t+=1/30){clock.step(1/30);schedule.sync(1/30);schedule.step(1/30);director.step(1/30,far);schedule.sync(0);for(const f of after)f(clock.elapsed);}};
 return {director,schedule,run,clock,events,after,npc:(id:string)=>director.npcs.find(n=>n.id===id)!};
}
const gap=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.z-b.z);

function vipStage(lockdown:Partial<VipConfig['lockdown']>={},calm:Partial<VipConfig>={},mayor:string|Row[]='stage_spot'){
 const g=escortStage([{id:'mayor',at:[24,20]},{id:'aide',at:[25,20],role:'guard'},{id:'officer',at:[22,22],role:'guard'}],
  {stage_spot:{x:24,y:0,z:20},beat:{x:22,y:0,z:22},lounge:{x:30,y:0,z:16}},{mayor,aide:{follow:'mayor'},officer:'beat'});
 const errands=new Errands(g.schedule),m3=new M3System(g.director,[],rules.m3 as never),flags:string[]=[];
 const config:VipConfig={target:'mayor',escort:'aide',
  lockdown:{enabled:true,guards:2,guardRadius:30,gunshotSmall:10,gunshotLoud:30,screamRadius:14,holdSeconds:20,
   rooms:stage3.vip.lockdown.rooms as VipConfig['lockdown']['rooms'],...lockdown},
  escortCheck:{enabled:false,seconds:5,widenSeconds:5,widenGuards:1,widenRadius:4},
  escape:{enabled:false,afterLockdowns:2,exit:{x:0,y:0,z:0}},searchEnforcers:{enabled:false,seconds:0},...calm};
 const vip=new VipProtection(g.director,m3,g.clock,g.events,errands,config,id=>flags.push(id),()=>{},id=>g.schedule.states.get(id));
 g.after.push(t=>vip.step(t));
 return {...g,vip,errands,flags,config};
}

test('A16: trouble at the safe room in use moves the VIP and their guards to the other room, once',()=>{
 const g=vipStage({relocateRadius:8,maxMoves:1,extendSeconds:30});
 const [office,upstairs]=g.config.lockdown.rooms,mayor=g.npc('mayor');
 g.run(.5);
 g.vip.alarm({x:26,y:0,z:21},'gunshot','small');
 // Upstairs is farther from a shot on the dance floor (a floor counts as ten metres).
 assert.deepEqual(mayor.goal,upstairs.at);
 for(let i=0;i<90&&gap(mayor.pos,upstairs.at)>=1;i++)g.run(1);
 assert.ok(gap(mayor.pos,upstairs.at)<1.2,'reached the first room '+JSON.stringify(mayor.pos));
 // A shot right at that room: they move to the other one, with the same guards.
 const guards=g.errands.holders('vip');
 g.vip.alarm({x:upstairs.at.x+2,y:upstairs.at.y,z:upstairs.at.z},'gunshot','small');
 assert.ok(g.flags.includes('vip_relocate'));
 assert.deepEqual(mayor.goal,office.at);
 assert.deepEqual(g.errands.holders('vip').sort(),guards.sort(),'the same guards go with them');
 for(const m of guards)assert.ok(office.posts.some(p=>gap(p,m.scriptedGoal!)<1.3),m.id+' has a post at the new room');
 for(let i=0;i<90&&gap(mayor.pos,office.at)>=1;i++)g.run(1);
 assert.ok(gap(mayor.pos,office.at)<1.2,'reached the second room '+JSON.stringify(mayor.pos));
 // Trouble at the second room: no third move (maxMoves), they stay in longer instead.
 g.run(1);
 g.vip.alarm({x:office.at.x+2,y:0,z:office.at.z},'gunshot','small');
 assert.equal(g.flags.filter(f=>f==='vip_relocate').length,1);
 assert.ok(g.flags.includes('vip_hold_extended'));
 g.run(22);
 assert.ok(!g.flags.includes('vip_lockdown_end'),'held past holdSeconds because of the new shot');
 g.run(10);
 assert.ok(g.flags.includes('vip_lockdown_end'));
 assert.equal(g.errands.holders('vip').length,0,'everyone back to their schedule');
});

test('A17: without relocation settings a second alarm only extends the hold, and none of it without extendSeconds',()=>{
 for(const extend of [0,30]){
  const g=vipStage(extend?{extendSeconds:extend}:{}),mayor=g.npc('mayor'),[office]=g.config.lockdown.rooms;
  g.run(.5);
  g.vip.alarm({x:20,y:3.5,z:16},'gunshot','loud');
  assert.deepEqual(mayor.goal,office.at,'the shot was upstairs, so the office');
  for(let i=0;i<60&&gap(mayor.pos,office.at)>=1;i++)g.run(1);
  g.run(15);
  g.vip.alarm({x:mayor.pos.x+3,y:0,z:mayor.pos.z},'gunshot','small');
  assert.equal(g.flags.filter(f=>f==='vip_lockdown').length,1,'not a second lockdown');
  assert.equal(g.flags.includes('vip_relocate'),false);
  g.run(8);
  assert.equal(g.flags.includes('vip_lockdown_end'),!extend,'extended only with extendSeconds');
  g.run(30);
  assert.ok(g.flags.includes('vip_lockdown_end'));
 }
});

test('A13: while the VIP is at a place with a wait spot the escort waits there, then follows again',()=>{
 const wait={x:24,y:0,z:16};
 const g=vipStage({},{waits:[{place:'lounge',at:wait,heading:Math.PI/2}]},[[0,8,'stage_spot'],[8,45,'lounge'],[45,-1,'stage_spot']]);
 const mayor=g.npc('mayor'),aide=g.npc('aide');
 g.run(6);
 assert.ok(gap(aide.pos,mayor.pos)<2.5,'following at first');
 g.run(24);
 assert.ok(gap(mayor.pos,{x:30,y:0,z:16})<1,'the VIP is in the lounge');
 assert.equal(g.vip.escortRules!.waiting()?.place,'lounge');
 assert.ok(gap(aide.pos,wait)<.8,'the escort waits at its spot, not at the VIP '+JSON.stringify(aide.pos));
 assert.ok(Math.abs(aide.heading-Math.PI/2)<.3,'facing the way the data says');
 g.run(25);
 assert.equal(g.vip.escortRules!.waiting(),null);
 assert.ok(gap(aide.pos,mayor.pos)<2.5,'following again '+JSON.stringify([aide.pos,mayor.pos]));
});

test('A14: an escort who loses sight of the VIP goes to where they were, then to where they are, and stops when they see them',()=>{
 const wait={x:24,y:0,z:16};
 const g=vipStage({},{waits:[{place:'lounge',at:wait}],missing:{seconds:6,radius:9}},[[0,1,'stage_spot'],[1,-1,'lounge']]);
 const mayor=g.npc('mayor'),aide=g.npc('aide');
 g.run(20);
 assert.ok(gap(aide.pos,wait)<.8,'waiting');
 // Something lures the VIP away out of the escort's sight (a noise they go to look at, for a long while).
 const lured={x:12.5,y:0,z:35.1};
 mayor.state='distracted';mayor.goal=lured;mayor.arrived=false;mayor.timer=60;
 g.run(5);
 assert.ok(!g.flags.includes('minder_missing'),'not yet');
 for(let i=0;i<20&&!g.flags.includes('minder_missing');i++)g.run(1);
 assert.ok(g.flags.includes('minder_missing'),'the escort noticed');
 assert.ok(g.errands.holds(aide,'minder'));
 for(let i=0;i<60&&!g.flags.includes('minder_found');i++)g.run(1);
 assert.ok(g.flags.includes('minder_found'),'found them '+JSON.stringify([aide.pos,mayor.pos]));
 assert.equal(g.errands.holds(aide,'minder'),false,'stops looking');
 g.run(6);
 assert.ok(gap(aide.pos,mayor.pos)<2.5,'and stays with them instead of going back to the door '+JSON.stringify([aide.pos,mayor.pos]));
});

test('A15: a formation guard walks behind the VIP, waits by the escort while the VIP is inside, and takes a post in a lockdown',()=>{
 const wait={x:24,y:0,z:16};
 const g=vipStage({},{waits:[{place:'lounge',at:wait,heading:0}],formation:{guards:['officer'],offsets:[[-1.3,-1.1]]}},[[0,30,'stage_spot'],[30,-1,'lounge']]);
 const mayor=g.npc('mayor'),officer=g.npc('officer');
 g.run(10);
 // Behind and to the left of the VIP, in the VIP's own frame.
 const h=mayor.heading,dx=officer.pos.x-mayor.pos.x,dz=officer.pos.z-mayor.pos.z;
 const right=dx*Math.cos(h)-dz*Math.sin(h),forward=dx*Math.sin(h)+dz*Math.cos(h);
 assert.ok(right<-.6&&forward<-.4,`behind left: right ${right.toFixed(2)} forward ${forward.toFixed(2)}`);
 g.run(30);
 assert.ok(gap(officer.pos,{x:wait.x-1.3,y:0,z:wait.z-1.1})<1,'round the wait spot '+JSON.stringify(officer.pos));
 g.vip.alarm({x:mayor.pos.x+2,y:0,z:mayor.pos.z},'gunshot','small');
 g.run(1);
 assert.equal(g.errands.holds(officer,'formation'),false,'the lockdown takes over');
 assert.ok(g.errands.holds(officer,'vip'));
});

test('A14 for anyone: a manager who has not seen a worker for a while goes to look (minders)',()=>{
 const g=escortStage([{id:'boss',at:[24,20]},{id:'hand',at:[26,20]}],{desk:{x:24,y:0,z:20},bench:{x:26,y:0,z:20}},{boss:'desk',hand:'bench'});
 const errands=new Errands(g.schedule),flags:string[]=[];
 const rules=new EscortRules(g.director,errands,{minders:[{who:'boss',of:'hand',seconds:5,radius:10}]},id=>g.schedule.states.get(id),id=>flags.push(id));
 g.after.push(t=>rules.step(t));
 g.run(3);
 errands.send(g.npc('hand'),'job',{x:16.4,y:0,z:32.6});
 for(let i=0;i<40&&!flags.includes('minder_found');i++)g.run(1);
 assert.deepEqual(flags,['minder_missing','minder_found']);
 g.run(15);
 assert.ok(gap(g.npc('boss').pos,{x:24,y:0,z:20})<1,'back at the desk');
});

test('the scenario check knows the escort names',()=>{
 assert.deepEqual(scenarioIssues('test-stage',false).filter(i=>i.level==='error'),[]);
});
