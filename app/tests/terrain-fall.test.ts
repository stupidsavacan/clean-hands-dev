import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PLAYER_BASE64} from '../src/player-data.ts';
import {TerrainFall} from '../src/engine/terrain-fall.ts';
import {Rig} from '../src/rig.ts';

test('12-20: the rested body follows stair height along and across the treads',async()=>{
 const parent=new T.Group(),loader=new GLTFLoader().register(()=>({name:'pose-only-no-textures',loadTexture:()=>Promise.resolve(null)}));
 const body=(await loader.parseAsync(Uint8Array.from(atob(PLAYER_BASE64),c=>c.charCodeAt(0)).buffer,'')).scene;
 parent.add(body);
 const rig=new Rig(body),fall=new TerrainFall(),p={x:0,y:.36,z:0};
 const ground=(_x:number,z:number)=>Math.max(0,Math.floor((z+1.1)/.29)*.18);
 for(const heading of [0,Math.PI/2,Math.PI]){
  parent.position.set(p.x,p.y+.03,p.z);parent.rotation.y=heading;
  fall.pose(rig,body,p,heading,1,true,ground);
  let low=Infinity;
  body.traverse(o=>{
   const mesh=o as T.SkinnedMesh;if(!mesh.isSkinnedMesh)return;
   mesh.skeleton.update();
   for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    const v=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld);
    low=Math.min(low,v.y-ground(v.x,v.z));
   }
  });
  assert.ok(low>.006&&low<.01,'clearance '+low+' for heading '+heading);
  const y=body.position.y;
  fall.pose(rig,body,p,heading,1,true,ground);
  assert.equal(body.position.y,y,'settled pose is repeatable');
 }
});
