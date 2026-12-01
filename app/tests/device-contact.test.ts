import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {PLAYER_BASE64} from '../src/player-data.ts';
import {NPC_MODELS} from '../src/npc-data.ts';
import {PROP_MODELS} from '../src/prop-data.ts';
import {Rig} from '../src/rig.ts';
import {Locomotion} from '../src/locomotion.ts';
import {DEVICE_KINDS,type DeviceDef} from '../src/devices.ts';
import {deviceContactSpot} from '../src/device-contact.ts';
import {deviceControl,poseDeviceContact} from '../src/device-contact-pose.ts';
import {poseSeat} from '../src/seat-pose.ts';
import mission from '../src/data/club-mission.json' with {type:'json'};
import map from '../src/data/club-map.json' with {type:'json'};
import {CollisionWorld} from '../src/world.ts';
import {NavGrid} from '../src/nav.ts';

const loader=new GLTFLoader().register(()=>({name:'motion-test-material',loadMaterial:()=>Promise.resolve(new T.MeshBasicMaterial())}));
const load=async(data:string)=>(await loader.parseAsync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer,'')).scene;
const makePose=()=>new Locomotion().update(1/60,{speed:0,crouch:0,turn:0,slope:0,distance:0});
const floor=()=>0;
const joint=(rig:Rig,name:string)=>rig.joints.get(name)!.bone.getWorldPosition(new T.Vector3());

test('G02/G03/G07/G10: club responders can stand and touch all four device controls',async()=>{
 const world=new CollisionWorld(map),nav=new NavGrid(world),props=PROP_MODELS as Record<string,string>;
 for(const device of mission.devices as DeviceDef[]){
  const {x,z}=deviceContactSpot(device,0)!;
  assert.ok(nav.clear({...device.approach,y:0},{x,y:0,z}),device.id+' approach');
  const object=await load(props[DEVICE_KINDS[device.kind].model]);
  object.position.set(device.x,device.y,device.z);
  object.rotation.y=device.heading;
  for(const data of [PLAYER_BASE64,NPC_MODELS.guard]){
   const actor=new T.Group(),body=await load(data),rig=new Rig(body),base=makePose();
   actor.position.set(x,-.025,z);
   actor.rotation.y=Math.atan2(device.x-x,device.z-z);
   actor.add(body);
   const contact=deviceControl(object,device.kind,0,floor)!;
   poseDeviceContact(rig,actor,base,contact);
   const wristGap=joint(rig,'handr').distanceTo(contact.target);
   assert.ok(wristGap<.11,device.id+' wrist gap '+wristGap);
   for(const side of ['l','r']){
    const ankle=joint(rig,'foot'+side);
    assert.ok(ankle.y>.035&&ankle.y<.13,device.id+' altitude '+ankle.y);
   }
  }
 }
});

test('G08/12-15: sit and rise with planted ankles and an unchanged standing endpoint',async()=>{
 const actor=new T.Group(),body=await load(PLAYER_BASE64),rig=new Rig(body),base=makePose();
 actor.add(body);
 poseSeat(rig,actor,body,base,0,.45,.29);
 const standing=joint(rig,'pelvis');
 for(let t=.3;t<2.55;t+=.05){
  poseSeat(rig,actor,body,base,t,.45,.29);
  for(const side of ['l','r']){
   const ankle=joint(rig,'foot'+side);
   assert.ok(ankle.y>.035&&ankle.y<.13,'ankle at '+t+': '+ankle.y);
  }
 }
 poseSeat(rig,actor,body,base,1.4,.45,.29);
 const sitting=joint(rig,'pelvis');
 assert.ok(sitting.y>.52&&sitting.y<.62,'seated hip '+sitting.y);
 assert.ok(Math.abs(sitting.z-standing.z+.29)<.02);
 poseSeat(rig,actor,body,base,2.8,.45,.29);
 assert.ok(standing.distanceTo(joint(rig,'pelvis'))<1e-6);
});

test('the vacuum foot mark follows its position, floor, and heading when moved',()=>{
 const vacuum=(mission.devices as DeviceDef[]).find(d=>d.kind==='vacuum')!;
 const p=deviceContactSpot({...vacuum,x:12,z:8,heading:Math.PI/2},3.5)!;
 assert.deepEqual(p,{x:12.45,y:3.5,z:8});
});
