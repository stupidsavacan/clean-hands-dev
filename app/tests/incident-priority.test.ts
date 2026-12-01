// 2026-12-01 round 2 (HD22, HD29, HD30): which incident a guard takes, how what is told travels and fades, where a
// guard walks for a noise heard through a wall, and one report per incident however many saw it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import hotel from '../src/data/hotel.json' with {type:'json'};
import rules from '../src/data/rules.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {M3System} from '../src/m3.ts';
import {INCIDENT_WEIGHT,incidentWeight,mayTake} from '../src/incident-priority.ts';
import clubRules from '../src/data/club-rules.json' with {type:'json'};
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld} from '../src/world.ts';
import {sightBoxes} from '../src/sight.ts';

const hidden:PlayerView={x:-49,y:0,z:-33,floor:0,hidden:true,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
function scene(npcs:Mission['npcs'],r:Rules=structuredClone(rules) as Rules){
 const level={...hotel,npcs} as Mission,world=new CollisionWorld(level);
 return new Director(level,world,new NavGrid(world),sightBoxes(level),r);
}

test('HD29: a guard walks to the true place of a noise heard through a wall; only the memory holds the estimate',()=>{
 const director=scene([{id:'guard',role:'guard',label:'guard',floor:0,route:[[-43,-30]],look:[-43,-20]}]),[guard]=director.npcs;
 // A thin wall between the guard and the coin (sight and hearing only; the floor stays walkable).
 director.boxes.push({minX:-40.1,maxX:-39.9,minY:0,maxY:3,minZ:-34,maxZ:-26});
 const coin={x:-36,y:0,z:-30};
 assert.equal(director.noise(coin,hidden),guard);
 const k=guard.knowledge.at(-1)!;
 assert.equal(k.sense,'sound');assert.ok(k.error!>0,'heard through the wall');
 assert.notDeepEqual(k.estimatedOrigin,coin,'the remembered place is off');
 assert.deepEqual(guard.goal,coin,'but the guard heads for where it really fell');
 const estimate=k.estimatedOrigin!;assert.ok(Math.hypot(estimate.x-coin.x,estimate.z-coin.z)>1,'more than a metre off');
 for(let i=0;i<60*12&&!guard.arrived;i++){director.step(1/60,hidden);assert.deepEqual(guard.goal,coin);}
 assert.ok(guard.arrived&&Math.hypot(guard.pos.x-coin.x,guard.pos.z-coin.z)<1,'and gets there (not to the estimate)');
});

test('HD22: incidents carry a weight — a dead body over a weapon or a gunshot, over a device or a noise',()=>{
 assert.ok(incidentWeight('body','x:dead')>incidentWeight('weapon'));
 assert.equal(incidentWeight('weapon'),incidentWeight('gunshot'));
 assert.ok(incidentWeight('gunshot')>incidentWeight('equipment'));
 assert.equal(incidentWeight('equipment'),incidentWeight('noise'));
 assert.equal(incidentWeight('body','x:unconscious'),INCIDENT_WEIGHT.weapon,'a person out cold sits with the weapon');
 assert.equal(clubRules.incidents.toldDelaySeconds,1);assert.equal(clubRules.incidents.toldForgetSeconds,120);
});

test('HD22: a guard fetching a gun is not drawn off by a coin; a free guard answers it',()=>{
 const director=scene([
  {id:'busy',role:'guard',label:'busy',floor:0,route:[[-43,-30]],look:[-43,-20]},
  {id:'free',role:'guard',label:'free',floor:0,route:[[-46,-30]],look:[-46,-20]}]),[busy,free]=director.npcs;
 const gun=director.incidents.identify({},'weapon','pistol');director.incidents.write(gun,'assigned',busy.pos,busy.id);
 assert.equal(director.noise({x:-42,y:0,z:-30},hidden),free);
 assert.equal(busy.state,'patrol');assert.equal(director.board.jobOf(busy.id)?.id,gun.id);
});

test('HD22: the backup for a dead body may come off a lighter job (a gun); for a person out cold it does not',()=>{
 const director=scene([
  {id:'caller',role:'guard',label:'caller',floor:0,route:[[-40,-34]]},
  {id:'busy',role:'guard',label:'busy',floor:0,route:[[-43,-30]]},
  {id:'far',role:'guard',label:'far',floor:0,route:[[-20,-30]]}]),[caller,busy,far]=director.npcs;
 const m3=new M3System(director,[],rules.m3),board=director.board;
 const gun=director.incidents.identify({},'weapon','pistol');director.incidents.write(gun,'assigned',busy.pos,busy.id);
 const dead=director.incidents.identify({},'body','v:dead'),out=director.incidents.identify({},'body','w:unconscious');
 director.incidents.write(dead,'noticed',caller.pos,caller.id,'sight');director.incidents.write(out,'noticed',caller.pos,caller.id,'sight');
 assert.ok(mayTake(board,busy.id,dead.id));assert.ok(!mayTake(board,busy.id,out.id));
 assert.deepEqual(m3.backup(caller,{x:-41,y:0,z:-30},1,dead.id),[busy],'the nearest, off the gun');
 assert.deepEqual(m3.backup(caller,{x:-41,y:0,z:-30},1,out.id),[far],'equal weight: the gun job is kept');
});

test('HD22: what is told by radio arrives late and is forgotten; what is seen stays; a call naming the intruder is at once',()=>{
 const r={...structuredClone(rules),incidents:{toldDelaySeconds:2,toldForgetSeconds:120}} as Rules;
 const director=scene([{id:'guard',role:'guard',label:'guard',floor:0,route:[[-43,-30]],look:[-43,-20]}],r),[guard]=director.npcs;
 const at={x:-38,y:0,z:-30};
 guard.learn({eventType:'body',estimatedOrigin:{x:-50,y:0,z:-30},confidence:1,observedAt:0,incidentId:1,sense:'sight'});
 guard.radio(at,r,{eventType:'report',estimatedOrigin:at,confidence:.8,observedAt:0,incidentId:2,sense:'radio',sourceNpcId:'x'});
 assert.equal(guard.state,'patrol','not yet');assert.ok(!guard.knowledge.some(k=>k.incidentId===2));
 const run=(seconds:number)=>{for(let i=0;i<seconds*10;i++)director.step(.1,hidden);};
 run(1.5);assert.equal(guard.state,'patrol','still on its way');
 run(1);assert.equal(guard.state,'investigate','arrived: the guard goes');assert.deepEqual(guard.goal,at);
 const told=guard.knowledge.find(k=>k.incidentId===2)!;assert.equal(told.sense,'radio');
 run(125);
 assert.ok(!guard.knowledge.some(k=>k.incidentId===2),'the told memory is forgotten');
 assert.ok(guard.knowledge.some(k=>k.incidentId===1),'the seen one stays');
 // An arrest call names the intruder (HD06): no delay.
 guard.state='patrol';guard.radio(at,r,{eventType:'report',estimatedOrigin:at,confidence:.8,observedAt:director.time,incidentId:3,sense:'radio',confirmedActor:true,identifiedDisguise:'suit'});
 assert.equal(guard.state,'investigate');
});

test('HD30: two bystanders see one take-down: one runs to report it, the other only stares; the alert rises once',()=>{
 const director=scene([
  {id:'a',role:'guest',label:'a',floor:0,route:[[-40,-34]],look:[-40,-30]},
  {id:'b',role:'guest',label:'b',floor:0,route:[[-38.5,-34]],look:[-40,-30]}]),[a,b]=director.npcs;
 const m3=new M3System(director,[],rules.m3);
 const seen:PlayerView={...hidden,hidden:false,x:-40,z:-30.5};
 m3.witness(seen,'action-1',false);
 assert.equal(a.state,'report');assert.equal(b.state,'report');
 const runners=[a,b].filter(n=>n.witness);
 assert.equal(runners.length,1,'one report');assert.equal(director.reports,1);
 const record=director.board.get(runners[0].witness!.incident!.id)!;
 assert.deepEqual([...record.witnesses].sort(),['a','b'],'both are witnesses of the one incident');
});

test('HD30: two bystanders find one body: one runs to a guard; nobody else does until security knows',()=>{
 const director=scene([
  {id:'body',role:'guest',label:'body',floor:0,route:[[-40,-30]]},
  {id:'a',role:'guest',label:'a',floor:0,route:[[-40,-34]],look:[-40,-30]},
  {id:'b',role:'guest',label:'b',floor:0,route:[[-38.5,-34]],look:[-40,-30]}]),[body,a,b]=director.npcs;
 const m3=new M3System(director,[],rules.m3);
 m3.down(body,'kill');body.fall=1;m3.discover();
 assert.equal([a,b].filter(n=>n.witness?.what==='body').length,1);
 assert.equal(director.reports,1);
});
