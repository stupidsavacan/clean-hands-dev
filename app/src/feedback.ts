// 2026-12-01 (ROADMAP2 11-19 13-11 13-08, UI lab only): one table for what the player hears and sees when an action
// starts, progresses, ends, is refused, and when the situation changes — so every action answers the same way, and
// footsteps sound like the floor they are on. Sounds are synthesised with Web Audio (no new audio files: new voice
// and sound assets wait on a decision); the game's only sound today is the crowd's scream (engine/game.ts).
// Settings (settings.ts) scale the volume and turn the camera shake off.
export type SoundPart=
 {kind:'tone';freq:number;to?:number;at?:number;dur:number;wave?:OscillatorType;gain:number}|
 {kind:'noise';at?:number;dur:number;filter:BiquadFilterType;freq:number;q?:number;gain:number};
export type Visual='pulse'|'tick'|'confirm'|'deny'|'alert'|'pickup'|'intel'|'step';
export type Cue={label:string;when:string;sound:SoundPart[];visual:Visual;shake?:number};

export const CUES:Record<string,Cue>={
 prompt:{label:'操作が出る',when:'近くで操作できるようになった',sound:[{kind:'tone',freq:880,dur:.05,wave:'sine',gain:.12}],visual:'pulse'},
 holdStart:{label:'長押しを始める',when:'E などを押し始めた',sound:[{kind:'tone',freq:520,to:600,dur:.08,wave:'triangle',gain:.14}],visual:'tick'},
 holdDone:{label:'長押しが終わる',when:'操作をやり遂げた',sound:[{kind:'tone',freq:660,dur:.06,wave:'triangle',gain:.16},{kind:'tone',freq:990,at:.06,dur:.1,wave:'triangle',gain:.14}],visual:'confirm'},
 holdCancel:{label:'長押しをやめる',when:'途中で離した・邪魔された',sound:[{kind:'tone',freq:520,to:380,dur:.12,wave:'triangle',gain:.12}],visual:'deny'},
 blocked:{label:'できない',when:'鍵・服・道具が足りない',sound:[{kind:'tone',freq:180,dur:.09,wave:'square',gain:.07},{kind:'tone',freq:150,at:.1,dur:.09,wave:'square',gain:.07}],visual:'deny',shake:.15},
 pickup:{label:'拾う',when:'持ち物を手に入れた',sound:[{kind:'noise',dur:.06,filter:'bandpass',freq:2400,q:2,gain:.25},{kind:'tone',freq:740,at:.04,dur:.07,wave:'sine',gain:.1}],visual:'pickup'},
 equip:{label:'持ち替える',when:'持ち物の列で選んだ',sound:[{kind:'noise',dur:.05,filter:'highpass',freq:3000,gain:.15}],visual:'tick'},
 suspicion:{label:'疑われ始める',when:'誰かのメーターが上がり始めた',sound:[{kind:'tone',freq:300,to:340,dur:.25,wave:'sine',gain:.08}],visual:'alert'},
 spotted:{label:'見つかった',when:'見つかった（減点）',sound:[{kind:'tone',freq:440,dur:.12,wave:'sawtooth',gain:.09},{kind:'tone',freq:330,at:.12,dur:.2,wave:'sawtooth',gain:.09}],visual:'alert',shake:.25},
 intel:{label:'手がかり',when:'Intel が増えた',sound:[{kind:'tone',freq:784,dur:.07,wave:'sine',gain:.12},{kind:'tone',freq:1175,at:.08,dur:.12,wave:'sine',gain:.1}],visual:'intel'},
 chanceStep:{label:'チャンスが進む',when:'チャンスの段階が進んだ',sound:[{kind:'tone',freq:587,dur:.08,wave:'triangle',gain:.13},{kind:'tone',freq:880,at:.09,dur:.14,wave:'triangle',gain:.12}],visual:'confirm'},
 objective:{label:'目標を達成',when:'ターゲットを排除した・脱出できる',sound:[{kind:'tone',freq:523,dur:.12,wave:'triangle',gain:.13},{kind:'tone',freq:784,at:.12,dur:.12,wave:'triangle',gain:.13},{kind:'tone',freq:1047,at:.24,dur:.22,wave:'triangle',gain:.12}],visual:'confirm'},
};

// Footsteps by the floor kinds the club's look already names (club-look.json floors: base, line, step, KIND, ...).
export const FOOTSTEPS:Record<string,{label:string;sound:SoundPart[]}>={
 slab:{label:'コンクリート',sound:[{kind:'noise',dur:.07,filter:'lowpass',freq:900,gain:.35}]},
 speckle:{label:'石の床',sound:[{kind:'noise',dur:.06,filter:'bandpass',freq:1400,q:1.2,gain:.3}]},
 tile:{label:'タイル',sound:[{kind:'noise',dur:.05,filter:'highpass',freq:1800,gain:.22},{kind:'tone',freq:1900,dur:.03,wave:'sine',gain:.03}]},
 plank:{label:'板張り',sound:[{kind:'noise',dur:.08,filter:'bandpass',freq:500,q:1.5,gain:.4},{kind:'tone',freq:140,dur:.06,wave:'sine',gain:.08}]},
 carpet:{label:'じゅうたん',sound:[{kind:'noise',dur:.09,filter:'lowpass',freq:380,gain:.25}]},
 grate:{label:'鉄の足場',sound:[{kind:'noise',dur:.06,filter:'bandpass',freq:2600,q:3,gain:.25},{kind:'tone',freq:420,dur:.12,wave:'triangle',gain:.05}]},
};
/** The footstep for a room by its label (club-look.json floors), or concrete when the look does not name the room. */
export function footstepFor(floors:Record<string,unknown>,room:string){const f=floors[room];const kind=Array.isArray(f)?String(f[3]):'slab';return FOOTSTEPS[kind]?kind:'slab';}

/** The length of a cue in seconds. */
export const cueSeconds=(parts:SoundPart[])=>Math.max(...parts.map(p=>(p.at??0)+p.dur));

/** Plays (or renders, with an OfflineAudioContext) a cue at `when`, scaled by volume (0..1). */
export function playParts(ctx:BaseAudioContext,parts:SoundPart[],volume:number,when=ctx.currentTime){
 if(volume<=0)return;
 for(const p of parts){const t=when+(p.at??0),g=ctx.createGain();g.connect(ctx.destination);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(p.gain*volume,t+Math.min(.01,p.dur/4));g.gain.exponentialRampToValueAtTime(.0001,t+p.dur);
  if(p.kind==='tone'){const o=ctx.createOscillator();o.type=p.wave??'sine';o.frequency.setValueAtTime(p.freq,t);if(p.to)o.frequency.linearRampToValueAtTime(p.to,t+p.dur);o.connect(g);o.start(t);o.stop(t+p.dur+.02);}
  else{const n=Math.ceil(ctx.sampleRate*p.dur),buf=ctx.createBuffer(1,n,ctx.sampleRate),d=buf.getChannelData(0);let seed=p.freq|0||7;
   for(let i=0;i<n;i++){seed=(seed*16807)%2147483647;d[i]=seed/1073741823.5-1;}
   const src=ctx.createBufferSource(),f=ctx.createBiquadFilter();src.buffer=buf;f.type=p.filter;f.frequency.value=p.freq;if(p.q)f.Q.value=p.q;src.connect(f);f.connect(g);src.start(t);}
 }
}
/** Settings → the volume a cue plays at (全体の音量 × 効果音, both in %). */
export const cueVolume=(s:{volume?:unknown;effects?:unknown})=>Math.max(0,Math.min(1,(Number(s.volume??80)/100)*(Number(s.effects??100)/100)));
