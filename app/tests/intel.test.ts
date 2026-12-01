// 2026-12-01 (ROADMAP2 09-08 09-17 11-14): the Intel ledger (src/intel.ts) on the club's own data. Every conversation,
// announcement and note the club has becomes Intel with its words, place and the chance it opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MissionEvents} from '../src/events.ts';
import {intelSources,IntelLedger} from '../src/intel.ts';

const json=(f:string)=>JSON.parse(readFileSync(new URL('../src/data/'+f,import.meta.url),'utf8'));
const dialogue=json('club-dialogue.json'),script=json('club-stage3.json'),chances=json('club-chances.json'),map=json('club-map.json');
const person=(id:string)=>map.npcs.find((n:{id:string})=>n.id===id)?.label as string|undefined;
const place=(id:string)=>map.schedulePlaces[id]?.label as string|undefined;
const sources=intelSources({dialogue,script,place,person});
const tick=()=>new Promise(r=>setTimeout(r,0));

test('every club conversation and the office note are Intel sources with words, and the conversations have a place',()=>{
 for(const id of Object.keys(dialogue)){const s=sources.get(id)!;assert.ok(s,id);assert.ok(s.where,id);assert.ok(s.lines.every(l=>l.includes('「')),id);}
 const note=sources.get('meet_note')!;assert.equal(note.kind,'note');assert.deepEqual(note.clues,['meet_clue']);assert.match(note.lines[0],/18時/);
 assert.equal(sources.get('drop_mic')!.kind,'broadcast');assert.equal(sources.get('meet_rumor')!.kind,'talk');
});

test('every chance can be learned from some source (no chance whose clue nothing gives)',()=>{
 const clues=new Set([...sources.values()].flatMap(s=>s.clues));
 for(const [id,c] of Object.entries(chances) as [string,{trigger:{heard:string}}][])assert.ok(clues.has(c.trigger.heard),id);
});

test('heard lines are recorded once, in order, with the chance they open; a clue with no conversation is the note',async()=>{
 const bus=new MissionEvents(),ledger=new IntelLedger(sources,chances,bus);
 bus.emit({type:'dialogue.heard',time:95,id:'drop_mic'});bus.emit({type:'dialogue.heard',time:96,id:'drop_clue'});
 bus.emit({type:'dialogue.heard',time:100,id:'drop_mic'});
 bus.emit({type:'dialogue.heard',time:640,id:'meet_clue'});await tick();
 bus.emit({type:'dialogue.heard',time:700,id:'meet_rumor'});await tick();
 assert.deepEqual(ledger.entries.map(e=>[e.id,e.time]),[['drop_mic',95],['meet_note',640],['meet_rumor',700]]);
 assert.deepEqual(ledger.entries[0].chances.map(c=>c.title),['ドロップのボタン']);
 assert.deepEqual([...ledger.byChance().keys()],['meet','drop']);
 assert.equal(ledger.unread,3);ledger.markRead();assert.equal(ledger.unread,0);
 assert.deepEqual(ledger.missing(chances),[]);
});

test('a clue discovered by a conversation is not also taken to be the note',async()=>{
 const bus=new MissionEvents(),ledger=new IntelLedger(sources,chances,bus);
 // data-script runs the heard actions first, so the clue can arrive before the conversation itself.
 bus.emit({type:'dialogue.heard',time:700,id:'meet_clue'});bus.emit({type:'dialogue.heard',time:700,id:'meet_rumor'});await tick();
 assert.deepEqual(ledger.entries.map(e=>e.id),['meet_rumor']);
 assert.deepEqual(ledger.missing(chances).map(m=>m.id),['drop']);
});
