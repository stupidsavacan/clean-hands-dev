// 2026-12-01 (backlog, crowd): the crowd as people (F02 F03 F04 F05 F06 F07 F09, 01-07 05-16 05-17 12-21) and
// bystanders running for the exits (06-18), with the club's crowd and the club's evacuation data.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import data from '../src/data/club-crowd.json' with {type:'json'};
import map from '../src/data/club-map.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};
import stage3 from '../src/data/club-stage3.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {ClubCrowd,type CrowdData} from '../src/engine/crowd.ts';
import {Evacuation,type EvacuationData} from '../src/engine/evacuation.ts';
import {CollisionWorld,type Position} from '../src/world.ts';
import {NavGrid} from '../src/nav.ts';
import {sightBoxes} from '../src/sight.ts';

function fixture(extra:Partial<CrowdData>={},evacuate=true){
 const mission=map as unknown as Mission,world=new CollisionWorld(mission);
 const director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),rules as Rules);
 const crowd=new ClubCrowd(director,{...(data as CrowdData),...extra},1);
 const evacuation=evacuate?new Evacuation(director,stage3.evacuation as EvacuationData):null;
 crowd.evacuation=evacuation;
 const events:{id:string;action:string;reason:string;time:number}[]=[];
 let now=0;
 crowd.reaction=(id,action,reason)=>events.push({id,action,reason,time:now});
 const far:PlayerView={x:0,z:0,y:0,floor:0,disguise:'suit',speed:0,crouched:false,running:false,tampering:false};
 const run=(seconds:number,p=far)=>{const end=now+seconds;for(;now<end;now+=.1)crowd.step(now,p);};
 return {crowd,director,world,evacuation,events,run,time:()=>now,at:(t:number)=>{now=t;}};
}
const player=(x:number,z:number):PlayerView=>({x,z,y:0,floor:0,disguise:'suit',speed:0,crouched:false,running:false,tampering:false});
const gap=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.z-b.z);

test('F02: a scream travels on from cluster to cluster, one hop at a time',()=>{
 const g=fixture({},false);
 // A small shot at the west lounge: only the lounge hears the shot itself.
 g.crowd.gunshot({x:7,y:0,z:24},0,'small');
 const screams=()=>g.events.filter(e=>e.action==='scream');
 assert.deepEqual(screams().map(e=>e.id),['N1','C1'],'the lounge, and the dance floor next to it at once');
 g.run(3);
 const later=screams().filter(e=>e.time>0);
 assert.ok(later.length>=1,'the next clusters scream later: '+JSON.stringify(screams()));
 assert.ok(later.every(e=>e.reason==='crowd_scream'&&e.time>=data.relay-1e-9));
 assert.ok(later.some(e=>e.id==='C3'||e.id==='D1'),'reaches the far side of the room');
 // Without relay (the old data) it stops at the first hop.
 const old=fixture({relay:undefined},false);
 old.crowd.gunshot({x:7,y:0,z:24},0,'small');old.run(3);
 assert.deepEqual(old.events.filter(e=>e.action==='scream').map(e=>e.id),['N1','C1']);
});

test('05-17: people react one after another, some freeze, and they go back one by one (F07)',()=>{
 const g=fixture({relay:undefined},false),c=g.crowd.clusters.find(c=>c.place.id==='C2')!;
 g.crowd.gunshot({x:25,y:0,z:22},0,'loud');
 g.run(.15);
 const moved=c.people.filter(n=>n.crouch).length;
 assert.ok(moved>0&&moved<c.people.length,`not everyone at once (${moved}/${c.people.length})`);
 assert.ok(g.crowd.people.some(n=>n.life.mood.freeze),'someone freezes');
 g.run(c.until-g.time()+.05);
 const homeTimes=new Map<unknown,number>();
 for(let i=0;i<60;i++){g.run(.1);for(const n of c.people)if(n.life.phase==='home'&&!homeTimes.has(n))homeTimes.set(n,g.time());}
 assert.equal(homeTimes.size,c.people.length);
 assert.ok(new Set([...homeTimes.values()].map(t=>t.toFixed(1))).size>3,'back at different moments');
 assert.ok(c.people.every(n=>n.x===n.home.x&&n.z===n.home.z&&!n.crouch&&n.heading===n.home.heading));
});

test('F05: on a shot the crowd runs for the exits, spread over them and away from the shooter, then comes back',()=>{
 const g=fixture({relay:undefined}),e=g.evacuation!;
 const shot={x:25,y:0,z:22};
 e.alarm(shot,0);g.crowd.gunshot(shot,0,'loud');
 const runners=g.crowd.people.filter(n=>n.life.phase==='evac');
 assert.ok(runners.length>20,'most of the room runs: '+runners.length);
 const by=new Map<string,number>();for(const n of runners)by.set(n.life.exit,(by.get(n.life.exit)??0)+1);
 assert.ok(by.size>=2,'more than one way out: '+JSON.stringify([...by]));
 assert.equal([...by.values()].reduce((a,b)=>a+b,0),[...e.load.values()].reduce((a,b)=>a+b,0),'the exits count who is coming');
 g.run(2);
 assert.ok(runners.some(n=>n.run),'drawn running');
 g.run(25);
 const out=runners.filter(n=>n.life.phase==='out');
 assert.ok(out.length>runners.length*.7,`arrived at an exit (${out.length}/${runners.length})`);
 for(const n of out){
  const exit=stage3.evacuation.exits.find(x=>x.id===n.life.exit)!;
  assert.ok(gap(n,exit.at)<3.5,`${n.place.id} stands by ${exit.id}`);
 }
 // Back home after waiting there, and the crowd is calm again.
 for(let i=0;i<180&&g.crowd.clusters.some(c=>c.origin);i++)g.run(1);
 assert.ok(g.crowd.clusters.every(c=>c.origin===null),JSON.stringify(g.crowd.phases()));
 assert.ok(g.crowd.people.every(n=>n.x===n.home.x&&n.z===n.home.z&&!n.run&&!n.crouch));
 assert.ok([...e.load.values()].every(v=>v===0),'nobody counted at an exit any more');
});

test('F05: the exit past the shooter is the last choice',()=>{
 const g=fixture({relay:undefined}),e=g.evacuation!;
 const from={x:25,y:0,z:25};
 const quiet=e.routes(from,false).map(r=>r.exit.id);
 // A shooter standing in the west of the entrance hall.
 e.alarm({x:9,y:0,z:4},0);
 const scared=e.routes(from,false).map(r=>r.exit.id);
 assert.notEqual(scared[0],'hall_west');
 assert.ok(scared.indexOf('hall_west')>=quiet.indexOf('hall_west'),JSON.stringify({quiet,scared}));
});

test('F03/F04: someone who saw a kill walks to a guard, tells them where, and walks back',()=>{
 const g=fixture({relay:undefined}),c=g.crowd.clusters.find(c=>c.place.id==='C2')!;
 const n=c.people[0],p=player(n.x+Math.sin(n.heading)*2,n.z+Math.cos(n.heading)*2);
 g.crowd.violence(p,0,'kill');
 const reporter=g.crowd.people.find(x=>x.life.phase==='report');
 assert.ok(reporter,'one person goes to tell');
 assert.equal(g.crowd.people.filter(x=>x.life.phase==='report').length<=g.crowd.clusters.filter(c=>c.origin).length,true,'one per cluster at most');
 const before=g.director.npcs.filter(x=>x.knowledge.some(k=>k.sourceNpcId?.startsWith('crowd:'))).length;
 for(let i=0;i<60&&!g.events.some(e=>e.action==='report');i++)g.run(1);
 const told=g.events.find(e=>e.action==='report');
 assert.ok(told,'reached a guard');
 const guard=g.director.npcs.find(x=>x.knowledge.some(k=>k.sourceNpcId?.startsWith('crowd:')&&k.estimatedOrigin&&gap(k.estimatedOrigin,p)<.01));
 assert.ok(guard&&guard.guard,'a guard knows where it happened');
 assert.ok(g.director.npcs.filter(x=>x.knowledge.some(k=>k.sourceNpcId?.startsWith('crowd:'))).length>before);
 assert.equal(guard!.knownDisguises.size,0,'not who: the outfit is not passed on');
 for(let i=0;i<200&&reporter!.life.phase!=='home';i++)g.run(1);
 assert.equal(reporter!.life.phase,'home');
});

test('F06: people who hear a noise and can see the spot turn to it one after another, then back',()=>{
 const g=fixture();
 const at={x:22,y:0,z:21};
 const turned=g.crowd.glance(at,0);
 assert.ok(turned>3,'heard by some: '+turned);
 const lookers=g.crowd.people.filter(n=>n.life.gaze);
 const facing=(n:typeof lookers[number])=>Math.abs(Math.atan2(Math.sin(n.heading-Math.atan2(at.x-n.x,at.z-n.z)),Math.cos(n.heading-Math.atan2(at.x-n.x,at.z-n.z))))<.05;
 g.run(.15);
 const early=lookers.filter(facing).length;
 g.run(1.2);
 const later=lookers.filter(facing).length;
 assert.ok(early<later&&later===lookers.length,`not all at once: ${early} then ${later} of ${lookers.length}`);
 assert.ok(g.crowd.people.filter(n=>!n.life.gaze).every(n=>n.heading===n.home.heading),'the others go on');
 g.run(8);
 assert.ok(lookers.every(n=>n.heading===n.home.heading&&!n.life.gaze),'and look back');
 // A wall between: the bar does not turn to a noise in the office.
 assert.equal(g.crowd.glance({x:16.4,y:0,z:32.6},20),0);
});

test('F09: two people of a group talk in turns, and stop to look at a noise',()=>{
 const g=fixture();
 assert.ok(g.crowd.talks.length>=4,'conversations: '+g.crowd.talks.length);
 const t=g.crowd.talks[0],a=g.crowd.people[t.a],b=g.crowd.people[t.b];
 assert.equal(a.group,b.group);
 const seen=new Set<string>();
 for(let i=0;i<400;i++){g.run(.1);seen.add(`${a.energy.toFixed(2)}/${b.energy.toFixed(2)}`);}
 assert.ok(seen.has('1.80/0.55')&&seen.has('0.55/1.80'),'each speaks while the other listens: '+[...seen]);
 assert.ok(seen.has('2.20/2.20'),'they laugh together');
 g.crowd.glance({x:a.x+1,y:0,z:a.z+1},g.time(),3,3);
 g.run(1.5);
 assert.equal(a.energy,1,'a noise interrupts the conversation');
 g.run(6);
 assert.notEqual(a.energy===1&&b.energy===1&&t.state!=='pause',true,'and they go on');
});

test('01-07: now and then someone walks over to another group and comes back, never many at once',()=>{
 const g=fixture();
 const away=new Set<unknown>();let most=0;
 for(let i=0;i<4000;i++){
  g.run(.1);
  const now=g.crowd.people.filter(n=>n.life.phase==='wander'||n.life.phase==='visit'||n.life.phase==='back');
  for(const n of now)away.add(n);
  most=Math.max(most,now.length);
 }
 assert.ok(away.size>=4,'some walked: '+away.size);
 assert.ok(most<=g.crowd.clusters.length*Math.max(1,Math.round(14*data.wander.share)),'not many at once: '+most);
 g.run(60);
 const visited=[...away] as typeof g.crowd.people;
 assert.ok(visited.filter(n=>n.life.phase==='home').every(n=>n.x===n.home.x&&n.z===n.home.z));
});

test('06-18: a bystander who flees a shot runs to the best exit, and the exits count them',()=>{
 const g=fixture(),e=g.evacuation!;
 const guest=g.director.npcs.find(n=>n.id==='guest_01')!;
 guest.pos={x:24,y:0,z:20};
 e.alarm({x:9,y:0,z:4},0);
 guest.state='flee';guest.goal={x:30,y:0,z:20};guest.timer=25;guest.arrived=false;
 e.step(0);
 const best=e.routes(guest.pos,false)[0].exit;
 assert.ok(gap(guest.goal!,best.at)<3,'heading for '+best.id);
 assert.notEqual(best.id,'hall_west','not past the shooter');
 assert.equal(e.load.get(best.id),1);
 // The VIP's own flight (a safe room) is not touched.
 const vip=g.director.npcs.find(n=>n.id==='investor')!;
 vip.state='flee';vip.goal={x:16.4,y:0,z:32.6};vip.timer=1e9;
 e.step(0);
 assert.deepEqual(vip.goal,{x:16.4,y:0,z:32.6});
 guest.state='patrol';e.step(1);
 assert.equal(e.load.get(best.id),0,'calm again: no longer counted');
});

test('crowd load: 120 people with every behaviour on stay within a small budget per step',()=>{
 const mission=map as unknown as Mission,world=new CollisionWorld(mission);
 const director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),rules as Rules);
 const crowd=new ClubCrowd(director,data as CrowdData,2);
 crowd.evacuation=new Evacuation(director,stage3.evacuation as EvacuationData);
 assert.equal(crowd.people.length,120);
 const p=player(0,0),measure=(from:number,to:number)=>{const t=performance.now();for(let s=from;s<to;s+=.1)crowd.step(s,p);return (performance.now()-t)/((to-from)/.1);};
 const calm=measure(0,60);
 crowd.evacuation.alarm({x:25,y:0,z:22},60);
 const t=performance.now();crowd.gunshot({x:25,y:0,z:22},60,'loud');const shot=performance.now()-t;
 const panic=measure(60,120);
 console.log(`crowd step: calm ${calm.toFixed(3)} ms, panic ${panic.toFixed(3)} ms, the shot itself ${shot.toFixed(1)} ms (120 people)`);
 // Guards against a gross regression only: the whole suite runs in parallel, so timings vary (alone: calm ~0.02 ms,
 // panic ~0.15 ms, the shot ~1 ms; the frame budget is 16 ms).
 assert.ok(calm<5,'calm '+calm);assert.ok(panic<10,'panic '+panic);assert.ok(shot<100,'shot '+shot);
});
