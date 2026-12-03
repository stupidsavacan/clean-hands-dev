import {permission,type PlayerView} from '../ai.ts';
import {PartyTraversal,sampleTraversal,type TraversalFrame} from '../party/traversal.ts';
import {floorOf,type Position} from '../world.ts';

const insideDuct=(progress:number)=>progress>.12&&progress<.88;

export const DUCT_VIEW_LAYER=2;

export type StageTraversalFrame=TraversalFrame&{duct?:true};

/** The shared engine adds duct concealment while reusing the established traversal timing and input. */
export class EngineTraversal extends PartyTraversal{
 get hidden(){return this.action?.link.kind==='duct'&&insideDuct(this.progress);}
 override get tampering(){return super.tampering&&!this.hidden;}

 override prompt(p:Position){
  if(!this.action&&this.candidate(p)?.link.kind==='duct')return {text:'E 長押し ダクトを使う',progress:0};
  return super.prompt(p);
 }

 override step(dt:number,p:PlayerView,keys:Set<string>,suppressed=false){
  const a=this.action;
  if(a?.link.kind!=='duct')return super.step(dt,p,keys,suppressed);
  const progress=Math.min(1,(a.elapsed+dt)/a.seconds),at=sampleTraversal(a.link,a.reverse,progress).position;
  const floor=floorOf(at.y),zone=this.director.zone({...p,...at,floor});
  return super.step(dt,{...p,floor,crouched:true,hidden:insideDuct(progress),
   restricted:permission(this.director.rules,p.disguise,zone)==='deny'},keys,suppressed);
 }

 ductDirection(){
  const a=this.action;
  if(a?.link.kind!=='duct')return;
  const from=sampleTraversal(a.link,a.reverse,this.progress).position;
  const to=sampleTraversal(a.link,a.reverse,Math.min(1,this.progress+.01)).position;
  return {x:to.x-from.x,y:to.y-from.y,z:to.z-from.z};
 }

 override frame():StageTraversalFrame|undefined{
  const frame=super.frame();
  if(!frame||this.action?.link.kind!=='duct')return frame;
  return {...frame,phase:'walk',duct:true,weight:0,hands:0,feet:0,cycle:0,vault:false,hand:undefined,foot:undefined};
 }
}
