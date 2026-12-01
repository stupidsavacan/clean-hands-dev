import * as T from 'three';
import poses from './data/party-motions.json' with {type:'json'};
import type {TraversalFrame} from './party/traversal.ts';
import type {ContactFrame} from './traversal-contact.ts';
import {LADDER} from './ladder-motion.ts';
import {Locomotion} from './locomotion.ts';
import {reach} from './motion-runtime.ts';
import {twoBone} from './gestures.ts';
import type {Rig} from './rig.ts';

const base=new T.Quaternion(),target=new T.Vector3(),pole=new T.Vector3(),actorFoot=new T.Vector3();
const ladderBasePose=new Locomotion().update(0,{speed:0,crouch:0,slope:0,turn:0,distance:0});

/** The traversal layer on top of the normal rig, the same for the player, NPCs and the lab. The frame's heading is
 * the body's whole heading (the game keeps the player's heading in step with it, so nothing snaps at the end). */
export function applyTraversalPose(rig:Rig,avatar:T.Object3D,lean:T.Object3D,frame:ContactFrame){
 avatar.rotation.y=frame.heading;
 if(frame.tuck!==undefined){
  const t=frame.tuck;
  const p={...ladderBasePose,hip:ladderBasePose.hip-.31*t-.22*frame.hands,spine:ladderBasePose.spine+.48*t+.51*frame.hands,chest:ladderBasePose.chest+.15*t+.09*frame.hands,head:ladderBasePose.head-.38*t};
  rig.apply(p);lean.rotation.x=lean.rotation.z=0;
  avatar.updateMatrixWorld(true);
  for(const [side,sign] of [['l',1],['r',-1]] as const){
   const h=frame.hand!(sign),f=frame.foot!(sign);
   if(frame.hands>0)twoBone(rig,side,target.set(h.x,h.y,h.z),avatar.localToWorld(pole.set(sign*.65,.72,.55)),frame.hands);
   if(t>0){
    actorFoot.set(sign*.13,.1,.06);
    avatar.localToWorld(actorFoot).lerp(target.set(f.x,f.y,f.z),frame.feet);
    twoBone(rig,side,actorFoot,avatar.localToWorld(pole.set(sign*.16,.64,1)),t+(1-t)*frame.feet,true);
   }
  }
  return;
 }
 // The walking pose may have planted its feet on a floor below the opening.
 // Start every ladder frame from the same flat pose, then solve contacts on the rungs.
 if(frame.ladder){rig.apply(ladderBasePose);lean.rotation.x=lean.rotation.z=0;}
 const {weight,cycle,vault}=frame;
 if(weight<=0&&frame.hands<=0&&frame.feet<=0){avatar.updateMatrixWorld(true);return;}
 const pose=poses[vault?'vault':'climb'];
 lean.rotation.x=T.MathUtils.lerp(lean.rotation.x,vault?pose.root.pitch:LADDER.lean,weight);
 const swing=vault?0:Math.sin(cycle*2*Math.PI);
 for(const [name,[x,y,z]] of Object.entries(pose.bones)){
  const bone=rig.joints.get(name)?.bone;
  // On a ladder the legs come from the IK below alone (the fixed pose bent the knees backward).
  if(!bone||!vault&&/^(thigh|shin)/.test(name))continue;
  const side=name.endsWith('l')?1:-1;
  base.copy(bone.quaternion);
  const step=name.startsWith('thigh')||name.startsWith('upperarm')?swing*.25*side:0;
  rig.rotate(name,x+step,y,z);
  bone.quaternion.slerp(base,1-weight);
 }
 avatar.updateMatrixWorld(true);
 for(const [side,sign] of [['l',1],['r',-1]] as const){
  const hand=frame.hand?.(sign),foot=frame.foot?.(sign);
  // Climbing: the knees bend forward toward the rungs and the elbows out and down (2026-11-09: the knees used to
  // fold backward from the old fixed pose). Over a window sill the hands still reach from the vault pose.
  if(vault){
   if(hand&&frame.hands>0)reach(rig,side,target.set(hand.x,hand.y,hand.z),frame.hands);
   continue;
  }
  if(hand&&frame.hands>0)twoBone(rig,side,target.set(hand.x,hand.y,hand.z),avatar.localToWorld(pole.set(sign*.75,.95,-.15)),frame.hands);
  if(foot&&frame.feet>0)twoBone(rig,side,target.set(foot.x,foot.y,foot.z),avatar.localToWorld(pole.set(sign*.1,.55,1)),frame.feet,true);
 }
}

export function traversalContacts(rig:Rig,frame:TraversalFrame,transform=(p:T.Vector3)=>p){
 return ([['hand',frame.hand,frame.hands],['foot',frame.foot,frame.feet]] as const).flatMap(([kind,goal,weight])=>!goal||weight<1?[]:
  ([['l',1],['r',-1]] as const).flatMap(([side,sign])=>{
   const bone=rig.joints.get(kind+side)?.bone;
   if(!bone)return [];
   const {x,y,z}=goal(sign),target=transform(new T.Vector3(x,y,z)),actual=bone.getWorldPosition(new T.Vector3());
   return [{kind,side,target,actual,error:target.distanceTo(actual)}];
  }));
}
