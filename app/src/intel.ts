// 2026-12-01 (ROADMAP2 09-08 09-17 11-14, UI lab only): one Intel ledger for everything the agent has learned — lines
// overheard, announcements and notes read — kept in the order learned, with where it was, who said it and which
// chance it opens. Today the game only shows a chance's title once its clue is heard (engine/game.ts map list); the
// words themselves are gone once the subtitle fades. Sources are the stage's data (no per-map code):
//   dialogue  <map>-dialogue.json   a conversation (a broadcastZone makes it an announcement)
//   holds     the script's holds whose done has "say" (a note read with E): its words and the clue it discovers
//   heard     the script's heard: which clue a conversation discovers
//   chances   <map>-chances.json: the clue (trigger.heard) that opens each chance, and its rumour
// The ledger listens to dialogue.heard (dialogue.ts and data-script.ts's discover). A note read after its clue was
// already known does not emit again, so the game has to call record(<hold id>) when a note's hold is done; a clue
// that arrives from no conversation is taken to be the note that discovers it.
import type {MissionEvent,MissionEvents} from './events.ts';

export type IntelKind='talk'|'broadcast'|'note';
export const INTEL_KIND:Record<IntelKind,string>={talk:'会話',broadcast:'放送',note:'メモ'};
export type IntelSource={id:string;kind:IntelKind;title:string;where:string;lines:string[];clues:string[]};
export type IntelEntry=IntelSource&{time:number;chances:{id:string;title:string}[];read:boolean};

type Dialogue=Record<string,{place?:string;speakers?:string[];lines:string[][];broadcastZone?:string}>;
type Script={heard?:Record<string,{discover?:string}[]>;holds?:Record<string,{done?:{discover?:string;say?:string}[]}>;acts?:{id:string;label:string}[]};
type Chances=Record<string,{title:string;rumor?:string;trigger:{heard:string}}>;

/** Every piece of Intel a stage can give, from its data. name(id) gives a person's or a place's label. */
export function intelSources(o:{dialogue:Dialogue;script:Script;place:(id:string)=>string|undefined;person:(id:string)=>string|undefined}):Map<string,IntelSource>{
 const out=new Map<string,IntelSource>();
 for(const [id,d] of Object.entries(o.dialogue)){
  const who=(d.speakers??[]).map(s=>o.person(s)??s);
  out.set(id,{id,kind:d.broadcastZone?'broadcast':'talk',title:d.broadcastZone?`${who.join('・')}の案内`:`${who.join('と')}の${who.length>1?'立ち話':'独り言'}`,
   where:d.place?o.place(d.place)??d.place:'',lines:d.lines.map(([s,t])=>`${o.person(s)??s}「${(t??'').replace(/^「|」$/g,'')}」`),
   clues:(o.script.heard?.[id]??[]).map(a=>a.discover).filter((c):c is string=>!!c)});
 }
 for(const [id,h] of Object.entries(o.script.holds??{})){
  const say=h.done?.find(a=>a.say)?.say;if(!say)continue;
  const act=o.script.acts?.find(a=>a.id===id);
  out.set(id,{id,kind:'note',title:act?.label.replace(/を読む$/,'')??id,where:'',lines:[say],clues:(h.done??[]).map(a=>a.discover).filter((c):c is string=>!!c)});
 }
 return out;
}

export class IntelLedger{
 readonly entries:IntelEntry[]=[];
 private readonly chanceOf:Map<string,{id:string;title:string}[]>;
 readonly sources:Map<string,IntelSource>;
 constructor(sources:Map<string,IntelSource>,chances:Chances,events?:MissionEvents){
  this.sources=sources;this.chanceOf=new Map();
  for(const [id,c] of Object.entries(chances))this.chanceOf.set(c.trigger.heard,[...(this.chanceOf.get(c.trigger.heard)??[]),{id,title:c.title}]);
  events?.on(e=>this.receive(e));
 }
 receive(e:MissionEvent){
  if(e.type!=='dialogue.heard'||!e.id)return;
  if(this.sources.has(e.id)){this.record(e.id,e.time);return;}
  // A clue discovered by a note (data-script's discover): it arrives inside the hold's done, possibly before the
  // conversation that also discovers it is recorded, so it is matched once the current event has been handled.
  if(this.chanceOf.has(e.id)){this.pending.push({clue:e.id,time:e.time});queueMicrotask(()=>this.settle());}
 }
 private pending:{clue:string;time:number}[]=[];
 /** Matches the clues that came with no conversation to the notes that discover them (runs by itself after the event). */
 settle(){for(const {clue,time} of this.pending.splice(0)){if(this.entries.some(x=>x.clues.includes(clue)))continue;
  const note=[...this.sources.values()].find(s=>s.kind==='note'&&s.clues.includes(clue));if(note)this.record(note.id,time);}}
 /** Adds one source (once); returns the entry, or undefined for an unknown or already known source. */
 record(id:string,time:number){
  const s=this.sources.get(id);if(!s||this.entries.some(x=>x.id===id))return undefined;
  const entry:IntelEntry={...s,time,read:false,chances:s.clues.flatMap(c=>this.chanceOf.get(c)??[])};
  this.entries.push(entry);return entry;
 }
 /** Opening the Intel page marks everything as read. */
 markRead(){for(const e of this.entries)e.read=true;}
 get unread(){return this.entries.filter(e=>!e.read).length;}
 /** Entries grouped by the chance they open (an entry for no chance goes under ''), newest first inside a group. */
 byChance(){const g=new Map<string,{title:string;entries:IntelEntry[]}>();
  for(const e of [...this.entries].reverse())for(const c of e.chances.length?e.chances:[{id:'',title:'そのほか'}]){if(!g.has(c.id))g.set(c.id,{title:c.title,entries:[]});g.get(c.id)!.entries.push(e);}
  return g;}
 /** Chances whose clue has not been learned yet, with the rumour of where to look. */
 missing(chances:Chances){const known=new Set(this.entries.flatMap(e=>e.clues));return Object.entries(chances).filter(([,c])=>!known.has(c.trigger.heard)).map(([id,c])=>({id,rumor:c.rumor??''}));}
}
