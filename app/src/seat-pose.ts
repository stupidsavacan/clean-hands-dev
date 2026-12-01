import * as T from 'three';
import {twoBone} from './gestures.ts';
import {smooth,type Pose} from './locomotion.ts';
import type {Rig} from './rig.ts';

/** One sit, seated hold, and rise. The seat is behind the actor, feet stay on the floor. */
export function poseSeat(rig:Rig,actor:T.Object3D,model:T.Object3D,base:Pose,seconds:number,height:number,back:number){
 const down=smooth(.1,.95,seconds)*(1-smooth(1.8,2.7,seconds));
 const tilt=smooth(0,.22,down)*(1-smooth(.62,1,down));
 const p=structuredClone(base);
 p.hip=T.MathUtils.lerp(p.hip,height+.09,down);
 p.pelvisShift*=1-down;p.pelvisRoll*=1-down;p.pelvisYaw*=1-down;
 p.spine+=.42*tilt;p.chest+=.22*tilt;p.head-=.24*tilt;
 model.position.z=-back*down;
 rig.apply(p);
 for(const [i,side] of (['l','r'] as const).entries()){
  const x=i?-.125:.125;
  const foot=rig.joints.get('foot'+side)?.bone;
  if(!foot)continue;
  const orientation=foot.getWorldQuaternion(new T.Quaternion());
  const ankle=actor.localToWorld(new T.Vector3(x,.075,.04));
  const pole=actor.localToWorld(new T.Vector3(x,.45,1));
  twoBone(rig,side,ankle,pole,smooth(0,.14,down),true);
  foot.quaternion.copy(foot.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation));
  const thigh=rig.joints.get('thigh'+side)?.bone, knee=rig.joints.get('shin'+side)?.bone;
  if(thigh&&knee){
   const lap=thigh.getWorldPosition(new T.Vector3()).lerp(knee.getWorldPosition(new T.Vector3()),.73);
   lap.y+=.09;
   twoBone(rig,side,lap,actor.localToWorld(new T.Vector3(x*4,.85,-.5)),smooth(.25,.92,down));
  }
 }
}
