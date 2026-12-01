import test from 'node:test';
import assert from 'node:assert/strict';
import {Director,type PlayerView,type Rules} from '../src/ai.ts';
import {MissionClock,ScheduleSystem} from '../src/schedule.ts';
import {MissionEvents} from '../src/events.ts';
import {CollisionWorld,inside,bounds} from '../src/world.ts';
import {NavGrid} from '../src/nav.ts';
import map from '../src/data/club-map.json' with {type:'json'};
import data from '../src/data/club-schedule.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};

test('05-09 / 12-15 / G08: club guests can reach their sofa, sit, hold, and rise before leaving',()=>{
 const world=new CollisionWorld(map),nav=new NavGrid(world),director=new Director(map,world,nav,[],rules as Rules);
 const events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const schedule=new ScheduleSystem(data,map.schedulePlaces,director,clock,events);
 const seats=Object.entries(map.schedulePlaces).flatMap(([id,place])=>'seat' in place?[{id,...place}]:[]);
 assert.equal(seats.length,7);
 for(const place of seats){
  const id=place.id.replace('_seat',''),plan=schedule.data.actors[id].plan;
  assert.ok(plan.some(e=>e.do==='sit'&&e.place===place.id),id);
  const furniture=map.blockers.find(b=>b.id===place.seat.furniture)!;
  assert.ok(nav.clear(place,place),place.id+' approach blocked');
  assert.ok(inside(bounds(furniture),place.x-Math.sin(place.heading)*place.seat.back,place.z-Math.cos(place.heading)*place.seat.back),place.id+' hips miss cushion');
 }
 const n=director.npcs.find(n=>n.id==='guest_01')!,plan=schedule.data.actors[n.id].plan;
 const entry=plan.find(e=>e.do==='sit')!;
 const place=map.schedulePlaces.guest_01_seat;
 n.pos={x:place.x+1,y:place.y,z:place.z};n.heading=place.heading;
 clock.jump(entry.from);
 const player={x:22,y:0,z:2,floor:0,hidden:true} as PlayerView;
 for(let i=0;i<240;i++){
  schedule.sync(1/60);n.move(1/60,world,nav,rules as Rules,player);schedule.sync(0);
 }
 assert.equal(schedule.seats.get(n.id)?.seconds,1.8);
 assert.ok(Math.hypot(n.pos.x-place.x,n.pos.z-place.z)<.11);
 clock.jump(entry.to);
 schedule.sync(1/60);
 assert.ok(schedule.seats.get(n.id)!.seconds>1.8);
 assert.equal(n.scheduleTarget,null);
 for(let i=0;i<60;i++)schedule.sync(1/60);
 assert.equal(schedule.seats.get(n.id),undefined);
 assert.ok(n.scheduleTarget);
});
