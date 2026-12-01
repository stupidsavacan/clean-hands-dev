import * as T from 'three';
import {applyMotion} from '../motion-runtime.ts';
import {sampleMotion} from '../motion.ts';
import type {Rig} from '../rig.ts';
import type {Position} from '../world.ts';

type Ground=(x:number,z:number,y:number)=>number;
const contact=new T.Vector3();

export class TerrainFall{
 private settled?:{at:Position;heading:number;lift:number};
 pose(rig:Rig,body:T.Object3D,at:Position,heading:number,fall:number,landed:boolean,ground:Ground){
  const pose=sampleMotion('fall','receiver',fall);
  const sin=Math.sin(heading),cos=Math.cos(heading);
  const probe=(x:number,z:number)=>ground(at.x+x*cos+z*sin,at.z-x*sin+z*cos,at.y);
  pose.root.pitch-=Math.atan((probe(0,.72)-probe(0,-.72))/1.44)*fall;
  pose.root.roll+=Math.atan((probe(.32,0)-probe(-.32,0))/.64)*fall;
  applyMotion(rig,body,pose);
  if(!landed){this.settled=undefined;return;}
  const old=this.settled;
  let lift:number;
  if(old&&fall===1&&old.heading===heading&&old.at.x===at.x&&old.at.y===at.y&&old.at.z===at.z){
   lift=old.lift;
  }else{
   // Compare the posed mesh to the surface under each point. A single floor height puts the
   // uphill shoulder through the treads or leaves the whole body floating over the downhill side.
   lift=-Infinity;
   body.traverse(o=>{
    const skin=o as T.SkinnedMesh;
    if(!skin.isSkinnedMesh)return;
    skin.skeleton.update();
    for(let i=0;i<skin.geometry.attributes.position.count;i++){
     skin.getVertexPosition(i,contact).applyMatrix4(skin.matrixWorld);
     lift=Math.max(lift,ground(contact.x,contact.z,at.y)+.008-contact.y);
    }
   });
   if(!Number.isFinite(lift))return;
   if(fall===1)this.settled={at:{...at},heading,lift};
  }
  body.position.y+=lift*(lift>0?1:T.MathUtils.smoothstep(fall,.65,1));
  body.updateMatrixWorld(true);
 }
}
