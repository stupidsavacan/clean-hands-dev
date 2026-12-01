import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PLAYER_BASE64} from '../src/player-data.ts';
import {Rig} from '../src/rig.ts';
import {CONTACT_FIXTURES} from '../src/labs/motion-clips.ts';
import {applyTraversalPose,traversalContacts} from '../src/traversal-pose.ts';
import {sampleContactTraversal,traversalSupport} from '../src/traversal-contact.ts';

test('12-18: window and ledge rigs reach authored hand and foot supports in both directions',async()=>{
 const avatar=new T.Group(),lean=new T.Group();avatar.add(lean);
 const loader=new GLTFLoader().register(()=>({name:'pose-only-no-textures',loadTexture:()=>Promise.resolve(null)}));
 const body=(await loader.parseAsync(Uint8Array.from(atob(PLAYER_BASE64),c=>c.charCodeAt(0)).buffer,'')).scene;
 lean.add(body);const rig=new Rig(body);
 for(const {link,support} of CONTACT_FIXTURES){
  if(link.kind==='window'){
   const d={id:'sash',label:'sash',x:0,y:.9,z:0,w:2,h:1.55,d:.16};
   assert.deepEqual(traversalSupport({...link,...{door:d.id}},[d],[]),support);
  }else{
   assert.deepEqual(traversalSupport(link,[],[{ground:true,floor:0,y:.9,areas:[{minX:-1,maxX:1,minZ:0,maxZ:2}]}]),support);
  }
  for(const reverse of [false,true]){
   const measured=new Map<string,number>();
   for(let i=0;i<=100;i++){
    const frame=sampleContactTraversal(link,reverse,i/100,support),p=frame.position;
    avatar.position.set(p.x,p.y-.025,p.z);
    applyTraversalPose(rig,avatar,lean,frame);
    for(const c of traversalContacts(rig,frame)){
     assert.equal(c.target.y,support.point.y+(c.kind==='hand'?.025:.075));
     measured.set(c.kind,Math.max(measured.get(c.kind)??0,c.error));
    }
   }
   for(const kind of ['hand','foot'])assert.ok(measured.has(kind)&&measured.get(kind)!<.09,
    link.kind+' '+(reverse?'reverse ':'')+kind+' error '+measured.get(kind));
  }
 }
});
