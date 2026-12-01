// 2026-12-01 (ROADMAP2 03-08 03-11 11-09): the UI lab's action prompts (src/action-prompts.ts). One action per key,
// the running hold keeps its key, the losers are still named, and every action that is not offered says why.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolvePrompts,warningFor,lockedDoorReason,ACTION_RANK,type ActionCandidate} from '../src/action-prompts.ts';

const body:ActionCandidate={id:'drag',key:'KeyE',label:'引きずる',kind:'body',distance:.8};
const gun:ActionCandidate={id:'gun',key:'KeyE',label:'拾う：拳銃',kind:'pickup_weapon',distance:.4};
const hide:ActionCandidate={id:'hide',key:'KeyE',label:'隠れる',kind:'hide',distance:.3};

test('one action per key: the higher rank wins even when another is nearer, and the rest are named',()=>{
 const v=resolvePrompts([hide,gun,body]);
 assert.deepEqual(v.lines.map(l=>l.id),['drag']);
 assert.deepEqual(v.others.map(o=>o.label),['拾う：拳銃','隠れる']);
 assert.equal(v.locked,false);
});

test('equal rank: the nearer one wins',()=>{
 const v=resolvePrompts([{...gun,id:'far',distance:2},{...gun,id:'near',distance:.5}]);
 assert.equal(v.lines[0].id,'near');assert.match(v.others[0].how,/近づく/);
});

test('different keys are all offered, highest rank first',()=>{
 const v=resolvePrompts([hide,{id:'ko',key:'KeyF',label:'気絶させる',kind:'body'},{id:'t',key:'KeyT',label:'着替える',kind:'disguise_check'}]);
 assert.deepEqual(v.lines.map(l=>l.key),['KeyT','KeyF','KeyE']);
});

test('a hold in progress keeps its key and nothing else is offered until it ends',()=>{
 const v=resolvePrompts([body,{...hide,progress:.3,hold:1}]);
 assert.equal(v.locked,true);assert.deepEqual(v.lines.map(l=>l.id),['hide']);assert.equal(v.lines[0].progress,.3);
});

test('a blocked action that would have won shows its reason; a lower one stays out of the way',()=>{
 const door:ActionCandidate={id:'door',key:'KeyE',label:'扉を開ける',kind:'door',blocked:'施錠'};
 let v=resolvePrompts([door,hide]);
 assert.deepEqual(v.lines.map(l=>l.id),['hide']);assert.deepEqual(v.blocked,[{key:'KeyE',label:'扉を開ける',reason:'施錠'}]);
 v=resolvePrompts([door,body]);assert.equal(v.blocked.length,0);
 v=resolvePrompts([door]);assert.equal(v.lines.length,0);assert.equal(v.blocked.length,1);
});

test('an illegal act says who would see it (counts the same kind of watcher)',()=>{
 assert.equal(warningFor({...gun,illegal:true,watchers:['警備','警備','客']}),'違法な行動。警備2人、客に見られる');
 assert.match(warningFor({...gun,illegal:true,watchers:[]}),/誰にも見られていない/);
 assert.equal(warningFor(gun),'');
});

test('a locked door names what opens it',()=>{
 assert.equal(lockedDoorReason({label:'VIP通路の扉',key:'vip'},'VIPの鍵'),'VIP通路の扉は施錠。VIPの鍵かバールが要る');
 assert.match(lockedDoorReason({label:'裏口'},undefined,false),/開けられない/);
});

test('the rank order is the order engine/game.ts picks its prompt in',()=>{
 const game=readFileSync(new URL('../src/engine/game.ts',import.meta.url),'utf8');
 // game.ts: dragged body, disguise check (m4), body, dropped gun, then detection (items before doors before devices).
 assert.match(game,/m3\.dragged&&m3Prompt[^\n]*m4\.prompt\(position\)[^\n]*m3Prompt[^\n]*drop[^\n]*detPrompt/);
 const det=game.slice(game.indexOf('function detectionPrompt'));
 assert.ok(det.indexOf('nearestItem')<det.indexOf('doors.near')&&det.indexOf('doors.near')<det.indexOf('devices.prompt'));
 const r=ACTION_RANK;
 assert.ok(r.drag>r.disguise_check&&r.disguise_check>r.body&&r.body>r.pickup_weapon&&r.pickup_weapon>r.pickup_item&&r.pickup_item>r.door&&r.door>r.device);
});
