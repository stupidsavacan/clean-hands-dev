// 2026-12-01 (ROADMAP2 13-02 13-15 13-13 01-12 13-03 13-14 05-18): the shared engine's looks from data
// (src/engine/ambience.ts, src/expressions.ts). Hotel and party are frozen and do not use them.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lightAt,skylineBlocks,type TimeKey} from '../src/engine/ambience.ts';
import {expressionFor,easeExpression,applyExpression,EXPRESSION} from '../src/expressions.ts';

const json=(f:string)=>JSON.parse(readFileSync(new URL('../src/data/'+f,import.meta.url),'utf8'));
const look=json('club-look.json'),stage=json('test-stage-look.json'),club=json('club-map.json');

test('the club and the test stage turn the looks on from data; only the engine reads them',()=>{
 assert.ok(look.ambience.contactShadows&&look.ambience.skyline&&look.ambience.deviceLamps&&look.ambience.faces);
 assert.ok(!look.ambience.timeOfDay,'the club keeps its light');assert.ok(stage.ambience.timeOfDay.length>=2);
 const engine=readFileSync(new URL('../src/engine/game.ts',import.meta.url),'utf8');assert.match(engine,/new Ambience\(/);
 for(const frozen of ['../src/main.ts','../src/party/main.ts'])assert.doesNotMatch(readFileSync(new URL(frozen,import.meta.url),'utf8'),/ambience/i,frozen);
});

test('time of day: held before the first key and after the last, linear between',()=>{
 const keys=stage.ambience.timeOfDay as TimeKey[];
 assert.equal(lightAt(keys,-5).sun,keys[0][4]);assert.equal(lightAt(keys,99999).sun,keys.at(-1)![4]);
 const mid=lightAt([[0,'#000000','#000000',0,0,'#000000'],[100,'#ffffff','#ffffff',1,2,'#ffffff']],50);
 assert.equal(mid.ambient,.5);assert.equal(mid.sun,1);
 // Colours blend in three.js's linear space, so the halfway grey is lighter than #808080.
 const [r,g,b]=[1,3,5].map(i=>mid.sky.slice(i,i+2));assert.ok(r===g&&g===b,mid.sky);assert.ok(mid.sky>'#000000'&&mid.sky<'#ffffff');
 // Dusk to night gets darker.
 assert.ok(lightAt(keys,1800).sun<lightAt(keys,0).sun&&lightAt(keys,1500).ambient<lightAt(keys,900).ambient);
});

test('the skyline stands outside the map, the same every time',()=>{
 const b=club.ground,s=look.ambience.skyline,blocks=skylineBlocks(b,s);
 assert.equal(blocks.length,s.count);assert.deepEqual(blocks,skylineBlocks(b,s));
 for(const k of blocks){const inside=k.x+k.w/2>b.minX-1&&k.x-k.w/2<b.maxX+1&&k.z+k.d/2>b.minZ-1&&k.z-k.d/2<b.maxZ+1;assert.ok(!inside,JSON.stringify(k));assert.ok(k.h>=s.minH&&k.h<=s.maxH);}
});

test('faces: calm at rest, wary when checking, hard when alarmed, worried when fleeing, and they ease',()=>{
 assert.equal(expressionFor('patrol','active'),'calm');assert.equal(expressionFor('patrol','active',.5),'wary');
 assert.equal(expressionFor('verify','active'),'wary');assert.equal(expressionFor('combat','active'),'hard');
 assert.equal(expressionFor('flee','active'),'worried');assert.equal(expressionFor('alert','unconscious'),'out');
 const half=easeExpression(EXPRESSION.calm,EXPRESSION.hard,.1);assert.ok(half.sharp>0&&half.sharp<1);
 const face={morphTargetDictionary:{calm:0,brow_sharp:1,brow_soft:2},morphTargetInfluences:[0,0,0]};
 applyExpression(face,EXPRESSION.hard,-.4);assert.deepEqual(face.morphTargetInfluences,[.2,1,.4]);
});
