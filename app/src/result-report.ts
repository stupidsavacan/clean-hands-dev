// 2026-12-01 (ROADMAP2 10-05 10-13 11-13, UI lab only): the result screen's breakdown, made from what the mission
// already records — score.ts's counts and the mission events (events.ts). For every score line: why it counted, when
// it first happened and how to avoid it; the ghost conditions one by one; the run as a short timeline; and, on a
// failure, what led to it and what to try next. The game's result screen (engine/game.ts endMission) is unchanged.
import {computeResult,type Scoring,type MissionResult} from './score.ts';
import type {MissionEvent} from './events.ts';
import type {FailReason} from './mission.ts';

export const clockText=(s:number)=>{const t=Math.max(0,Math.round(s));return `${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;};

// Why each score line counts and what avoids it (keys are scoring.json's events).
export const SCORE_WHY:Record<string,{why:string;avoid:string}>={
 spotted:{why:'怪しい行動を見られた人1人ごと',avoid:'違法な行動は人の視線が切れてから。立入禁止の場所では服を合わせる'},
 ko_found:{why:'気絶させた人が見つかった',avoid:'気絶させたら箱やロッカーに隠す'},
 body_found:{why:'死体が見つかった（事故に見える死は数えない）',avoid:'死体は隠すか、事故に見える方法を使う'},
 loud_shot_once:{why:'消音でない銃を撃った（何発でも1回）',avoid:'消音ピストルを使うか、撃たずに済ませる'},
 combat:{why:'撃ち合いになった',avoid:'見つかったら視界を切って離れ、着替える'},
 guard_kill:{why:'ターゲット以外の警備を排除した',avoid:'警備は気絶させて隠す'},
 civilian_kill:{why:'ターゲット以外の人を排除した',avoid:'ターゲット以外は気絶させる'},
 recording_left:{why:'監視カメラの記録が残ったまま出た',avoid:'警備室の録画機で記録を消すか、壊す'},
 accident_kill:{why:'ターゲットを事故に見せかけた',avoid:''},
 chance_complete:{why:'チャンスを最後までやり遂げた',avoid:''},
};

// Failure: the cause in one line, and what to try next time.
export const FAIL_NEXT:Record<FailReason,string[]>={
 caught:['見つかったら走って視界を切る。疑いのメーターが下がるまで物陰で待つ','着替えると、見つかった服の疑いは残らない'],
 killed:['撃ち合いは長引かせない。視界を切れば潜入に戻れる','警備の多い場所で銃を構えない'],
 target_escaped:['騒ぎ（悲鳴・銃声・見つかった死体）でターゲットは避難する','警戒度が上がる前に済ませるか、騒ぎを起こさない'],
};

export type ResultEntry={time:number;text:string;tone:'good'|'bad'|'note'};
export type ReportLine={label:string;count:string;points:number|string;cls?:string;note?:string};
export type ResultReport={
 result:MissionResult;
 lines:ReportLine[];
 ghost:{label:string;ok:boolean;note:string}[];
 timeline:ResultEntry[];
 cause?:{title:string;text:string;lead:string[];next:string[]};
};

/** Who an event names, for the words ("警備（入口）"). The crowd's people come as "crowd:<id>". */
export type Namer=(id:string)=>string|undefined;

const describe=(e:MissionEvent,name:Namer):ResultEntry|null=>{
 const who=e.id?.startsWith('crowd:')?'客':e.id?name(e.id)??e.id:'';
 switch(e.type){
  case 'player.spotted':return {time:e.time,text:`${who}に見られた`,tone:'bad'};
  case 'body.found':return e.judgement==='accident'?null:{time:e.time,text:`${who}が${e.life==='unconscious'?'気絶した状態で':'死体で'}見つかった`,tone:'bad'};
  case 'npc.killed':return {time:e.time,text:`${who}を${e.judgement==='accident'?'事故に見せかけて':''}排除した`,tone:e.judgement==='accident'?'good':'note'};
  case 'kill.rejudged':return e.judgement==='accident'?{time:e.time,text:`${who}の死は事故と判断された`,tone:'good'}:null;
  case 'shot.fired':return e.method==='loud'?{time:e.time,text:'銃声が響いた',tone:'bad'}:null;
  case 'combat.started':return {time:e.time,text:'撃ち合いになった',tone:'bad'};
  case 'combat.ended':return {time:e.time,text:'撃ち合いから離れた',tone:'note'};
  case 'camera.recorded':return {time:e.time,text:'監視カメラに映った',tone:'bad'};
  case 'camera.cleared':return {time:e.time,text:'カメラの記録を消した',tone:'good'};
  case 'chance.updated':return e.reason==='complete'?{time:e.time,text:`チャンス「${who}」を達成した`,tone:'good'}:null;
  case 'dialogue.heard':return null;
  case 'mission.escape':return {time:e.time,text:'ターゲットを全員排除した',tone:'good'};
  case 'mission.exit':return {time:e.time,text:'脱出した',tone:'good'};
  case 'target.escaped':return {time:e.time,text:`${who||'ターゲット'}が避難した`,tone:'bad'};
  default:return null;
 }
};

/** The score key a timeline event counts towards (for "first at" in each line). */
const scoreKey=(e:MissionEvent):string|undefined=>e.type==='player.spotted'?'spotted':e.type==='body.found'?(e.life==='unconscious'?'ko_found':e.judgement==='murder'?'body_found':undefined)
 :e.type==='shot.fired'&&e.method==='loud'?'loud_shot_once':e.type==='combat.started'?'combat':e.type==='camera.recorded'?'recording_left':e.type==='chance.updated'&&e.reason==='complete'?'chance_complete':undefined;

export function buildReport(o:{scoring:Scoring;counts:ReadonlyMap<string,number>;seconds:number;success:boolean;reason?:FailReason;
 events:readonly MissionEvent[];name:Namer;failText?:{title:string;text:string}}):ResultReport{
 const r=computeResult(o.scoring,o.counts,o.seconds,o.success);
 const first=new Map<string,number>();for(const e of o.events){const k=scoreKey(e);if(k&&!first.has(k))first.set(k,e.time);}
 const note=(key:string)=>{const w=SCORE_WHY[key];if(!w)return '';const at=first.get(key);return [w.why,at!==undefined?`最初は ${clockText(at)}`:'',w.avoid?`次は：${w.avoid}`:''].filter(Boolean).join(' · ');};
 const lines:ReportLine[]=[{label:'基本点',count:'',points:o.scoring.base,cls:'base',note:'ミッションを始めた時の点'},
  ...r.lines.filter(l=>l.count).map(l=>({label:l.label,count:l.key==='loud_shot_once'?'あり':String(l.count),points:l.points,note:note(l.key)})),
  ...(o.success?[{label:`時間ボーナス（${Math.round(o.scoring.timeBonus.under/60)}分未満）`,count:'',points:r.timeBonus||'—',note:r.timeBonus?`${clockText(o.seconds)}で終えた`:`${clockText(o.seconds)}かかった。${clockText(o.scoring.timeBonus.under)}より前に出ると付く`}]:[]),
  {label:'合計',count:'',points:o.success?r.total:'—',cls:'total',note:o.success?`ランク ${r.rank}（${[...o.scoring.ranks].sort((a,b)=>b.min-a.min).map(x=>`${x.rank} ${x.min.toLocaleString()}点以上`).join(' · ')}）`:'失敗したミッションは点にならない'}];
 const label=(k:string)=>r.lines.find(l=>l.key===k)?.label??k;
 const ghost=o.scoring.ghost.map(k=>{const n=o.counts.get(k)??0,at=first.get(k);return {label:`${label(k)}：なし`,ok:!n,note:n?`${n}件${at!==undefined?` · 最初は ${clockText(at)}`:''}`:'満たした'};});
 const timeline=o.events.map(e=>describe(e,o.name)).filter((x):x is ResultEntry=>!!x)
  // The same words at the same second are one entry (a crowd's people seeing the agent at once).
  .filter((x,i,a)=>!a.slice(0,i).some(y=>y.text===x.text&&Math.abs(y.time-x.time)<1));
 let cause:ResultReport['cause'];
 if(!o.success&&o.reason){
  const ft=o.failText??{title:'失敗',text:''},end=o.events.find(e=>e.type==='mission.failed')?.time??o.seconds;
  // What led to it: the last bad things in the minute before the end.
  const lead=timeline.filter(t=>t.tone==='bad'&&t.time<=end&&t.time>=end-60).slice(-3).map(t=>`${clockText(t.time)} ${t.text}`);
  cause={title:ft.title,text:ft.text,lead:lead.length?lead:['直前に記録された出来事はない'],next:FAIL_NEXT[o.reason]};
  timeline.push({time:end,text:ft.title.replace(/。$/,''),tone:'bad'});
 }
 return {result:r,lines,ghost,timeline,cause};
}
