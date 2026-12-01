// 2026-12-01: the scenario check. The map check (checks.ts) asks "can people stand and walk here"; this one asks "does
// the story hold together": every schedule row fits, every name a scene uses exists, every flag a chance waits for is
// set by something, every clue can be heard, and a target sent somewhere by a scene can walk there in time.
// Used by `npm run scenario:check` (scripts/scenario-check.ts) and the timeline in the map lab.
import type {ChancesData,Done} from '../chances.ts';
import type {Cond,Effect,ScriptData,SceneDef} from '../engine/data-script.ts';
import {checkRoutines,expandSchedule,type ScheduleSource} from '../engine/routines.ts';
import {floorOf,type Position} from '../world.ts';
import {routeBetween,type Doc,type Probe} from './core.ts';

export type ScenarioIssue={level:'error'|'warning';area:string;text:string};
export type ScenarioInput={
 doc:Doc;schedule:ScheduleSource;script:ScriptData;chances:ChancesData;dialogue:Record<string,unknown>;
 rules:{loop:number;movementSpeed:number};probe?:Probe;
};

const walkConds=(c:Cond|undefined,f:(c:Cond)=>void)=>{if(!c)return;f(c);for(const x of [...c.all??[],...c.any??[],...(c.not?[c.not]:[])])walkConds(x,f);};
function walkEffects(list:Effect[]|undefined,f:(e:Effect)=>void,g:(c:Cond)=>void){
 for(const e of list??[]){f(e);if(e.if)walkConds(e.if,g);walkEffects(e.then,f,g);walkEffects(e.else,f,g);}
}
const doneFlags=(d:Done,out:string[]=[])=>{if(d.flag)out.push(d.flag);for(const x of d.any??[])doneFlags(x,out);return out;};
const doneKilled=(d:Done,out:Done[]=[])=>{if(d.killed)out.push(d);for(const x of d.any??[])doneKilled(x,out);return out;};

export function checkScenario(input:ScenarioInput):ScenarioIssue[]{
 const {doc,script,chances,dialogue,rules}=input,issues:ScenarioIssue[]=[];
 const add=(level:ScenarioIssue['level'],area:string,text:string)=>issues.push({level,area,text});
 const places=(doc.schedulePlaces??{}) as Record<string,Position&{label?:string}>;
 const npcIds=new Set(((doc.npcs??[]) as {id:string}[]).map(n=>n.id));
 const scenes=(script.scenes??{}) as Record<string,SceneDef>;

 // --- Schedule ---
 for(const e of checkRoutines(input.schedule,places))add('error','予定',e);
 let plans:ReturnType<typeof expandSchedule>|null=null;
 try{plans=expandSchedule(input.schedule,places,rules.loop);}catch(e){add('error','予定',String((e as Error).message));}
 for(const [id,actor] of Object.entries(plans?.actors??{})){
  if(!npcIds.has(id))add('error','予定',`予定の人物が地図にいません: ${id}`);
  if(actor.follow){if(!plans!.actors[actor.follow])add('error','予定',`付き添い先がありません: ${id} → ${actor.follow}`);continue;}
  let end=0;
  for(const row of actor.plan){
   if(row.from!==end)add('error','予定',`${id} の予定が ${end} 秒から ${row.from} 秒まで空いているか重なっています`);
   if(row.to<=row.from)add('error','予定',`${id} の ${row.from} 秒の行は終わりが始まりより前です`);
   if(!places[row.place])add('error','予定',`${id} の予定の場所がありません: ${row.place}`);
   if(row.with&&!npcIds.has(row.with))add('error','予定',`${id} の会話相手がいません: ${row.with}`);
   end=row.to;
  }
  if(end!==rules.loop)add('error','予定',`${id} の予定が一巡（${rules.loop} 秒）で終わりません（${end} 秒まで）`);
 }

 // --- Names the script uses ---
 const pointOf=(p:string|Position):Position|null=>typeof p==='string'?script.points?.[p]??places[p]??null:p;
 const flagsSet=new Set<string>([...(script.acts??[]).map(a=>a.id)]);
 // Flags the engine sets itself (2026-12-01): jobs, put-off scenes, stand-ins, minders, the VIP rules.
 for(const id of Object.keys(script.jobs??{}))for(const end of ['_started','_done','_handover','_asked'])flagsSet.add(id+end);
 for(const [id,s] of Object.entries(scenes))if(s.starts?.some(x=>x.delayIf))flagsSet.add(id+'_delayed');
 for(const f of ['stand_in','minder_missing','minder_found','vip_lockdown','vip_lockdown_end','vip_relocate','vip_hold_extended','vip_check','vip_search','search_enforcers','target_fleeing','target_escaped'])flagsSet.add(f);
 const jobs=script.jobs??{};
 const flagsRead=new Map<string,string>();
 const discovered=new Set<string>();
 const npc=(id:string|undefined,where:string)=>{if(id!==undefined&&!npcIds.has(id))add('error','台本',`${where}：人物がいません: ${id}`);};
 const cond=(where:string)=>(c:Cond)=>{
  if(c.flag)flagsRead.set(c.flag,where);if(c.noFlag)flagsRead.set(c.noFlag,where);
  if(c.is&&!script.conds?.[c.is])add('error','台本',`${where}：条件がありません: ${c.is}`);
  for(const id of [c.active,c.calm,c.busy,c.state?.npc])npc(id,where);
  if(c.scene&&!scenes[c.scene])add('error','台本',`${where}：場面がありません: ${c.scene}`);
  npc(c.down,where);
  if(c.job&&!jobs[c.job])add('error','台本',`${where}：仕事がありません: ${c.job}`);
  if(c.between&&(c.between.length!==2||c.between.some(t=>t<0||t>rules.loop)))add('error','台本',`${where}：between は一巡の中の [始まり, 終わり] 秒`);
  if(c.heard&&!(c.heard in dialogue)&&!discovered.has(c.heard))heardRead.set(c.heard,where);
 };
 const heardRead=new Map<string,string>();
 const effect=(where:string)=>(e:Effect)=>{
  for(const o of e.order?[e.order].flat():[]){npc(o.npc,where);if(!pointOf(o.to))add('error','台本',`${where}：場所がありません: ${String(o.to)}`);}
  npc(e.release,where);npc(e.act?.npc,where);npc(e.kill?.npc,where);
  if(e.flag)flagsSet.add(e.flag);
  if(e.discover)discovered.add(e.discover);
  if(typeof e.dark==='string'&&!script.darkness?.[e.dark])add('error','台本',`${where}：暗さの設定がありません: ${e.dark}`);
  if(e.start&&!scenes[e.start.scene])add('error','台本',`${where}：場面がありません: ${e.start.scene}`);
  if(e.crowd&&!pointOf(e.crowd.look))add('error','台本',`${where}：場所がありません: ${String(e.crowd.look)}`);
  if(e.reopen&&!(script.acts??[]).some(a=>a.id===e.reopen))add('error','台本',`${where}：reopen の長押しの場所がありません: ${e.reopen}`);
 };
 const effects=(list:Effect[]|undefined,where:string)=>walkEffects(list,effect(where),cond(where));
 for(const [name,c] of Object.entries(script.conds??{}))walkConds(c,cond(`条件 ${name}`));
 walkConds(script.stopScenesIf,cond('場面の中止'));
 for(const [id,list] of Object.entries(script.heard??{})){
  effects(list,`聞いた時 ${id}`);
  if(!(id in dialogue)&&!discovered.has(id))add('warning','台本',`聞いた時 ${id}：その会話がありません（誰も話さない）`);
 }
 for(const [id,h] of Object.entries(script.holds??{})){
  if(!(script.acts??[]).some(a=>a.id===id))add('error','台本',`長押し ${id}：acts にその場所がありません`);
  for(const b of h.blocked??[])walkConds(b.if,cond(`長押し ${id}`));
  effects(h.done,`長押し ${id}`);
 }
 for(const [id,s] of Object.entries(scenes)){
  if(!s.stages.length)add('error','台本',`場面 ${id}：段階がありません`);
  for(const st of s.starts??[]){
   if(st.every===undefined&&st.once===undefined)add('error','台本',`場面 ${id}：始まりに every か once が要ります`);
   for(const t of st.every??(st.once!==undefined?[st.once]:[]))if(t<0||t>=rules.loop)add('error','台本',`場面 ${id}：${t} 秒は一巡（${rules.loop} 秒）の外です`);
   walkConds(st.if,cond(`場面 ${id}`));walkConds(st.blockedIf,cond(`場面 ${id}`));effects(st.onBlocked,`場面 ${id}`);
   walkConds(st.delayIf,cond(`場面 ${id}`));effects(st.onDelayed,`場面 ${id}`);
  }
  s.stages.forEach((st,i)=>{
   const where=`場面 ${id} の段階 ${i}`;
   effects(st.enter,where);for(const x of st.stop??[]){walkConds(x.if,cond(where));effects(x.then,where);}
   npc(st.next?.arrived,where);
   if(i<s.stages.length-1&&!st.next)add('warning','台本',`${where}：next がないので先へ進みません`);
  });
 }
 for(const [id,d] of Object.entries(script.display??{})){
  if(!chances[id])add('warning','台本',`表示 ${id}：そのチャンスがありません`);
  if(d.nextOf&&!scenes[d.nextOf]?.starts?.some(s=>s.every))add('error','台本',`表示 ${id}：nextOf ${d.nextOf} に every の始まりがありません`);
  for(const s of d.steps??[])walkConds(s.if,cond(`表示 ${id}`));walkConds(d.noWaitIf,cond(`表示 ${id}`));
 }
 for(const d of script.darkWhile??[])walkConds(d.if,cond('暗さ'));
 npc(script.vip?.target,'要人');npc(script.vip?.escort,'要人');for(const id of script.watch??[])npc(id,'見張り');
 for(const id of script.vip?.formation?.guards??[])npc(id,'要人の隊形');
 if(script.vip?.formation&&!script.vip.formation.offsets.length)add('error','台本','要人の隊形：offsets が空です');
 for(const w of script.vip?.waits??[])if(!places[w.place])add('error','台本',`要人の待ち場所：予定の場所がありません: ${w.place}`);
 for(const pl of script.vip?.formation?.during??[])if(!places[pl])add('error','台本',`要人の隊形の during：予定の場所がありません: ${pl}`);
 for(const m of script.minders??[]){npc(m.who,'見守り');npc(m.of,'見守り');}
 for(const [id,list] of Object.entries(script.standIns??{})){npc(id,'代役');for(const s of list)npc(s,`代役 ${id}`);}
 for(const [id,j] of Object.entries(jobs)){
  const where=`仕事 ${id}`;
  if(!j.by.length)add('error','台本',`${where}：by に人がいません`);
  for(const n of j.by)npc(n,where);
  if(!pointOf(j.to))add('error','台本',`${where}：場所がありません: ${String(j.to)}`);
  if(!(j.seconds>0))add('error','台本',`${where}：seconds は0より大きく`);
  walkConds(j.when as Cond,cond(where));effects(j.done as Effect[],where);
 }
 // HD21 (2026-12-01): an outfit's blend-in spots and the acts it may do in view.
 for(const [id,outfits] of Object.entries(script.duties?.acts??{})){
  if(!(script.acts??[]).some(a=>a.id===id))add('error','台本',`職務の行為 ${id}：acts にその場所がありません`);
  else if(!(script.tampering??[]).includes(id))add('warning','台本',`職務の行為 ${id}：tampering にないので、どの服でも怪しまれません`);
  if(!outfits.length)add('error','台本',`職務の行為 ${id}：服装がありません`);
 }
 const blendIds=new Set<string>();
 for(const b of script.duties?.blend??[]){
  if(blendIds.has(b.id))add('error','台本',`溶け込み場所 ${b.id}：id が重なっています`);blendIds.add(b.id);
  if(!b.disguises.length)add('error','台本',`溶け込み場所 ${b.id}：服装がありません`);
 }
 // Conversations that depend on the script's conditions (dialogue `if` and `variants`).
 for(const [id,d] of Object.entries(dialogue as Record<string,{if?:Cond;variants?:{if:Cond}[]}>)){
  walkConds(d.if,cond(`会話 ${id}`));for(const v of d.variants??[])walkConds(v.if,cond(`会話 ${id}`));
 }
 for(const [h,where] of heardRead)if(!(h in dialogue)&&!discovered.has(h))add('warning','台本',`${where}：会話 ${h} がありません（誰も話さない）`);
 for(const [flag,where] of flagsRead)if(!flagsSet.has(flag))add('warning','台本',`${where}：フラグ ${flag} を立てるものがありません`);

 // --- Chances ---
 const placeNames=new Set((script.placeNames??[]).map(p=>p.id));
 for(const [id,c] of Object.entries(chances)){
  npc(c.target,`チャンス ${id}`);
  if(!(c.trigger.heard in dialogue)&&!discovered.has(c.trigger.heard))add('error','チャンス',`${id}：手がかり ${c.trigger.heard} を聞く方法がありません`);
  c.steps.forEach((s,i)=>{
   for(const f of doneFlags(s.done))if(!flagsSet.has(f))add('error','チャンス',`${id} の手順 ${i+1}：フラグ ${f} を立てるものがありません`);
   for(const k of doneKilled(s.done)){npc(k.killed,`チャンス ${id}`);if(k.at&&!placeNames.has(k.at))add('error','チャンス',`${id} の手順 ${i+1}：場所の名前 ${k.at} が placeNames にありません`);}
  });
 }

 // --- Reach and timing (needs the walking grid) ---
 const probe=input.probe;
 if(probe){
  const spot=(p:Position)=>({x:p.x,z:p.z,floor:floorOf(p.y??0)});
  const spawn=doc.spawn as {x:number;z:number};
  for(const a of script.acts??[]){
   const r=routeBetween(doc,probe,{x:spawn.x,z:spawn.z,floor:0},spot(a.at));
   if(!r.path)add('error','到達',`長押し ${a.id}（${a.label}）に開始地点から歩いて行けません`);
  }
  for(const bl of script.duties?.blend??[]){
   const r=routeBetween(doc,probe,{x:spawn.x,z:spawn.z,floor:0},{x:bl.x,z:bl.z,floor:bl.floor});
   if(!r.path)add('error','到達',`溶け込み場所 ${bl.id}（${bl.label}）に開始地点から歩いて行けません`);
  }
  const speed=rules.movementSpeed;
  for(const [id,s] of Object.entries(scenes)){
   const first=s.stages[0]?.enter?.flatMap(e=>e.order?[e.order].flat():[])[0];
   if(!first||!plans)continue;
   const mover=first.npc,plan=plans.actors[mover]?.plan;
   for(const st of s.starts??[])for(const due of st.every??(st.once!==undefined?[st.once]:[])){
    // Where the mover is when the scene starts, by their schedule.
    const at=((due-st.lead)%rules.loop+rules.loop)%rules.loop,row=plan?.find(r=>at>=r.from&&at<r.to);
    let from=row?places[row.place]:null,t=-st.lead;
    if(!from)continue;
    for(const [i,stage] of s.stages.entries()){
     const order=stage.enter?.flatMap(e=>e.order?[e.order].flat():[]).find(o=>o.npc===mover);
     if(order){
      const to=pointOf(order.to);if(!to)break;
      const r=routeBetween(doc,probe,spot(from),spot(to));
      if(!r.path){add('error','時間',`場面 ${id}（${clock(due)}）：${mover} が段階 ${i} の場所へ歩いて行けません`);break;}
      t+=r.metres/speed;from=to;
      const late=stage.stop?.map(x=>x.if.late).find(x=>x!==undefined);
      if(stage.next?.arrived===mover&&late!==undefined&&t>late)
       add('warning','時間',`場面 ${id}（${clock(due)}）：${mover} が段階 ${i} に着くのは予定より ${Math.round(t-late)} 秒遅れます（歩いて ${Math.round(t+st.lead)} 秒、間に合うのは ${st.lead+late} 秒まで）`);
     }
     if(stage.next?.due!==undefined)t=Math.max(t,stage.next.due);
     if(stage.next?.seconds!==undefined)t+=stage.next.seconds;
     if(!stage.next)break;
    }
   }
  }
 }
 return issues;
}
const clock=(s:number)=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
