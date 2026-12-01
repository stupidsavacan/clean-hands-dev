import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PROP_MODELS} from '../src/prop-data.ts';

test('13-16: the sink lever and hand contact move together around the mixer',async()=>{
 const loader=new GLTFLoader().register(()=>({name:'pose-only-no-textures',loadTexture:()=>Promise.resolve(null)}));
 const sink=(await loader.parseAsync(Uint8Array.from(atob(PROP_MODELS.sink),c=>c.charCodeAt(0)).buffer,'')).scene;
 const lever=sink.getObjectByName('FAUCET_LEVER')!,handle=sink.getObjectByName('HANDLE')!;
 const outlet=sink.getObjectByName('WATER_OUTLET')!,drain=sink.getObjectByName('DRAIN')!;
 assert.ok(handle.parent===lever);
 const start=handle.getWorldPosition(new T.Vector3()),water=outlet.getWorldPosition(new T.Vector3()),bottom=drain.getWorldPosition(new T.Vector3());
 lever.rotation.y=Math.PI/5;
 assert.ok(start.distanceTo(handle.getWorldPosition(new T.Vector3()))>.035);
 assert.deepEqual(outlet.getWorldPosition(new T.Vector3()),water);
 assert.deepEqual(drain.getWorldPosition(new T.Vector3()),bottom);
 lever.rotation.y=0;
 assert.ok(start.distanceTo(handle.getWorldPosition(new T.Vector3()))<1e-6);
});
