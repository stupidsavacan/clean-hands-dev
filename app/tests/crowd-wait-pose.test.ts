import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdPoseMode,type Phase} from '../src/engine/crowd-life.ts';

test('12-21: a person who leaves the group stands while waiting and dances again at home',()=>{
 const n={crouch:false,run:false,life:{phase:'home' as Phase}};
 assert.equal(crowdPoseMode(n),'calm');
 n.life.phase='wander';
 assert.equal(crowdPoseMode(n),'stand');
 n.life.phase='visit';
 assert.equal(crowdPoseMode(n),'stand');
 n.life.phase='out';
 assert.equal(crowdPoseMode(n),'stand');
 n.run=true;assert.equal(crowdPoseMode(n),'run');
 n.crouch=true;assert.equal(crowdPoseMode(n),'crouch');
 n.crouch=n.run=false;n.life.phase='home';
 assert.equal(crowdPoseMode(n),'calm');
});
