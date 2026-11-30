import * as T from 'three';
import {DEVICE_REACH_SECONDS,DEVICE_RELEASE_SECONDS} from './device-contact.ts';
import type {DeviceKind} from './devices.ts';
import {twoBone} from './gestures.ts';
import {smooth,type Pose} from './locomotion.ts';
import type {Rig} from './rig.ts';

export const DEVICE_CONTROL:Record<DeviceKind,string>={radio:'BUTTON',tv:'BUTTON',vacuum:'BUTTON',sink:'HANDLE'};
// Bend farther for the floor-standing vacuum, and reach over the counter for the faucet.
const REACH:Record<DeviceKind,{bend:number;drop:number;shift?:number}> = {
 radio:{bend:.59,drop:.035,shift:.12},
 tv:{bend:.80,drop:.15},
 vacuum:{bend:1.05,drop:.34},
 sink:{bend:.85,drop:.11,shift:.11},
};

export type DevicePose={kind:DeviceKind;target:T.Vector3;look:T.Vector3;seconds:number;ground:(x:number,z:number,y:number)=>number};

export function deviceControl(model:T.Object3D,kind:DeviceKind,seconds:number,ground:DevicePose['ground']):DevicePose|undefined{
 const control=model.getObjectByName(DEVICE_CONTROL[kind]);
 if(!control)return;
 const target=control.getWorldPosition(new T.Vector3());
 const screen=kind==='tv'?model.getObjectByName('SCREEN'):null;
 const look=screen?.getWorldPosition(new T.Vector3()).lerp(target,smooth(-DEVICE_REACH_SECONDS,-.10,seconds))??target;
 return {kind,target,seconds,ground,look};
}

export function poseDeviceContact(rig:Rig,actor:T.Object3D,base:Pose,contact:DevicePose){
 const {kind,seconds,target,look,ground}=contact;
 const weight=seconds<=0?smooth(-DEVICE_REACH_SECONDS,-.05,seconds):1-smooth(0,DEVICE_RELEASE_SECONDS,seconds);
 const attention=(seconds<=0?1:weight)*.65;
 const p=structuredClone(base),t=actor.worldToLocal(look.clone());
 const {bend,drop,shift=0}=REACH[kind];
 const pitch=T.MathUtils.clamp(Math.atan2(1.54-t.y,Math.hypot(t.x,t.z)),-.35,.8);
 p.hip-=drop*weight;
 p.spine+=bend*.64*weight;
 p.chest+=bend*.36*weight;
 p.neck+=(pitch-bend*weight)*attention*.55;
 p.head+=(pitch-bend*weight)*attention*.45;
 p.headYaw+=T.MathUtils.clamp(Math.atan2(t.x,t.z),-.65,.65)*attention;
 rig.apply(base);
 const feet=(['l','r'] as const).map((side,i)=>{
  const foot=rig.joints.get('foot'+side)?.bone,x=i?-.1:.1;
  const point=actor.localToWorld(new T.Vector3(x,0,p.legs[i].ankle.z));
  point.y=ground(point.x,point.z,point.y)+.075;
  return {side,x,foot,point,orientation:foot?.getWorldQuaternion(new T.Quaternion())};
 });
 rig.apply(p);
 const pelvis=rig.joints.get('pelvis')?.bone;
 if(pelvis)pelvis.position.z+=shift*weight;
 for(const {side,x,foot,point,orientation} of feet){
  if(!foot||!orientation||weight<=0)continue;
  twoBone(rig,side,point,actor.localToWorld(new T.Vector3(x,.45,1)),weight,true);
  foot.quaternion.copy(foot.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation));
 }
 if(weight>0){
  // The wrist stops short of the switch by the distance from wrist to fingertips.
  const wrist=target.clone().lerp(actor.getWorldPosition(new T.Vector3()).setY(target.y),.075/Math.max(.075,Math.hypot(t.x,t.z)));
  twoBone(rig,'r',wrist,actor.localToWorld(new T.Vector3(-.6,.85,-.12)),weight);
  const hand=rig.joints.get('handr');
  if(hand){
   const q=hand.bone.getWorldQuaternion(new T.Quaternion());
   const palm=new T.Vector3(-1,0,0).applyQuaternion(hand.w0i).applyQuaternion(q);
   const index=target.clone().sub(hand.bone.getWorldPosition(new T.Vector3())).normalize();
   if(index.lengthSq()>0){
    const turn=new T.Quaternion().setFromUnitVectors(palm,index);
    q.premultiply(new T.Quaternion().slerp(turn,weight));
    hand.bone.quaternion.copy(hand.bone.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
   }
  }
 }
}
