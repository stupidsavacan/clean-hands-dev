// 2026-12-01 (ROADMAP2 11-19 13-11 13-08): the UI lab's feedback table (src/feedback.ts). Every cue has a sound and a
// mark on screen, every floor kind the club's look uses has a footstep, and the settings' volume reaches the sound.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CUES,FOOTSTEPS,footstepFor,cueSeconds,cueVolume} from '../src/feedback.ts';

const look=JSON.parse(readFileSync(new URL('../src/data/club-look.json',import.meta.url),'utf8'));

test('every cue has words, a sound no longer than a second and a mark on screen',()=>{
 for(const [id,c] of Object.entries(CUES)){
  assert.ok(c.label&&c.when,id);assert.ok(c.sound.length,id);assert.ok(c.visual,id);
  assert.ok(cueSeconds(c.sound)<=1,id);
  for(const p of c.sound)assert.ok(p.gain>0&&p.gain<=.5,`${id} gain`);
 }
 // An action's start, end, refusal and cancel are all there (the same answer for every action).
 for(const id of ['prompt','holdStart','holdDone','holdCancel','blocked'])assert.ok(CUES[id],id);
});

test('every floor kind in club-look.json has a footstep, and a room the look does not name walks on concrete',()=>{
 const kinds=new Set(Object.entries(look.floors).filter(([k])=>!k.startsWith('_')).map(([,v])=>String((v as unknown[])[3])));
 for(const k of kinds)assert.ok(FOOTSTEPS[k],k);
 assert.equal(footstepFor(look.floors,'VIP席'),'carpet');assert.equal(footstepFor(look.floors,'キャットウォーク'),'grate');
 assert.equal(footstepFor(look.floors,'どこでもない部屋'),'slab');
});

test('volume comes from the settings (overall × effects)',()=>{
 assert.equal(cueVolume({volume:80,effects:100}),.8);assert.equal(cueVolume({volume:50,effects:50}),.25);
 assert.equal(cueVolume({volume:0,effects:100}),0);assert.equal(cueVolume({}),.8);
});
