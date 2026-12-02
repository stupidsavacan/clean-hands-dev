import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import club from '../src/data/club-map.json' with {type:'json'};
import clubLayout from '../src/data/club-layout.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};
import stage from '../src/data/test-stage-layout.json' with {type:'json'};
import stageMission from '../src/data/test-stage-mission.json' with {type:'json'};
import {CROWD_WARDROBE} from '../src/engine/crowd-stand-in.ts';

test('the event cast can load every authored GLB and the two club maps agree',()=>{
 const outfits=new Set([...club.npcs,...stage.npcs].map(n=>n.model).filter(id=>/^(club|test)_/.test(id)));
 assert.equal(outfits.size,16);
 for(const id of outfits){
  const glb=readFileSync(new URL(`../../assets/characters/models/${id}/${id}.glb`,import.meta.url));
  assert.equal(glb.toString('ascii',0,4),'glTF',id);
  assert.equal(glb.readUInt32LE(8),glb.length,id);
 }
 assert.deepEqual(clubLayout.npcs.map(n=>[n.id,n.model]),club.npcs.map(n=>[n.id,n.model]));
 const stageUniforms={...rules.m4.uniformModels,...stageMission.uniformModels};
 for(const actor of stage.npcs.filter(n=>n.role==='guard'||n.role==='waiter')){
  assert.equal(actor.model,stageUniforms[actor.outfit as keyof typeof stageUniforms],actor.id);
 }
});

test('club guests wear eight combinations outside the crowd pool and vary at nearby route points',()=>{
 const guests=club.npcs.filter(n=>/^(guest|vip)_\d+$/.test(n.id));
 const crowdModels=new Set(Object.values(CROWD_WARDROBE).flat());
 assert.equal(guests.length,20);
 assert.equal(new Set(guests.map(n=>n.model)).size,8);
 for(const [i,a] of guests.entries()){
  assert.ok(!crowdModels.has(a.model),a.id);
  for(const b of guests.slice(i+1).filter(n=>n.model===a.model)){
   for(const [x,z,floor=0] of a.route)for(const [bx,bz,otherFloor=0] of b.route){
    assert.ok(floor!==otherFloor||Math.hypot(x-bx,z-bz)>2.5,`${a.id} and ${b.id}`);
   }
  }
 }
});
