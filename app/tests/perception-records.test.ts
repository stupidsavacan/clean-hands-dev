// 2026-12-01 (ROADMAP2 "視認・聴覚・通報": D08 D13 D14 E02, 06-08 06-11 06-13): every way of learning something is
// recorded the same way — sense, source, incident, confidence, time — and one incident is one memory.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import clubMap from '../src/data/club-map.json' with {type:'json'};
import clubRules from '../src/data/club-rules.json' with {type:'json'};
import clubCombat from '../src/data/club-combat.json' with {type:'json'};
import weaponDefs from '../src/data/weapons.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {HotelAlert} from '../src/m3.ts';
import {MissionEvents} from '../src/events.ts';
import {CombatSystem,type CombatRules,type WeaponDef} from '../src/combat.ts';
import {hearSound,MAX_ERROR} from '../src/hearing.ts';
import {freshness,HALF_LIFE,recall} from '../src/testimony.ts';
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld} from '../src/world.ts';
import {sightBoxes,type Aabb} from '../src/sight.ts';

function club(){
 const mission=clubMap as unknown as Mission,world=new CollisionWorld(mission);
 const director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),structuredClone(clubRules) as Rules);
 const combat=new CombatSystem(director,new MissionEvents(),new HotelAlert(),clubCombat as CombatRules,weaponDefs as Record<string,WeaponDef>,[]);
 const player:PlayerView={x:28,y:0,z:26,floor:0,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
 return {director,combat,player};
}

test('06-13: a sound in the open is placed where it was; through a wall the direction holds and the distance is off',()=>{
 const wall:Aabb={minX:4.9,maxX:5.1,minY:0,maxY:3,minZ:-10,maxZ:10};
 const origin={x:10,y:0,z:0},listener={x:0,y:0,z:0};
 const open=hearSound([],origin,listener,'coin',.5,'a');
 assert.deepEqual(open.estimatedOrigin,origin);assert.equal(open.error,0);assert.equal(open.confidence,.5);assert.equal(open.occluded,false);
 const walled=hearSound([wall],origin,listener,'coin',.5,'a');
 assert.equal(walled.occluded,true);
 assert.ok(walled.error>0&&walled.error<=MAX_ERROR);
 assert.equal(walled.estimatedOrigin.z,0,'on the line from the listener');
 assert.ok(Math.abs(walled.estimatedOrigin.x-origin.x)>0);
 assert.ok(walled.estimatedOrigin.x>0,'never behind the listener');
 assert.ok(walled.confidence<.5);
 assert.deepEqual(hearSound([wall],origin,listener,'coin',.5,'a'),walled,'the same every time');
 const upstairs=hearSound([],{...origin,y:4.2},listener,'gunshot_loud',.6,'b');
 assert.equal(upstairs.floors,1);assert.ok(upstairs.error>0);
});

test('06-13/E02: a gunshot is remembered as heard, with its kind; guards near and in the open place it exactly',()=>{
 const {director,combat,player}=club();
 const heard=combat.noise({...player,y:1.4},'loud',player,0);
 assert.ok(heard.length>0);
 for(const n of heard){
  const k=n.knowledge.find(k=>k.eventType==='gunshot')!;
  assert.equal(k.sense,'sound');assert.equal(k.soundKind,'gunshot_loud');assert.equal(typeof k.incidentId,'number');
  assert.equal(k.lastSeenPosition,undefined,'hearing never gives where the shooter stood');
  if(k.error===0)assert.deepEqual(k.estimatedOrigin,{x:player.x,y:player.y,z:player.z});
 }
 assert.equal(new Set(heard.map(n=>n.knowledge.find(k=>k.eventType==='gunshot')!.incidentId)).size,1,'one shot, one incident');
 void director;
});

test('06-08/D14: two things learned about one incident are one memory; seeing beats being told',()=>{
 const {director}=club();
 const g=director.npcs.find(n=>n.guard)!;
 const at={x:1,y:0,z:2};
 g.learn({eventType:'body',estimatedOrigin:at,confidence:.6,observedAt:1,incidentId:9,sense:'radio',sourceNpcId:'someone'});
 g.learn({eventType:'body',estimatedOrigin:at,confidence:1,observedAt:4,incidentId:9,sense:'sight'});
 const mine=g.knowledge.filter(k=>k.incidentId===9);
 assert.equal(mine.length,1);
 assert.equal(mine[0].sense,'sight');assert.equal(mine[0].confidence,1);assert.equal(mine[0].observedAt,4);
 g.learn({eventType:'body',estimatedOrigin:at,confidence:.5,observedAt:6,incidentId:9,sense:'told',sourceNpcId:'guest'});
 assert.equal(g.knowledge.filter(k=>k.incidentId===9)[0].sense,'sight','being told later does not turn it into hearsay');
 assert.equal(freshness(g.knowledge.at(-1)!,6+HALF_LIFE),.5);
 const row=recall(g,6).find(r=>r.incidentId===9)!;
 assert.equal(row.sense,'sight');assert.equal(row.freshness,1);
 assert.ok(director.debug().find(r=>r.npcId===g.id)!.memory.some(r=>r.incidentId===9));
});

test('D13/06-11/D08: a guard’s call is an incident with the outfit; colleagues in range know where, those out of range only the outfit (HD06)',()=>{
 const {director,player}=club();
 const caller=director.npcs.find(n=>n.id==='patrol')!;
 const events:{phase:string;actor?:string;source?:string;incidentId:number}[]=[];director.incidents.listen(e=>events.push(e));
 director.accuse(caller,{...player,disguise:'bartender'});
 const reported=events.filter(e=>e.phase==='reported');
 assert.ok(reported.length>0);
 const id=reported[0].incidentId;
 assert.ok(reported.every(e=>e.source===caller.id&&e.incidentId===id));
 const near=director.npcs.find(n=>n.id===reported[0].actor)!;
 const k=near.knowledge.find(k=>k.incidentId===id)!;
 assert.equal(k.sense,'radio');assert.equal(k.identifiedDisguise,'bartender');assert.equal(k.sourceNpcId,caller.id);
 assert.ok(near.hasConfirmedIdentity({disguise:'bartender'}),'D08: told who it is, they keep recognising them');
 assert.equal(director.board.get(id)!.discoverer,caller.id);
 const far=director.npcs.find(n=>n.guard&&n!==caller&&!reported.some(e=>e.actor===n.id))!;
 assert.ok(far,'someone out of radio range');
 assert.ok(!far.knowledge.some(k=>k.incidentId===id),'where it happened stays local');
 assert.ok(far.hasConfirmedIdentity({disguise:'bartender'}),'a blown outfit is known to all (HD06)');
});

test('D13: the camera monitor’s call is one incident per camera, with the outfit, told to guards by radio',async()=>{
 const hotel=(await import('../src/data/hotel.json',{with:{type:'json'}})).default;
 const rules=(await import('../src/data/rules.json',{with:{type:'json'}})).default;
 const data=(await import('../src/data/detection.json',{with:{type:'json'}})).default;
 const {DetectionSystem}=await import('../src/detection.ts');
 const level={...hotel,npcs:[
  {id:'monitor_watcher',role:'waiter',label:'monitor',floor:0,route:[[-40,-30]]},
  {id:'g',role:'guard',label:'g',floor:0,route:[[-43,-30]]}]} as unknown as Mission;
 const world=new CollisionWorld(level),director=new Director(level,world,new NavGrid(world),sightBoxes(level),structuredClone(rules) as Rules);
 const camera={id:'cam1',label:'cam',x:-45,y:3,z:-30,floor:0,heading:0,fov:60,range:10};
 const detection=new DetectionSystem(director,new MissionEvents(),new HotelAlert(),[camera],data as never,level);
 const p:PlayerView={x:-44,y:0,z:-29,floor:0,speed:0,running:false,crouched:false,tampering:false,disguise:'waiter'};
 detection.record(camera,'違法行為',p,0);
 const g=director.npcs[1],k=g.knowledge.find(k=>k.eventType==='report')!;
 assert.equal(k.sense,'radio');assert.equal(k.sourceNpcId,'monitor_watcher');assert.equal(k.identifiedDisguise,'waiter');
 detection.record(camera,'違法行為',p,20);
 assert.equal(g.knowledge.filter(k=>k.eventType==='report').length,1,'the same camera is the same incident');
 const record=director.board.get(k.incidentId!)!;
 assert.equal(record.discoverer,'monitor_watcher');assert.deepEqual(record.informed,['g']);
});
