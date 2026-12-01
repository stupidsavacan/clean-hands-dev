// 2026-12-01 round 2: the 8 s a job waits for the one who let it go and the 60 s a checked spot is remembered are rules
// data with names (club-rules.json "incidents"), not numbers in code.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import hotel from '../src/data/hotel.json' with {type:'json'};
import rules from '../src/data/rules.json' with {type:'json'};
import clubRules from '../src/data/club-rules.json' with {type:'json'};
import {Director,type Mission,type Rules} from '../src/ai.ts';
import {RESUME_SECONDS} from '../src/incident-board.ts';
import {CHECKED_SECONDS} from '../src/testimony.ts';
import {incidentRules} from '../src/incident-rules.ts';
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld} from '../src/world.ts';
import {sightBoxes} from '../src/sight.ts';

function scene(r:Rules){
 const level={...hotel,npcs:[{id:'guard',role:'guard',label:'guard',floor:0,route:[[-43,-30]]}]} as Mission;
 const world=new CollisionWorld(level);
 return new Director(level,world,new NavGrid(world),sightBoxes(level),r);
}

test('incident timings: the club rules name resumeSeconds (8) and checkedSeconds (60), the first-round values',()=>{
 assert.equal(clubRules.incidents.resumeSeconds,8);assert.equal(clubRules.incidents.checkedSeconds,60);
 assert.equal(RESUME_SECONDS,8);assert.equal(CHECKED_SECONDS,60);
 // The frozen hotel's rules have no block: the code defaults are the same values, and nothing is delayed or forgotten.
 const d=incidentRules((rules as Rules).incidents);
 assert.deepEqual([d.resumeSeconds,d.checkedSeconds,d.toldDelaySeconds,d.toldForgetSeconds],[8,60,0,Infinity]);
});

test('incident timings: the board waits resumeSeconds and a checked spot is ignored for checkedSeconds, as the rules say',()=>{
 const r={...structuredClone(rules),incidents:{resumeSeconds:3,checkedSeconds:5}} as Rules;
 const director=scene(r),[guard]=director.npcs;
 assert.equal(director.board.resumeSeconds,3);
 const ref=director.incidents.identify({},'weapon','pistol');
 director.incidents.write(ref,'assigned',guard.pos,guard.id);
 director.incidents.write(ref,'released',guard.pos,guard.id);
 director.board.pause(ref,guard.id);
 assert.equal(director.board.get(ref.id)!.paused!.until,director.time+3);
 // Looked at a spot for an incident: a later report of it there is ignored for 5 s, then followed again.
 const at={x:-40,y:0,z:-30},k={eventType:'report' as const,estimatedOrigin:at,confidence:.8,observedAt:0,incidentId:7,sense:'radio' as const};
 guard.learn({...k});guard.knowledge.at(-1)!.checkedAt=0;
 guard.now=4;guard.radio(at,r,{...k,observedAt:4});assert.equal(guard.state,'patrol','within checkedSeconds');
 guard.now=6;guard.radio(at,r,{...k,observedAt:6});assert.equal(guard.state,'investigate','after checkedSeconds');
});
