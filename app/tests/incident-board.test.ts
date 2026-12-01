// 2026-12-01 (ROADMAP2 "事件の担当・引き継ぎ"): one board for every incident — roles, one job at a time across kinds,
// coming back to a job after a short interruption, and requests between NPCs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import hotel from '../src/data/hotel.json' with {type:'json'};
import rules from '../src/data/rules.json' with {type:'json'};
import clubMap from '../src/data/club-map.json' with {type:'json'};
import clubRules from '../src/data/club-rules.json' with {type:'json'};
import clubCombat from '../src/data/club-combat.json' with {type:'json'};
import weaponDefs from '../src/data/weapons.json' with {type:'json'};
import detectionData from '../src/data/detection.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {M3System,HotelAlert} from '../src/m3.ts';
import {DetectionSystem} from '../src/detection.ts';
import {MissionEvents} from '../src/events.ts';
import {CombatSystem,type CombatRules,type WeaponDef} from '../src/combat.ts';
import {ClubWeapons} from '../src/engine/weapons.ts';
import {M4System,type Checkpoint} from '../src/m4.ts';
import {DeviceSystem,type DeviceDef} from '../src/devices.ts';
import {ChoreSystem} from '../src/chores.ts';
import type {IncidentEvent} from '../src/incidents.ts';
import {RESUME_SECONDS} from '../src/incident-board.ts';
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld,plateY} from '../src/world.ts';
import {sightBoxes} from '../src/sight.ts';

function rescueScene(){
 const level={...hotel,npcs:[
  {id:'body',role:'guest',label:'body',floor:0,route:[[-40,-30]]},
  {id:'first',role:'guard',label:'first',floor:0,route:[[-43,-30]],look:[-40,-30]},
  {id:'second',role:'guard',label:'second',floor:0,route:[[-45,-30]],look:[-40,-30]},
  {id:'guest',role:'guest',label:'guest',floor:0,route:[[-40,-34]],look:[-40,-30]},
 ]} as Mission;
 const world=new CollisionWorld(level),director=new Director(level,world,new NavGrid(world),sightBoxes(level),structuredClone(rules) as Rules);
 const m3=new M3System(director,[],rules.m3),[body,first,second,guest]=director.npcs;
 const detection=new DetectionSystem(director,new MissionEvents(),m3.hotel,[],detectionData);
 const player:PlayerView={x:-49,y:0,z:-33,floor:0,hidden:true,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
 const events:IncidentEvent[]=[];director.incidents.listen(e=>events.push(e));
 m3.down(body,'ko');body.fall=1;
 function tick(){m3.step(1/60,player,0,new Set());director.step(1/60,player);detection.step(1/60,player,{illegal:false,carrying:false,trespass:false},m3.elapsed,false,false);}
 function until(done:()=>boolean,limit=1200){for(let i=0;i<limit&&!done();i++)tick();assert.ok(done());}
 return {director,m3,body,first,second,guest,events,tick,until};
}

test('A11/E04/E08: the board keeps who found the person, who asked, who was told and who rescues',()=>{
 const {director,m3,body,first,second,until}=rescueScene();
 until(()=>m3.rescue.playing.length>0);
 const record=director.board.open('body')[0];
 assert.ok(record,'one open body incident');
 assert.equal(record.discoverer,first.id);
 assert.equal(record.assignee,first.id);
 for(const role of ['discoverer','witness','requester','responder'] as const)assert.ok(director.board.roles(record.id,first.id).includes(role),role);
 assert.ok(director.board.roles(record.id,second.id).includes('informed'),'the backup was told by radio');
 assert.ok(!director.board.roles(record.id,second.id).includes('responder'));
 assert.equal(director.board.jobOf(first.id)?.id,record.id);
 until(()=>body.active);
 const done=director.board.get(record.id)!;
 assert.equal(done.status,'closed');assert.equal(done.outcome,'completed');
 assert.equal(director.board.jobOf(first.id),undefined);
 assert.deepEqual(done.history.map(h=>h.phase).filter((p,i,a)=>a.indexOf(p)===i),['noticed','requested','reported','assigned','completed']);
 const assigned=done.history.find(h=>h.phase==='assigned')!;
 assert.equal(assigned.source,first.id,'the job is credited to the one who asked for it');
});

test('E07/06-21: a guard already on another kind of job is not taken for the rescue or the backup',()=>{
 const {director,m3,first,second,until}=rescueScene();
 const gun=director.incidents.identify({},'weapon','pistol');
 director.incidents.write(gun,'assigned',first.pos,first.id);
 assert.equal(director.board.free(first.id),false);
 until(()=>m3.rescue.playing.length>0);
 assert.equal(m3.rescue.playing[0].guard,second);
 assert.equal(director.board.jobOf(first.id)?.id,gun.id,'the gun job is still the first guard’s');
 assert.ok(!m3.backup(second,first.pos,2,undefined).includes(first),'backup calls skip a guard holding a job');
});

test('E10/05-12: a rescuer called away for a moment comes back to the same person; nobody else takes it meanwhile',()=>{
 const {director,m3,body,first,second,until,tick}=rescueScene();
 until(()=>m3.rescue.playing.some(r=>r.guard===first)||director.board.jobOf(first.id)!==undefined);
 const id=director.board.jobOf(first.id)!.id;
 // A coin lands behind the rescuer: they turn and walk to it, letting the rescue go.
 first.state='patrol';first.hear({x:-43,y:0,z:-27},director.rules);
 tick();
 const record=director.board.get(id)!;
 assert.equal(record.assignee,undefined);
 assert.equal(record.paused?.actor,first.id);
 for(let i=0;i<30;i++){tick();assert.notEqual(record.assignee,second.id,'the rescue waits for the first guard');}
 until(()=>record.assignee===first.id,60*RESUME_SECONDS);
 assert.equal(record.handoffs,0);
 until(()=>body.active);
});

test('E09: a rescuer knocked out is replaced; the board counts the handoff and the first one is a former responder',()=>{
 const {director,m3,first,second,until}=rescueScene();
 until(()=>m3.rescue.playing[0]?.guard===first);
 const id=director.board.jobOf(first.id)!.id;
 m3.down(first,'ko');
 until(()=>m3.rescue.playing.some(r=>r.guard===second));
 const record=director.board.get(id)!;
 assert.equal(record.handoffs,1);
 assert.deepEqual(director.board.roles(id,first.id).slice(-1),['former']);
 assert.equal(record.paused,undefined,'a guard put down is not waited for');
});

function clubGate(){
 const mission=clubMap as unknown as Mission,world=new CollisionWorld(mission);
 const director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),structuredClone(clubRules) as Rules);
 const combat=new CombatSystem(director,new MissionEvents(),new HotelAlert(),clubCombat as CombatRules,weaponDefs as Record<string,WeaponDef>,[]);
 const m4=new M4System(director,clubMap.checkpoints as Checkpoint[],clubRules.m4);
 const weapons=new ClubWeapons(combat,m4,clubCombat.weaponRecoveryScanSeconds);
 const frisk=director.npcs.find(n=>n.id==='gate_frisk')!,watch=director.npcs.find(n=>n.id==='gate_watch')!;
 for(const n of director.npcs)if(n!==frisk&&n!==watch)n.busy=true;
 const player:PlayerView={x:22.06,y:0,z:6,floor:0,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
 combat.equip('pistol_silenced');combat.drop(player);
 const events:IncidentEvent[]=[];director.incidents.listen(e=>events.push(e));
 return {director,combat,weapons,frisk,watch,events,scan:clubCombat.weaponRecoveryScanSeconds};
}

test('E13/B05: a guard who cannot reach the gun asks a colleague, who goes without having seen it',()=>{
 const {director,combat,weapons,frisk,watch,events,scan}=clubGate();
 watch.heading=Math.atan2(-(combat.dropped[0].pos.x-watch.pos.x),-(combat.dropped[0].pos.z-watch.pos.z));
 weapons.step(0);
 const taker=director.board.open('weapon')[0]?.assignee;
 assert.equal(taker,frisk.id,'the frisker sees it and goes');
 // The frisker gets there but cannot take it (the B06 case): they ask the partner, who has not seen the gun.
 frisk.arrived=true;
 weapons.step(scan+.01);
 const id=director.board.open('weapon')[0].id;
 const request=events.find(e=>e.phase==='requested')!;
 assert.equal(request.source,frisk.id);assert.equal(request.actor,watch.id);assert.equal(request.sense,'radio');
 assert.equal(director.board.get(id)!.assignee,watch.id);
 assert.deepEqual(director.board.asked(id),[],'the request is taken up');
 assert.equal(watch.state,'distracted');
 assert.ok(!events.some(e=>e.phase==='noticed'&&e.actor===watch.id),'told, not seen');
 assert.equal(events.filter(e=>e.phase==='assigned').at(-1)!.source,frisk.id);
 assert.equal(director.board.get(id)!.handoffs,1);
});

test('E10: a guard sent to a gun and drawn off by a sound comes back to it; the partner does not take it meanwhile',()=>{
 const {director,combat,weapons,frisk,watch,scan}=clubGate();
 weapons.step(0);
 const id=director.board.open('weapon')[0].id;
 assert.equal(director.board.get(id)!.assignee,frisk.id);
 frisk.hear({x:frisk.pos.x+1.5,y:0,z:frisk.pos.z},director.rules,true);
 weapons.step(scan+.01);
 assert.equal(director.board.get(id)!.paused?.actor,frisk.id);
 watch.heading=Math.atan2(combat.dropped[0].pos.x-watch.pos.x,combat.dropped[0].pos.z-watch.pos.z);
 weapons.step(scan*2+.02);
 assert.notEqual(director.board.get(id)!.assignee,watch.id,'the partner leaves it to the one who had it');
 frisk.state='patrol';frisk.goal=null;
 weapons.step(scan*3+.03);
 assert.equal(director.board.get(id)!.assignee,frisk.id);
 assert.equal(director.board.get(id)!.handoffs,0);
});

test('E13/06-23: a bystander who sees blood asks the cleaners; the cleaner’s job is credited to them',()=>{
 const json=(f:string)=>JSON.parse(readFileSync(new URL('../src/data/'+f,import.meta.url),'utf8'));
 const level=structuredClone(json('marina.json')) as Mission;
 level.npcs=[{id:'victim',role:'waiter',label:'給仕',floor:0,route:[[-8,7,600]],look:[-8,6]},
  {id:'w',role:'waiter',label:'給仕2',floor:0,route:[[-4,7,600]],look:[-5,7]},
  {id:'c',role:'waiter',label:'清掃員',floor:0,route:[[0,8,600]],look:[1,8]}];
 const world=new CollisionWorld(level),d=new Director(level,world,new NavGrid(world),sightBoxes(level),structuredClone(rules) as Rules);
 const vacuum:DeviceDef={id:'v',kind:'vacuum',label:'掃除機',x:-2,z:4,y:0,floor:0,heading:0,approach:{x:-2,z:4.7}};
 const dev=new DeviceSystem(d,[vacuum],f=>plateY(level,f)),ch=new ChoreSystem(d,dev,['c']);
 const [victim,w,c]=d.npcs;w.heading=-Math.PI/2;
 const events:IncidentEvent[]=[];d.incidents.listen(e=>events.push(e));
 victim.life='dead';victim.deathMethod='gun';ch.step(.1);
 assert.equal(ch.job?.cleaner,c);
 const id=d.board.jobOf(c.id)!.id;
 assert.deepEqual(d.board.roles(id,w.id),['discoverer','witness','requester']);
 assert.equal(events.find(e=>e.phase==='requested')?.sense,'none','a bystander asks by word');
 assert.equal(events.find(e=>e.phase==='assigned')?.source,w.id);
});

test('E05: a bystander who finds someone a guard is already on does not run to report it again',()=>{
 const {director,guest,until,tick}=rescueScene();
 until(()=>director.board.open('body')[0]?.witnesses.includes(guest.id));
 assert.equal(guest.witness,null,'security already knows');
 assert.equal(director.reports,0);
 for(let i=0;i<120;i++)tick();
 const record=director.board.open('body')[0]??director.board.all().find(r=>r.kind==='body')!;
 assert.ok(!record.reporters.includes(guest.id));
});

test('B13/E05: a guard who has looked at a reported spot ignores a late report of the same incident there',()=>{
 const {director,first}=rescueScene();
 const at={x:-50,y:0,z:-30},ref=director.incidents.identify({},'report','late');
 const report=(t:number)=>({eventType:'report' as const,estimatedOrigin:{...at},confidence:.6,observedAt:t,incidentId:ref.id,sense:'told' as const});
 first.radio(at,director.rules,report(0));
 assert.equal(first.state,'investigate');
 first.arrived=true;first.timer=0;first.now=1;
 first.think(1/60,{x:0,y:0,z:0,floor:0,speed:0,running:false,crouched:false,tampering:false,disguise:'suit',hidden:true},0,0,director.rules,{base:0,trespass:false,hostile:false,crime:false,time:1});
 assert.equal(first.state,'patrol');
 assert.equal(first.knowledge.at(-1)?.checkedAt,1);
 first.radio(at,director.rules,report(5));
 assert.equal(first.state,'patrol','already checked');
 const other=director.incidents.identify({},'report','new');
 first.radio(at,director.rules,{...report(6),incidentId:other.id});
 assert.equal(first.state,'investigate','a new incident at the same spot is looked at');
});

test('15-15: the trace’s NPC decision rows name the incident job and where the newest knowledge came from',async()=>{
 const {ClubTrace}=await import('../src/engine/trace.ts');
 const {director,m3,first,until}=rescueScene();
 const trace=new ClubTrace(director);trace.drain(true);
 director.incidents.onEvent=e=>trace.incident(director.time,e);
 until(()=>m3.rescue.playing.length>0);
 trace.schedule(director.time,new Map());
 const rows=trace.drain() as {kind:string;id?:string;incident?:number;incidentKind?:string;learned?:{incident?:number;sense?:string};phase?:string;incidentId?:number}[];
 const row=rows.find(r=>r.kind==='npc-decision'&&r.id===first.id)!;
 const id=director.board.jobOf(first.id)!.id;
 assert.equal(row.incident,id);assert.equal(row.incidentKind,'body');
 assert.equal(row.learned?.incident,id);
 assert.ok(rows.some(r=>r.kind==='incident'&&r.incidentId===id&&r.phase==='assigned'));
});
