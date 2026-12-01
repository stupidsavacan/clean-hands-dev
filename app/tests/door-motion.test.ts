import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DoorSystem} from '../src/doors.ts';
import {DoorMotion,DOOR_TOUCH} from '../src/engine/door-motion.ts';
import {CollisionWorld} from '../src/world.ts';
import {PLAYER_BASE64} from '../src/player-data.ts';
import {Rig} from '../src/rig.ts';
import {Locomotion} from '../src/locomotion.ts';
import layout from '../src/data/test-stage-layout.json' with {type:'json'};
import {buildGameMap} from '../src/map-layout.ts';

test('12-16: step toward the workshop door, touch it once, then open and close',async()=>{
 const world=new CollisionWorld(buildGameMap(layout)),doors=new DoorSystem(world,[],layout.doors);
 const p={x:11,y:0,z:16},door=doors.near(p)!;
 const actor=new T.Group();
 const loader=new GLTFLoader().register(()=>({name:'pose-only-no-textures',loadTexture:()=>Promise.resolve(null)}));
 const body=(await loader.parseAsync(Uint8Array.from(atob(PLAYER_BASE64),c=>c.charCodeAt(0)).buffer,'')).scene;
 actor.add(body);
 const rig=new Rig(body),pose=new Locomotion().update(0,{speed:0,crouch:0,slope:0,turn:0,distance:0});
 let at=p;
 for(const closed of [true,false]){
  const motion=new DoorMotion(door,at,'r');
  assert.equal(motion.advance(DOOR_TOUCH-.08),false);
  const step=motion.displacement(at);at=world.move(at,step.x,step.z);
  assert.equal(door.closed,closed);
  assert.equal(motion.advance(.08),true);
  assert.ok(motion.canCommit(at));
  actor.position.set(at.x,at.y-.025,at.z);actor.rotation.y=motion.heading;
  rig.apply(pose);motion.pose(rig,actor);
  const hand=rig.joints.get('handr')!.bone.getWorldPosition(new T.Vector3());
  assert.ok(hand.distanceTo(new T.Vector3(motion.contact.x,motion.contact.y,motion.contact.z))<.08);
  assert.equal(doors.use(door,'',['keycard'],[at]).opened,closed);
  assert.equal(motion.canCommit(at),false);
  assert.equal(motion.advance(.4),false);assert.ok(motion.done);
 }
 assert.ok(at.x>p.x+.2);
});
