// 2026-12-01 (ROADMAP2 10-05 10-13 11-13): the UI lab's result breakdown (src/result-report.ts) from the game's own
// ScoreLedger and scoring.json. Every lost point says why and what avoids it, the ghost conditions are listed one by
// one, and a failure names what led to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MissionEvents,type MissionEvent} from '../src/events.ts';
import {ScoreLedger,type Scoring} from '../src/score.ts';
import {FAIL_TEXT} from '../src/mission.ts';
import {buildReport,clockText,SCORE_WHY,FAIL_NEXT} from '../src/result-report.ts';

const scoring=JSON.parse(readFileSync(new URL('../src/data/scoring.json',import.meta.url),'utf8')) as Scoring;
const names:Record<string,string>={patrol:'巡回の用心棒',investor:'投資家',chef:'料理人',drop:'ドロップのボタン'};
const run=(events:MissionEvent[])=>{const bus=new MissionEvents();const ledger=new ScoreLedger(bus,id=>id==='investor'?{role:'guest',target:true}:{role:id==='patrol'?'guard':'waiter',target:false});for(const e of events)bus.emit(e);return {bus,ledger};};

test('every score event in scoring.json has a reason, and every penalty says how to avoid it',()=>{
 for(const [k,p] of Object.entries(scoring.events)){assert.ok(SCORE_WHY[k]?.why,k);if(p<0)assert.ok(SCORE_WHY[k].avoid,k);}
 for(const r of Object.keys(FAIL_NEXT))assert.ok(FAIL_NEXT[r as keyof typeof FAIL_NEXT].length);
});

test('success: the lines, the first time each happened, the ghost list and the timeline',()=>{
 const {bus,ledger}=run([{type:'player.spotted',time:261,id:'patrol'},{type:'player.spotted',time:300,id:'patrol'},{type:'npc.killed',time:742,id:'investor',judgement:'accident'},{type:'chance.updated',time:742,id:'drop',reason:'complete'},{type:'mission.exit',time:1490,id:'E1'}]);
 const r=buildReport({scoring,counts:ledger.counts,seconds:1490,success:true,events:bus.recent,name:id=>names[id]});
 const spotted=r.lines.find(l=>l.label==='見つかった')!;
 assert.equal(spotted.count,'1');assert.match(spotted.note!,/最初は 4:21/);assert.match(spotted.note!,/次は：/);
 assert.equal(r.lines.at(-1)!.points,r.result.total);assert.match(r.lines.at(-1)!.note!,/ランク A/);
 assert.equal(r.ghost.find(g=>g.label==='見つかった：なし')!.ok,false);assert.equal(r.ghost.find(g=>g.label==='撃ち合い：なし')!.ok,true);
 assert.deepEqual(r.timeline.map(t=>t.text),['巡回の用心棒に見られた','巡回の用心棒に見られた','投資家を事故に見せかけて排除した','チャンス「ドロップのボタン」を達成した','脱出した']);
 assert.equal(r.cause,undefined);
});

test('failure: the cause, the bad things in the last minute and what to try next',()=>{
 const {bus,ledger}=run([{type:'player.spotted',time:400,id:'patrol'},{type:'body.found',time:483,id:'chef',life:'unconscious'},{type:'shot.fired',time:505,method:'loud'},{type:'mission.failed',time:534,reason:'caught'}]);
 const r=buildReport({scoring,counts:ledger.counts,seconds:534,success:false,reason:'caught',events:bus.recent,name:id=>names[id],failText:FAIL_TEXT.caught});
 assert.equal(r.cause!.title,FAIL_TEXT.caught.title);
 assert.deepEqual(r.cause!.lead,['8:03 料理人が気絶した状態で見つかった','8:25 銃声が響いた']);
 assert.deepEqual(r.cause!.next,FAIL_NEXT.caught);
 assert.equal(r.lines.at(-1)!.points,'—');assert.equal(r.timeline.at(-1)!.text,'捕まった');
});

test('clock text',()=>{assert.equal(clockText(0),'0:00');assert.equal(clockText(742.4),'12:22');});
