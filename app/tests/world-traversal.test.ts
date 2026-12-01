import test from 'node:test';
import assert from 'node:assert/strict';
import layout from '../src/data/test-stage-layout.json' with {type:'json'};
import settings from '../src/data/club-rules.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {CollisionWorld,type Position} from '../src/world.ts';
import {DoorSystem} from '../src/doors.ts';
import {NavGrid} from '../src/nav.ts';
import {segmentClear,sightBoxes} from '../src/sight.ts';
import {PartyTraversal,type Traversal} from '../src/party/traversal.ts';
import {M3System} from '../src/m3.ts';
import {assertMapLayout,buildGameMap} from '../src/map-layout.ts';
import {coverAt,stageHides,traversalAvailable} from '../src/engine/stage-traversal.ts';

function stage(){
 const raw:unknown=layout;assertMapLayout(raw);
 const map={...buildGameMap(raw as typeof raw&Record<string,unknown>),npcs:[]} as unknown as Mission;
 const world=new CollisionWorld(map),nav=new NavGrid(world),boxes=sightBoxes(map);
 const director=new Director(map,world,nav,boxes,settings as Rules);
 const doors=new DoorSystem(world,boxes,layout.doors as ConstructorParameters<typeof DoorSystem>[2]);
 director.doors=doors;
 const links=layout.traversals as Traversal[];
 const traversal=new PartyTraversal(director,links,layout.traversalRules,(link,p)=>traversalAvailable(link,p,doors));
 return {world,nav,boxes,doors,links,traversal,director};
}
const use=new Set(['KeyE']),release=new Set<string>();
const player=(p:Position):PlayerView=>({...p,disguise:'suit',floor:0,speed:0,running:false,crouched:false,tampering:false});

test('02-10: the workshop window shares door state, blocks walking and permits vaulting only while open',()=>{
 const {world,boxes,doors,links,traversal}=stage(),link=links.find(l=>l.door)!;
 const {start,end}=link,at={x:16,z:11,y:0},view=(p:Position)=>({...p,y:1.5});
 const window=doors.near(at)!;
 assert.equal(window.def.id,link.door);
 assert.equal(traversal.step(.02,player(start),use),false);
 assert.equal(segmentClear(boxes,view(start),view(end)),false);
 assert.equal(doors.soundClear(start,end),false);
 assert.equal(doors.openForGuard(window,at),false);
 assert.equal(doors.use(window,'',[],[at]).opened,true);
 assert.equal(segmentClear(boxes,view(start),view(end)),true);
 assert.equal(doors.soundClear(start,end),true);
 assert.ok(world.move(start,0,3.1).z<12,'the sill still blocks ordinary walking');
 assert.equal(traversal.candidate(at),null,'E beside the window operates its sash');
 assert.equal(traversal.step(.02,player(start),use),true);
 assert.equal(traversal.step(2,player(start),use),true);
 assert.deepEqual(traversal.takeTransfer(),end);
 doors.use(window,'',[],[at]);
 assert.equal(traversal.candidate(end),null);
 assert.equal(segmentClear(boxes,view(start),view(end)),false);
});

test('HD25: vault, ledge, cover and hiding require placed points and two occupants fill a hide',()=>{
 const {world,nav,links,traversal,director}=stage();
 for(const kind of ['vault','ledge']){
  const link=links.find(l=>l.kind===kind)!;
  for(const p of [link.start,link.end]){
   assert.equal(world.surface(p.x,p.z,p.y),p.y);
   assert.equal(world.blocked(p.x,p.y,p.z),false);
   assert.equal(traversal.candidate(p)?.link.id,link.id);
   assert.equal(traversal.candidate({...p,x:p.x+3}),null);
  }
  traversal.step(.01,player(link.start),release);
  assert.equal(traversal.step(.01,player(link.start),use),true);
  assert.equal(traversal.step(3,player(link.start),use),true);
  assert.deepEqual(traversal.takeTransfer(),link.end);
 }
 const [cover]=layout.playerCover;
 assert.equal(coverAt(layout.playerCover,nav,cover.at)?.id,cover.id);
 assert.equal(coverAt([],nav,cover.at),undefined);
 assert.equal(coverAt(layout.playerCover,nav,{...cover.at,y:3.5}),undefined);
 const hides=stageHides(layout.hides),[hide]=hides;
 const m=new M3System(director,hides,settings.m3);m.canHide=()=>true;
 const at=player({x:hide.x+hide.approach.x,y:hide.y,z:hide.z+hide.approach.z});
 m.step(.02,player({...at,x:at.x+3}),0,use);
 assert.equal(m.hiddenIn,null);
 m.step(.02,at,0,release);
 m.slots.get(hide.id)!.push('first');
 m.step(.02,at,0,use);
 assert.deepEqual(m.slots.get(hide.id),['first','agent']);
 m.leaveHide();m.step(.02,at,0,release);
 m.slots.get(hide.id)!.push('second');
 m.step(.02,at,0,use);
 assert.equal(m.hiddenIn,null);
 assert.equal(stageHides([{...hide,capacity:3}])[0].capacity,2);
});
