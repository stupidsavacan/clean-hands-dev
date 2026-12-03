import {zoneAt,type Director} from './ai.ts';
import type {MissionEvents} from './events.ts';
import type {MissionClock,SchedulePlace} from './schedule.ts';
import {segmentClear} from './sight.ts';
import {floorOf,type Position} from './world.ts';
export type DialogueRules={indoorRadius:number;outdoorRadius:number;repeat:number;lineSeconds:number;speakerRadius:number;startNear?:boolean;ambientGap?:number};
// 2026-12-01 (A18, 05-07): `if` plays the conversation only while the map script's condition holds; `variants` are
// other lines for the same people, the first whose `if` holds when it starts (what they say follows what happened).
// The conditions are the map script's (engine/data-script.ts); the engine hands its test to DialogueSystem.test.
export type DialogueVariant={if:object;lines:string[][]};
// 2026-12-03 (ferry): `ambient` is small talk between people who stand together. It plays whenever they are together,
// pauses `ambientGap` seconds (a little more per conversation, so pairs do not speak in step) and starts again. It
// never counts as heard, and a clue near the agent wins the subtitle over it.
export type DialogueDef={place:string;speakers:string[];lines:string[][];trigger?:boolean;ambient?:boolean;window?:number[];broadcastZone?:string;if?:object;variants?:DialogueVariant[]};
export type DialogueData=Record<string,DialogueDef>;
type Playback={next:number;elapsed:number;playing:boolean;eligible:boolean;cycle:number;lines?:string[][]};
export type Subtitle={id:string;speaker:string;text:string;line:number;total:number;radius:number;trigger:boolean;ambient?:boolean};
export function validateDialogue(data:DialogueData,places:Record<string,SchedulePlace>,director:Director){const errors:string[]=[];for(const [id,d] of Object.entries(data)){
 if(!places[d.place])errors.push(`会話の場所がありません: ${id}`);if(!d.lines.length)errors.push(`会話が空です: ${id}`);
 for(const s of d.speakers)if(!director.npcs.some(n=>n.id===s))errors.push(`話者がありません: ${id} ${s}`);
 for(const line of [d.lines,...(d.variants??[]).map(v=>v.lines)].flat())if(line.length!==2||!d.speakers.includes(line[0])||typeof line[1]!=='string'||[...line[1]].length>30)errors.push(`字幕の話者・30文字制限: ${id}`);
 for(const v of d.variants??[])if(!v.lines.length)errors.push(`会話が空です: ${id}`);
 if(d.window&&(d.window.length!==2||d.window[0]<0||d.window[0]>=d.window[1]))errors.push(`会話の時間窓: ${id}`);
 }return errors;}
export class DialogueSystem{
 readonly heard=new Set<string>();readonly playback=new Map<string,Playback>();subtitle:Subtitle|null=null;
 /** The map script's conditions (`if`, `variants`); without a script every condition holds. */
 test:(c:object)=>boolean=()=>true;
 /** The lines a conversation plays now (its variant, chosen when it started). */
 linesOf(id:string){const d=this.data[id];return this.playback.get(id)?.lines??d.lines;}
 readonly data:DialogueData;readonly places:Record<string,SchedulePlace>;readonly director:Director;readonly clock:MissionClock;readonly rules:DialogueRules;readonly events:MissionEvents;
 constructor(data:DialogueData,places:Record<string,SchedulePlace>,director:Director,clock:MissionClock,rules:DialogueRules,events:MissionEvents){
  this.data=data;this.places=places;this.director=director;this.clock=clock;this.rules=rules;this.events=events;
  const errors=validateDialogue(data,places,director);if(errors.length)throw new Error(errors.join('\n'));
  for(const id of Object.keys(data))this.playback.set(id,{next:0,elapsed:0,playing:false,eligible:false,cycle:clock.cycle});
 }
 // A jump re-evaluates the time windows but cannot count as listening.
 seek(){this.subtitle=null;for(const p of this.playback.values()){p.next=this.clock.elapsed;p.elapsed=0;p.playing=false;p.eligible=false;p.cycle=this.clock.cycle;}}
 step(dt:number,player:Position,alert:number){this.subtitle=null;for(const n of this.director.npcs)n.talking=false;
  const audible:{id:string;distance:number;radius:number;clear:boolean}[]=[];
  for(const [id,d]of Object.entries(this.data)){const p=this.playback.get(id)!,place=this.places[d.place];
   if(p.cycle!==this.clock.cycle){p.cycle=this.clock.cycle;p.playing=false;p.next=this.clock.elapsed;p.eligible=false;}
   const speakers=d.speakers.map(s=>this.director.npcs.find(n=>n.id===s)!);
   const ready=alert<2&&(!d.if||this.test(d.if))&&(!d.window||this.clock.time>=d.window[0]&&this.clock.time<d.window[1])&&speakers.every(n=>n.active&&!n.busy&&!n.scheduleTarget&&n.state==='patrol'&&Math.abs(n.pos.y-place.y)<.3&&Math.hypot(n.pos.x-place.x,n.pos.z-place.z)<=this.rules.speakerRadius);
   // A clue cut off (a speaker taking a last step as it starts) waits `repeat` seconds before starting again; with
   // startNear it starts again as soon as both stand and the agent is near (it stood silent 90 s next to the agent).
   if(!ready||d.trigger&&this.heard.has(id)){if(p.playing)p.next=this.clock.elapsed+(this.rules.startNear&&d.trigger?0:this.rules.repeat);p.playing=false;p.eligible=false;continue;}
   const broadcast=d.broadcastZone&&zoneAt(this.director.mission.zones,player.x,player.z,floorOf(player.y))?.id===d.broadcastZone;
   const radius=place.outdoor?this.rules.outdoorRadius:this.rules.indoorRadius,hears=(n:{pos:Position})=>{const distance=Math.hypot(player.x-n.pos.x,player.z-n.pos.z);
    if(d.broadcastZone)return {distance,clear:!!broadcast};
    // With startNear a voice also carries over furniture and stair undersides lower than the walls (2.6 m line).
    const line=(h:number)=>segmentClear(this.director.boxes,{...player,y:player.y+h},{...n.pos,y:n.pos.y+h});
    return {distance,clear:Math.abs(player.y-n.pos.y)<.5&&distance<=radius&&(line(1.4)||!!this.rules.startNear&&line(2.6))};};
   // startNear (HITMAN's overheard conversations): a clue begins when the agent is within earshot, and begins again
   // from its first line if they leave before the end, so arriving in the middle never loses it.
   if(this.rules.startNear&&d.trigger){const near=hears(speakers[0]).clear;if(!p.playing&&!near)continue;if(p.playing&&!near){p.playing=false;p.eligible=false;p.next=this.clock.elapsed;continue;}}
   if(!p.playing&&this.clock.elapsed>=p.next){p.playing=true;p.elapsed=0;p.eligible=true;p.lines=d.variants?.find(v=>this.test(v.if))?.lines??d.lines;}
   if(!p.playing)continue;
   const lines=p.lines??d.lines;
   const line=Math.min(lines.length-1,Math.floor(p.elapsed/this.rules.lineSeconds)),speaker=this.director.npcs.find(n=>n.id===lines[line][0])!;speaker.talking=true;
   const {distance,clear}=hears(speaker);
   audible.push({id,distance,radius,clear});
  }
  const selected=audible.filter(a=>a.clear).sort((a,b)=>Number(!!this.data[a.id].ambient)-Number(!!this.data[b.id].ambient)||a.distance-b.distance)[0];
  for(const a of audible){const p=this.playback.get(a.id)!,d=this.data[a.id],lines=p.lines??d.lines,line=Math.min(lines.length-1,Math.floor(p.elapsed/this.rules.lineSeconds));
   if(selected?.id===a.id){const [speaker,text]=lines[line];this.subtitle={id:a.id,speaker:this.director.npcs.find(n=>n.id===speaker)!.label,text,line,total:lines.length,radius:a.radius,trigger:!!d.trigger,...d.ambient?{ambient:true}:{}};}
   else p.eligible=false;
   p.elapsed+=dt;
   if(p.elapsed>=lines.length*this.rules.lineSeconds&&d.ambient){p.playing=false;p.eligible=false;p.next=this.clock.elapsed+this.ambientPause(a.id);continue;}
   if(p.elapsed>=lines.length*this.rules.lineSeconds){if(p.eligible&&!this.heard.has(a.id)){this.heard.add(a.id);this.events.emit({type:'dialogue.heard',time:this.clock.elapsed,id:a.id});}p.playing=false;p.eligible=false;p.next=d.trigger||d.variants?this.clock.elapsed+Math.max(0,this.rules.repeat-lines.length*this.rules.lineSeconds):Infinity;}
  }
 }
 /** Seconds of silence after a piece of small talk: the rule's gap plus 0-12 s fixed per conversation. */
 ambientPause(id:string){let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))%997;return (this.rules.ambientGap??24)+h%13;}
 snapshot(){return {heard:[...this.heard],subtitle:this.subtitle,playing:[...this.playback].filter(([,p])=>p.playing).map(([id,p])=>({id,...p}))};}
}
