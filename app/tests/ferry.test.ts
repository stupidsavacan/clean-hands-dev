import test from 'node:test';
import assert from 'node:assert/strict';
import {ferry} from './ferry-harness.ts';
import {measureTopology,navigation,readLayout} from '../scripts/map-topology.ts';
import {EngineTraversal} from '../src/engine/traversal.ts';
import {TraversalSchedule} from '../src/engine/schedule.ts';
import layout from '../src/data/ferry-layout.json' with {type:'json'};
import mission from '../src/data/ferry-mission.json' with {type:'json'};
import plans from '../src/data/ferry-schedule.json' with {type:'json'};

test('ferry: collision grid verifies deck links, circulation, access alternatives, room breaks and hiding',()=>{
 const result=measureTopology(readLayout('ferry'));
 assert.deepEqual(result.errors,[]);
 assert.equal(result.areas.length,new Set(layout.rooms.map(r=>r.id)).size);
});

test('ferry: all target stops, scripted interaction points, exits and shortcut endpoints are reachable',()=>{
 const {reachable}=navigation(readLayout('ferry'));
 const places=layout.schedulePlaces;
 const stops=[...plans.actors.chair.plan,...plans.actors.broker.plan].map(e=>[e.place,places[e.place as keyof typeof places]] as const);
 const points=[...stops,...mission.acts.map(a=>[a.id,a.at] as const),
  ...layout.exits.map(e=>[e.id,{...e,y:e.floor*3.5}] as const),
  ...layout.traversals.flatMap(t=>[ [t.id+' start',t.start] as const,[t.id+' end',t.end] as const])];
 assert.deepEqual(points.filter(([,p])=>!reachable(layout.spawn,p)).map(([id])=>id),[]);
});

test('ferry C1: hear the waiters, unlock poison, prepare the tray and wait for the toast',()=>{
 const sim=ferry();
 sim.walkPlayer(layout.schedulePlaces.toast_talk);
 sim.run(12);
 assert.equal(sim.script.chances.states.get('C1')?.status,'active');
 sim.disguise('ferry_waiter');
 sim.action('prepare_toast');
 assert.ok(!sim.script.flags.has('prepare_toast'));
 sim.setHeld('keycard');
 sim.action('medical_shelf');
 assert.equal(sim.script.poison,1);
 sim.action('prepare_toast');
 assert.equal(sim.script.poison,0);
 assert.equal(sim.script.chances.states.get('C1')?.stage,1);
 sim.skip(285);sim.run(81);
 assert.equal(sim.npc('chair').deathMethod,'poison_toast');
 assert.equal(sim.script.chances.states.get('C1')?.status,'complete');
 assert.ok(sim.npc('broker').active);
});

test('ferry C3: abandon C1, then use the schedule clue and wrench and let the inspection complete',()=>{
 const sim=ferry();
 sim.walkPlayer(layout.schedulePlaces.toast_talk);sim.run(12);
 assert.equal(sim.script.chances.states.get('C1')?.status,'active');
 sim.action('read_inspection');
 assert.equal(sim.script.chances.states.get('C3')?.status,'active');
 sim.disguise('engineer');sim.action('arm_valve');
 assert.ok(!sim.script.flags.has('arm_valve'));
 sim.setHeld('wrench');sim.action('arm_valve');
 sim.skip(568);sim.run(115);
 assert.equal(sim.npc('chair').deathMethod,'steam_accident');
 assert.equal(sim.npc('chair').deathKind,'accident');
 assert.equal(sim.script.chances.states.get('C3')?.status,'complete');
 assert.equal(sim.script.chances.states.get('C1')?.status,'lost');
});

test('ferry C6: hear the drivers, darken the deck, wait for the broker and use the water push',()=>{
 const sim=ferry();
 sim.walkPlayer(layout.schedulePlaces.night_talk);sim.run(12);
 assert.equal(sim.script.chances.states.get('C6')?.status,'active');
 sim.action('aft_dark');
 assert.equal(sim.script.darkZones().aft,.35);
 sim.skip(1370);sim.run(106);
 const broker=sim.npc('broker');
 assert.ok(sim.script.flags.has('smoke_ready'));
 sim.walkPlayer({x:broker.pos.x+1,y:broker.pos.y,z:broker.pos.z});
 sim.player.hidden=false;
 assert.ok(sim.push(-Math.PI/2));
 const witness=sim.npc('navigator1');witness.pos={x:3,y:broker.pos.y,z:broker.pos.z};witness.heading=-Math.PI/2;
 sim.run(2);
 assert.ok(!sim.m3.deadFound.has(broker.id));
 assert.equal(broker.deathKind,'accident');
 assert.equal(broker.bodyMode,'hidden');
 assert.equal(sim.script.chances.states.get('C6')?.status,'complete');
 assert.ok(!sim.events.recent.some(e=>e.type==='body.found'));
});

test('ferry duct: witnessed at the opening, hidden halfway, player can finish and NPC cannot enter',()=>{
 const sim=ferry(),link=layout.traversals.find(t=>t.id==='galley_duct')!;
 const move=new EngineTraversal(sim.director,[link],layout.traversalRules),witness=sim.npc('cook1');
 const at=link.start;
 witness.pos={...at,z:at.z+2};witness.heading=Math.PI;
 sim.walkPlayer(at);sim.player.hidden=false;
 const held=new Set(['KeyE']);
 assert.ok(move.step(.01,sim.player,held));
 move.step(.3,sim.player,held);
 assert.ok(witness.suspicion>0);
 const seen=witness.suspicion;
 move.step(2,sim.player,held);
 assert.ok(move.hidden);
 assert.ok(move.frame()?.duct);
 assert.equal(witness.suspicion,seen);
 move.step(3,sim.player,held);
 assert.deepEqual(move.takeTransfer(),link.end);
 const data={actors:{cook1:plans.actors.cook1}};
 const schedule=new TraversalSchedule(data,layout.schedulePlaces,sim.director,sim.clock,sim.events,[{...link,users:['cook1']}]);
 witness.pos=link.start;witness.scheduleTarget=link.end;
 schedule.step(.1);
 assert.equal(schedule.climbing(witness.id),undefined);
});
