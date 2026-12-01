import * as T from 'three';
import {twoBone} from '../gestures.ts';
import {smooth} from '../locomotion.ts';
import type {DoorState} from '../doors.ts';
import type {Rig} from '../rig.ts';
import type {Position} from '../world.ts';

export const DOOR_TOUCH=.34;
const DOOR_RELEASE=.66;

export class DoorMotion{
 readonly closed:boolean;
 readonly locked:boolean;
 readonly start:Position;
 readonly stop:Position;
 readonly contact:Position;
 readonly heading:number;
 readonly door:DoorState;
 readonly hand:'l'|'r';
 elapsed=0;
 constructor(door:DoorState,p:Position,hand:'l'|'r'){
  this.door=door;this.hand=hand;
  this.closed=door.closed;this.locked=door.locked;this.start={...p};
  const d=door.def,acrossX=d.w<d.d;
  const side=(acrossX?p.x-d.x:p.z-d.z)<0?-1:1;
  const lateral=acrossX?p.z-d.z:p.x-d.x,span=acrossX?d.d:d.w;
  const handle=T.MathUtils.clamp(lateral,-span*.34,span*.34);
  this.contact={x:d.x+(acrossX?side*d.w/2:handle),y:d.y+Math.min(1.12,d.h*.65),z:d.z+(acrossX?handle:side*d.d/2)};
  const dx=this.contact.x-p.x,dz=this.contact.z-p.z,distance=Math.hypot(dx,dz);
  const step=T.MathUtils.clamp(distance-.43,0,.74)/Math.max(distance,1e-6);
  this.stop={x:p.x+dx*step,y:p.y,z:p.z+dz*step};
  this.heading=distance>1e-6?Math.atan2(dx,dz):acrossX?-side*Math.PI/2:side>0?Math.PI:0;
 }
 get done(){return this.elapsed>=DOOR_RELEASE;}
 get weight(){return smooth(.10,DOOR_TOUCH,this.elapsed)*(1-smooth(DOOR_TOUCH+.04,DOOR_RELEASE,this.elapsed));}
 advance(dt:number){
  const before=this.elapsed;this.elapsed+=dt;
  return before<DOOR_TOUCH&&this.elapsed>=DOOR_TOUCH;
 }
 displacement(p:Position){
  const t=smooth(0,DOOR_TOUCH-.06,this.elapsed);
  return {x:T.MathUtils.lerp(this.start.x,this.stop.x,t)-p.x,z:T.MathUtils.lerp(this.start.z,this.stop.z,t)-p.z};
 }
 canCommit(p:Position){
  return this.door.closed===this.closed&&this.door.locked===this.locked&&
   Math.hypot(p.x-this.contact.x,p.z-this.contact.z)<.69&&Math.abs(p.y-this.start.y)<.24;
 }
 pose(rig:Rig,actor:T.Object3D){
  const {x,y,z}=this.contact,side=this.hand==='l'?1:-1;
  actor.updateMatrixWorld(true);
  twoBone(rig,this.hand,new T.Vector3(x,y,z),actor.localToWorld(new T.Vector3(side*.55,.8,.05)),this.weight);
 }
}
