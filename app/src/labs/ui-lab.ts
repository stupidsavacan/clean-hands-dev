import {runFlashPreview} from './flash-ui-preview';
// UI Lab (2026-11-06): the HITMAN-style planning screen, pause menu, result (menus.ts) and in-game HUD with the
// inventory strip (hud-hitman.ts, moved out of the game 2026-11-07) on their own, at the PC and
// iPad (9th gen, landscape) sizes, with automatic checks. The game keeps its earlier screens until every check here passes
// and the screens are judged finished; then the game switches to menus.ts.
// The page shows itself in iframes of exact sizes (?embed=plan|pause|result), so the media queries are the real ones.
import '../style.css';
import {PlanScreen,PauseMenu,ResultScreen,type PlanMission} from '../menus';
import {cleanLoadout,loadoutGuns,GUN_LIMIT,type Loadout} from '../loadout';
import club from '../data/club-mission.json';
import clubMap from '../data/club-map.json';
import {HitmanHud,type HudState} from '../hud-hitman';
import {resolvePrompts,lockedDoorReason,type ActionCandidate} from '../action-prompts';
import {PromptPanel,keyCap} from '../prompt-panel';
import stage3 from '../data/club-stage3.json';
import scoring from '../data/scoring.json';
import clubChances from '../data/club-chances.json';
import {MissionEvents,type MissionEvent} from '../events';
import {ScoreLedger,type Scoring} from '../score';
import {FAIL_TEXT,type FailReason} from '../mission';
import {buildReport,clockText} from '../result-report';
import {intelSources,IntelLedger} from '../intel';
import {Chances,type ChancesData} from '../chances';
import clubDialogue from '../data/club-dialogue.json';
import {IntelPanel,SettingsPanel,type IntelInfo} from '../menus';
import {CUES,FOOTSTEPS,playParts,cueSeconds,cueVolume,footstepFor,type SoundPart} from '../feedback';
import clubLook from '../data/club-look.json';
import {loadSettings,saveSettings,cleanSettings,defaultSettings,SETTING_DEFS,settingText} from '../settings';

const mission={...club,toolPickupEnabled:true,layout:{rooms:clubMap.rooms,spawn:clubMap.spawn}} as unknown as PlanMission;
const SIZES:{id:string;label:string;w:number;h:number}[]=[{id:'pc',label:'PC 1280×720',w:1280,h:720},{id:'ipad',label:'iPad 横 1080×810',w:1080,h:810},{id:'laptop',label:'PC 1366×768',w:1366,h:768},{id:'fullhd',label:'PC 1920×1080',w:1920,h:1080}];
const SCREENS:{id:string;label:string}[]=[{id:'plan',label:'作戦準備'},{id:'pause',label:'一時停止'},{id:'result',label:'結果'},{id:'hud',label:'ゲーム中の HUD'},{id:'prompt',label:'操作の案内'},{id:'intel',label:'Intel（手がかり）'},{id:'feedback',label:'操作の手応え（音と画面）'},{id:'flash',label:'閃光の表現（未反映）'}];
type Check={name:string;ok:boolean;detail:string};
const params=new URLSearchParams(location.search),embed=params.get('embed');
const app=document.querySelector<HTMLDivElement>('#app')!;

// ---- One screen, full size ----
function runEmbed(screen:string){
 document.title='UI ラボ · '+screen;
 const toast=(t:string)=>{const el=document.createElement('div');el.className='lab-toast';el.textContent=t;document.body.append(el);setTimeout(()=>el.remove(),1600);};
 const style=document.createElement('style');style.textContent=`#app{position:relative;background:#20262b url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Cpath d='M0 40L40 0' stroke='%23ffffff10'/%3E%3C/svg%3E")}
.lab-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);padding:8px 16px;background:var(--paper);color:var(--ink);font-size:13px;z-index:9}`;document.head.append(style);
 const post=(data:object)=>parent!==window&&parent.postMessage({source:'ui-lab',screen,...data},'*');
 let checks:()=>Check[]|Promise<Check[]>=()=>[];
 if(params.get('touch'))document.body.classList.add('touch-enabled');
 if(screen==='flash'){checks=runFlashPreview(app,params);}
 else if(screen==='hud'){checks=runHud();}
 else if(screen==='prompt'){checks=runPrompt();}
 else if(screen==='intel'){checks=runIntel(toast);}
 else if(screen==='feedback'){checks=runFeedback();}
 else if(screen==='plan'){
  const plan=new PlanScreen(app,mission,{eyebrow:'クラブ · 準備',agent:()=>'47'});
  plan.onLook=()=>toast('ゲームでは姿を変える画面が開く');plan.onStart=l=>{toast('作戦開始：'+describe(l));post({started:l});};
  const report=()=>post({loadout:plan.plan});const render=plan.render.bind(plan);plan.render=()=>{render();report();};
  // ?gun=<id>&at=<pickup>&open=<slot> starts from that state (for screenshots and for looking at one case).
  plan.open(params.get('gun')?{tools:['coin','poison_lethal'],pistol:params.get('gun'),start:'S1',pickup:params.get('at')??''}:null);
  const first=params.get('open');if(first){plan.slot=first;plan.render();}
  checks=()=>planChecks(plan);
 }else if(screen==='pause'){checks=runPause(toast);
 }else{
  const res=new ResultScreen(app,[{id:'prep',label:'準備画面へ',run:()=>toast('準備画面へ')},{id:'retry',label:'同じ準備でもう一度 · R',run:()=>toast('もう一度')}]);
  const id=params.get('state')??'success';res.open(resultInfo(id));
  if(params.get('page'))res.showPage(params.get('page')!);
  const nav=document.createElement('nav');nav.id='res-states';nav.innerHTML=Object.entries(RESULT_RUNS).map(([k,v])=>`<a href="?embed=result&state=${k}${params.get('touch')?'&touch=1':''}" class="${k===id?'on':''}">${v.label}</a>`).join('');app.append(nav);
  const st=document.createElement('style');st.textContent=`#res-states{position:absolute;top:8px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:60}#res-states a{font-size:12px;color:var(--paper);background:rgba(11,15,18,.7);padding:5px 10px;text-decoration:none;border:1px solid var(--faint)}#res-states a.on{border-color:var(--red)}`;document.head.append(st);
  // Every run's every page must fit at this size.
  checks=()=>{const out:Check[]=[];for(const k of Object.keys(RESULT_RUNS)){res.open(resultInfo(k));const pages=[...res.root.querySelectorAll<HTMLButtonElement>('[data-tab]')].map(b=>b.dataset.tab!);
    for(const page of pages.length?pages:['score']){res.showPage(page);out.push(...common(res.root.querySelector('section')!).map(c=>({...c,name:`${RESULT_RUNS[k].label}・${page}：${c.name}`})));}
    const info=resultInfo(k);
    out.push({name:`${RESULT_RUNS[k].label}：減点の行には理由と次の手がある`,ok:info.lines.filter(l=>typeof l.points==='number'&&l.points<0).every(l=>/次は/.test(l.note??'')),detail:info.lines.map(l=>`${l.label} ${l.points}`).join(' / ')});
    if(k!=='success'&&k!=='ghost')out.push({name:`${RESULT_RUNS[k].label}：失敗の原因・直前の出来事・次の手が出る`,ok:!!info.cause&&info.cause.lead.length>0&&info.cause.next.length>0,detail:info.cause?.lead.join(' / ')??'なし'});}
   res.open(resultInfo(id));return out;};
 }
 addEventListener('message',e=>{if(e.data?.source==='ui-lab-shell'&&e.data.run)void Promise.resolve(checks()).then(c=>post({checks:c}));});
 post({ready:true});
}
function describe(l:Loadout){const g=loadoutGuns(l)[0],gun=g?mission.pistols.find(p=>p.id===g.id)?.label:'';const at=g&&g.at!=='carried'?mission.pickups?.find(p=>p.id===g.at)?.label:'';
 return [...l.tools.map(id=>{
  const label=mission.tools.find(t=>t.id===id)?.label??id;
  const at=l.toolPickup?.tool===id?mission.pickups?.find(p=>p.id===l.toolPickup?.at):undefined;
  return at?label+'（'+at.label+'）':label;
 }),...(gun?[`${gun}（${at||'身につける'}）`]:[])].join('、')||'道具なし';}

// Result runs (10-05 10-13 11-13): mission events in the club's ids, counted by the game's own ScoreLedger and
// computeResult (score.ts), then explained by result-report.ts.
const npcLabel=(id:string)=>(clubMap.npcs as {id:string;label:string}[]).find(n=>n.id===id)?.label??(clubChances as Record<string,{title:string}>)[id]?.title;
const RESULT_RUNS:Record<string,{label:string;seconds:number;reason?:FailReason;events:Omit<MissionEvent,'time'>[];times:number[]}>={
 success:{label:'成功',seconds:1490,times:[260,262,610,742,742,1100,1490],events:[{type:'player.spotted',id:'gate_watch'},{type:'player.spotted',id:'patrol'},{type:'camera.recorded'},{type:'npc.killed',id:'investor',judgement:'accident'},{type:'chance.updated',id:'drop',reason:'complete'},{type:'mission.escape'},{type:'mission.exit',id:'E1'}]},
 ghost:{label:'ゴースト',seconds:1980,times:[742,742,742,1980],events:[{type:'npc.killed',id:'investor',judgement:'accident'},{type:'chance.updated',id:'drop',reason:'complete'},{type:'mission.escape'},{type:'mission.exit',id:'E2'}]},
 caught:{label:'失敗（捕まった）',seconds:534,reason:'caught',times:[480,483,501,505,534],events:[{type:'player.spotted',id:'back_patrol'},{type:'body.found',id:'chef',life:'unconscious'},{type:'player.spotted',id:'escort'},{type:'shot.fired',method:'loud'},{type:'mission.failed',reason:'caught'}]},
 escaped:{label:'失敗（逃げられた）',seconds:830,reason:'target_escaped',times:[790,795,800,830,830],events:[{type:'npc.killed',id:'bartender_1',judgement:'murder'},{type:'body.found',id:'bartender_1',life:'dead',judgement:'murder'},{type:'combat.started'},{type:'target.escaped',id:'investor'},{type:'mission.failed',reason:'target_escaped'}]},
};
function resultInfo(id:string){
 const run=RESULT_RUNS[id]??RESULT_RUNS.success,bus=new MissionEvents();
 const ledger=new ScoreLedger(bus,who=>{const n=(clubMap.npcs as {id:string;role:string;target?:boolean}[]).find(x=>x.id===who);return n&&{role:n.role,target:!!n.target};});
 run.events.forEach((e,i)=>bus.emit({...e,time:run.times[i]} as MissionEvent));
 const rep=buildReport({scoring:scoring as Scoring,counts:ledger.counts,seconds:run.seconds,success:!run.reason,reason:run.reason,events:bus.recent,name:npcLabel,failText:run.reason?FAIL_TEXT[run.reason]:undefined});
 const r=rep.result,ok=!run.reason;
 return {eyebrow:ok?'MISSION COMPLETE':'MISSION FAILED',title:ok?(r.ghost?'ゴースト。誰にも気づかれなかった。':r.rank==='A'?'静かに終わらせた。':r.rank==='B'?'痕跡は残った。':'騒ぎの中を抜けた。'):rep.cause!.title,rank:r.rank,
  text:ok?`脱出した。ミッション時間 ${clockText(run.seconds)}。${r.ghost?'ゴーストの条件をすべて満たした。':`ゴースト不成立：${r.ghostBrokenBy.map(k=>r.lines.find(l=>l.key===k)?.label??k).join('、')}。`}`:`${rep.cause!.text.replaceAll('{場所}','クラブ')}（${clockText(run.seconds)}）`,
  lines:rep.lines,stats:[['ターゲット',`投資家：${run.events.some(e=>e.type==='npc.killed'&&e.id==='investor')?'事故死':'生存'}`],['チャンス',ok?'ドロップのボタン 達成':'発見なし'],['監視カメラ',ledger.count('recording_left')?'記録が残った':'記録なし'],['撃ち合い',ledger.count('combat')?'1回':'なし'],['持ち込み','コイン、毒、消音ピストル（喫煙所の植え込み）']] as [string,string][],
  ghost:rep.ghost,timeline:rep.timeline.map(t=>({...t,time:clockText(t.time)})),cause:rep.cause&&{...rep.cause,text:rep.cause.text.replaceAll('{場所}','クラブ')}};}

// The checks every screen must pass.
function common(sheet:HTMLElement):Check[]{const out:Check[]=[],vw=innerWidth,vh=innerHeight,r=sheet.getBoundingClientRect();
 out.push({name:'横にはみ出さない',ok:r.left>=0&&r.right<=vw+.5&&sheet.scrollWidth<=sheet.clientWidth+1&&document.documentElement.scrollWidth<=vw,detail:`幅 ${Math.round(r.width)} / 画面 ${vw}`});
 out.push({name:'縦に収まる（スクロールなし）',ok:sheet.scrollHeight<=sheet.clientHeight+1&&r.bottom<=vh+.5,detail:`高さ ${Math.round(sheet.scrollHeight)} / 表示 ${Math.round(sheet.clientHeight)} · 画面 ${vh}`});
 const small=[...sheet.querySelectorAll<HTMLButtonElement>('button')].filter(b=>b.offsetParent).filter(b=>{const q=b.getBoundingClientRect();return q.height<44||q.width<44;});
 out.push({name:'ボタンは指で押せる大きさ（44px 以上）',ok:!small.length,detail:small.length?small.map(b=>`「${b.textContent?.trim().slice(0,10)}」${Math.round(b.getBoundingClientRect().height)}px`).join('、'):'すべて 44px 以上'});
 const clipped=[...sheet.querySelectorAll<HTMLElement>('b,i,small,span,h2,dd,th,td')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline');
 out.push({name:'文字が枠からはみ出さない',ok:!clipped.length,detail:clipped.length?clipped.slice(0,4).map(e=>`「${e.textContent?.slice(0,12)}」`).join('、'):'なし'});
 return out;}

function planChecks(plan:PlanScreen):Check[]{
 const out:Check[]=[],go=plan.root.querySelector<HTMLButtonElement>('.hm-go')!,sheet=plan.root.querySelector<HTMLElement>('section')!;
 const click=(sel:string)=>{const b=plan.root.querySelector<HTMLButtonElement>(sel);if(b&&!b.disabled)b.click();return !!b&&!b.disabled;};
 // 1. Every reachable state by pressing the screen itself (a seeded walk of 600 presses).
 plan.open(null);let seed=7,worst=0,unexplained=0,steps=0;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<600;i++){const slots=[...plan.root.querySelectorAll<HTMLButtonElement>('.slot:not(.fixed):not([data-slot="suit"])')];
  if(!plan.slot){slots[Math.floor(rnd()*slots.length)].click();continue;}
  const opts=[...plan.root.querySelectorAll<HTMLButtonElement>('.opt')];for(const o of opts)if(o.disabled&&!o.querySelector('.why')&&o.dataset.key!=='start')unexplained++;
  const open=opts.filter(o=>!o.disabled);if(open.length)open[Math.floor(rnd()*open.length)].click();steps++;
  worst=Math.max(worst,loadoutGuns(plan.plan).length);}
 out.push({name:`銃は${GUN_LIMIT}丁まで（画面を ${steps} 回選んで確かめる）`,ok:worst<=GUN_LIMIT,detail:`一番多い時 ${worst} 丁`});
 out.push({name:'押せない選択肢には理由が出る',ok:!unexplained,detail:unexplained?`理由なし ${unexplained} 件`:'すべて理由あり'});
 // 2. The pickup needs the gun first, and holds that gun only.
 plan.open({tools:['coin'],pistol:'',start:'S1',pickup:''});click('[data-slot="pickup"]');
 const locs=[...plan.root.querySelectorAll<HTMLButtonElement>('.opt[data-key="pickup"]')].filter(o=>o.dataset.value);
 out.push({name:'銃がないと持ち込みの場所は選べない',ok:locs.length>0&&locs.every(o=>o.disabled),detail:`場所 ${locs.length} か所 · 押せる ${locs.filter(o=>!o.disabled).length}`});
 click('[data-slot="pistol"]');click('.opt[data-value="pistol_silenced"]');click('[data-slot="pickup"]');click('.opt[data-value="P1"]');click('[data-slot="pistol"]');click('.opt[data-value="tranq_pistol"]');
 const g=loadoutGuns(plan.plan);
 out.push({name:'持ち込みに置くのは、選んだ1丁そのもの',ok:g.length===1&&g[0].id==='tranq_pistol'&&g[0].at==='P1',detail:JSON.stringify(g)});
 // HD13. A tool can use the pickup while the same single pistol stays carried.
 plan.open({tools:['coin'],pistol:'pistol_silenced',start:'S1',pickup:'P1'});click('[data-slot="toolPickup"]');
 const unavailable=plan.root.querySelector<HTMLButtonElement>('.opt[data-value="poison_lethal@P2"]');
 click('.opt[data-value="coin@P2"]');
 out.push({name:'道具1つを置き、銃は1丁のまま身につける',ok:unavailable?.disabled===true&&plan.plan.toolPickup?.at==='P2'&&plan.plan.toolPickup.tool==='coin'&&loadoutGuns(plan.plan)[0]?.at==='carried',detail:JSON.stringify(plan.plan)});
 // 3. Gear slots.
 plan.open({tools:['coin','poison_lethal'],pistol:'',start:'S1',pickup:''});click('[data-slot="gear1"]');const same=plan.root.querySelector<HTMLButtonElement>('.opt[data-value="coin"]');
 out.push({name:'道具 1 と 2 に同じ物は入らない',ok:!!same?.disabled,detail:same?.disabled?'もう一方の物は押せない':'押せてしまう'});
 // 4. A loadout saved by the earlier screen (a gun and a second gun at the pickup).
 plan.open({tools:['coin'],pistol:'pistol_silenced',start:'S1',pickup:'P1',pickupItem:'tranq_pistol'});
 out.push({name:'前の画面の保存（2丁）を読んでも1丁になる',ok:loadoutGuns(plan.plan).length===1,detail:JSON.stringify(plan.plan)});
 // 5. Esc closes the choices; the start button stays on screen with every slot's choices open.
 click('[data-slot="pistol"]');plan.root.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 out.push({name:'Esc で選択肢を閉じる',ok:!plan.slot,detail:plan.slot?'閉じない':'閉じた'});
 const hidden:string[]=[],under:string[]=[];for(const s of ['start','pistol','case','gear0','gear1','pickup','toolPickup']){plan.open({tools:['coin'],pistol:'pistol_silenced',start:'S1',pickup:''});click(`[data-slot="${s}"]`);sheet.scrollTop=0;
  const r=go.getBoundingClientRect();if(r.bottom>innerHeight+.5||r.bottom>sheet.getBoundingClientRect().bottom+.5)hidden.push(s);
  // 2026-12-01: the open choices must end above the footer, not run under it.
  const pick=plan.root.querySelector<HTMLElement>('.hm-picker:not([hidden])'),foot=plan.root.querySelector<HTMLElement>('.hm-sheet footer')!;if(pick&&pick.getBoundingClientRect().bottom>foot.getBoundingClientRect().top+.5)under.push(s);}
 out.push({name:'どの選択肢を開いても、下の帯（作戦開始）と重ならない',ok:!under.length,detail:under.length?`重なる：${under.join('、')}`:'重ならない'});
 out.push({name:'どの選択肢を開いても「作戦開始」が見える',ok:!hidden.length,detail:hidden.length?`隠れる：${hidden.join('、')}`:'すべて見える'});
 // 08-12 11-11: the pickup choices show the ground floor with every place; the chosen one is marked, and the staff area too.
 plan.open({tools:['coin'],pistol:'pistol_silenced',start:'S1',pickup:'P1'});click('[data-slot="toolPickup"]');
 const pins=[...plan.root.querySelectorAll<SVGGElement>('.hm-mm-pin')].map(g=>`${g.dataset.pin}${g.classList.contains('on')?'(道具)':g.classList.contains('used')?'(銃)':''}`);
 out.push({name:'持ち込みの場所は見取り図で分かる（職員区域つき）',ok:pins.length===(mission.pickups??[]).length&&pins.includes('P1(銃)')&&!!plan.root.querySelector('.hm-minimap rect.staff'),detail:pins.join(' ')});
 click('.opt[data-value="coin@P2"]');click('[data-slot="toolPickup"]');
 out.push({name:'選んだ道具の場所が見取り図で赤くなる',ok:!!plan.root.querySelector('.hm-mm-pin.on[data-pin="P2"]'),detail:[...plan.root.querySelectorAll<SVGGElement>('.hm-mm-pin.on')].map(g=>g.dataset.pin).join(' ')||'なし'});
 // 6. Layout, on the first view and with the largest picker open.
 plan.open(null);const first=common(sheet);plan.open({tools:['coin'],pistol:'pistol_silenced',start:'S1',pickup:'P1'});click('[data-slot="toolPickup"]');
 const mapOpen=common(sheet).map(c=>({...c,name:c.name+'（見取り図を開いた時）'}));plan.open(null);click('[data-slot="pickup"]');click('[data-slot="pistol"]');
 const open=common(sheet).map(c=>({...c,name:c.name+'（選択肢を開いた時）'}));plan.open(null);
 return [...out,...first,...mapOpen,...open];}

// The in-game HUD: the game's HITMAN-style drawing code on sample states (?state=calm|trespass|combat|strip).
const HUD_STATES:Record<string,{label:string;make:(t:number)=>Partial<HudState>}>={
 calm:{label:'ふだん',make:()=>({status:[{text:'溶け込んでいる',en:'BLENDING',tone:'teal'}],perm:'allow',suspicion:0,ghost:'ok',health:1})},
 trespass:{label:'立入禁止・疑われている',make:()=>({status:[{text:'立入禁止',en:'TRESPASSING',tone:'amber'},{text:'カメラに映っている',en:'CAMERA',tone:'amber'}],perm:'deny',suspicion:.62,suspicionColor:'#f0b43c',who:'警備',ghost:'erase',health:1,
  marks:[{x:760,y:300,edge:false,angle:0,pct:.62,glyph:'!',color:'#f0b43c',hot:true}],prompt:{text:'E 長押し 扉を開ける',progress:.4}})},
 combat:{label:'撃ち合い',make:()=>({status:[{text:'戦闘',en:'COMBAT',tone:'red'},{text:'追跡されている',en:'HUNTED',tone:'red'},{text:'銃を構えている',en:'WEAPON DRAWN',tone:'red'}],perm:'deny',suspicion:1,suspicionColor:'#e2362b',ghost:'lost',health:.42,
  alarm:{text:'',level:2},reticle:true,inventory:{hand:'消音ピストル',gun:'消音ピストル 6/18 構え',coins:2}})},
 strip:{label:'持ち物の列',make:()=>({status:[],perm:'allow',ghost:'ok',health:1,inventory:{hand:'ハンマー',pocket:'コイン、毒',back:'刀 ×1',coins:3,
  strip:{items:[{label:'素手',kind:'HANDS'},{label:'消音ピストル',kind:'WEAPON'},{label:'ハンマー',kind:'IN HAND'},{label:'毒',kind:'POCKET'},{label:'刀',kind:'BACK'}],cursor:3,current:2}},prompt:{text:'X 刺す',progress:0}})},
};
function hudState(id:string,t:number):HudState{
 const base:HudState={objectives:[{text:'投資家を排除する',state:'todo'},{text:'脱出する',state:'todo'},{text:'監視カメラの記録を残さない',state:'todo',bonus:true}],hint:'',codename:'47',floor:'1F',zone:'ラウンジ',perm:'allow',
  perms:[{label:'客',perm:'allow',here:true},{label:'職員',perm:'caution',here:false},{label:'警備',perm:'deny',here:false}],disguise:'スーツ',suspicion:0,suspicionColor:'#f3efe6',who:'',alerts:0,coins:3,alarm:{text:'',level:0},
  toast:null,prompt:null,marks:[],labels:[],reticle:false,mode:'三人称',hints:[['WASD','移動'],['Shift','走る'],['E長押し','操作'],['Q','銃'],['Esc','一時停止']],
  radar:{x:14,z:20,heading:0,yaw:0,floor:0,npcs:[{x:16,z:22,heading:1,guard:true,color:'#e2362b',active:true},{x:11,z:18,heading:2,guard:false,color:'#f3efe6',active:true}],targets:[{x:30,z:12,kind:'exit'}]},time:t};
 return {...base,...HUD_STATES[id]?.make(t)} as HudState;}
function runHud():()=>Check[]{
 const id=params.get('state')??'calm';
 app.innerHTML=`<div id="scene"></div><canvas id="hud"></canvas><nav id="hud-states">${Object.entries(HUD_STATES).map(([k,v])=>`<a href="?embed=hud&state=${k}${params.get('touch')?'&touch=1':''}" class="${k===id?'on':''}">${v.label}</a>`).join('')}</nav>`;
 const st=document.createElement('style');st.textContent=`#scene{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#3a4048,#14181c 70%)}#hud{position:absolute;inset:0;width:100%;height:100%}
#hud-states{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:6px}#hud-states a{font-size:12px;color:var(--paper);background:rgba(11,15,18,.7);padding:6px 10px;text-decoration:none;border:1px solid var(--faint)}#hud-states a.on{border-color:var(--red)}`;document.head.append(st);
 const hud=new HitmanHud(document.querySelector<HTMLCanvasElement>('#hud')!,clubMap as unknown as ConstructorParameters<typeof HitmanHud>[1]);let error='';
 const frame=()=>{try{hud.draw(hudState(id,performance.now()/1000));}catch(e){error=String(e);}};frame();setInterval(frame,100);addEventListener('resize',()=>{hud.resize();frame();});
 return ()=>{const out:Check[]=[];for(const k of Object.keys(HUD_STATES)){let err='';try{hud.draw(hudState(k,1));}catch(e){err=String(e);}out.push({name:`「${HUD_STATES[k].label}」を描ける`,ok:!err,detail:err||'例外なし'});}
  frame();out.push({name:'表示中の絵で例外が出ていない',ok:!error,detail:error||'なし'});
  return out;};}

// Action prompts (03-08 03-11 11-09): several actions in reach at once, sorted by action-prompts.ts (?scene=...).
// The words come from the game's data where it has them (the club's holds, the VIP door).
const meetBlocked=(stage3.holds.meet_call.blocked as {text:string}[])[0].text;
const PROMPT_SCENES:Record<string,{label:string;cands:ActionCandidate[]}>={
 conflict:{label:'重なる操作',cands:[
  {id:'drag',key:'KeyE',label:'気絶した警備を引きずる',kind:'body',distance:.8,hold:.6},
  {id:'gun',key:'KeyE',label:'拾う：警備の拳銃（違法）',kind:'pickup_weapon',distance:1.1,illegal:true,watchers:[]},
  {id:'locker',key:'KeyE',label:'ロッカーに隠れる',kind:'hide',distance:1.4},
  {id:'disguise',key:'KeyT',label:'警備の服に着替える',kind:85,distance:.8,hold:2.5}]},
 locked:{label:'施錠の扉',cands:[
  {id:'door',key:'KeyE',label:'VIP通路の扉を開ける',kind:'door',distance:.9,blocked:lockedDoorReason({label:'VIP通路の扉',key:'vip_key'},'VIPの鍵')},
  {id:'locker',key:'KeyE',label:'ロッカーに隠れる',kind:'hide',distance:1.6}]},
 outfit:{label:'服が違う',cands:[
  {id:'meet_call',key:'KeyE',label:'内線で「投資家が呼んでいる」と伝える',kind:'chance',distance:.5,hold:2,blocked:meetBlocked},
  {id:'blend',key:'KeyE',label:'バーカウンターで溶け込む',kind:'blend',distance:1.2}]},
 seen:{label:'見られる',cands:[
  {id:'poison',key:'KeyE',label:'拾う：致死毒（違法）',kind:'pickup_item',distance:.7,illegal:true,watchers:['警備','警備','客']},
  {id:'wire',key:'KeyX',label:'ワイヤーで排除する',kind:'body',distance:.9,hold:1.2,illegal:true,watchers:['警備','警備','客']},
  {id:'subdue',key:'KeyF',label:'気絶させる',kind:'body',distance:.9,illegal:true,watchers:['警備','警備','客']}]},
 hold:{label:'長押しの途中',cands:[
  {id:'meet_call',key:'KeyE',label:'内線で「投資家が呼んでいる」と伝える',kind:'chance',distance:.5,hold:2,progress:.45},
  {id:'blend',key:'KeyE',label:'バーカウンターで溶け込む',kind:'blend',distance:1.2},
  {id:'subdue',key:'KeyF',label:'気絶させる',kind:'body',distance:.9}]},
};
function runPrompt():()=>Check[]{
 const id=params.get('scene')??'conflict',touch=!!params.get('touch');
 app.innerHTML=`<div id="scene"></div><nav id="hud-states">${Object.entries(PROMPT_SCENES).map(([k,v])=>`<a href="?embed=prompt&scene=${k}${touch?'&touch=1':''}" class="${k===id?'on':''}">${v.label}</a>`).join('')}</nav>`;
 const st=document.createElement('style');st.textContent=`#scene{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#3a4048,#14181c 70%)}
#hud-states{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;width:calc(100% - 32px)}#hud-states a{font-size:12px;color:var(--paper);background:rgba(11,15,18,.7);padding:6px 10px;text-decoration:none;border:1px solid var(--faint)}#hud-states a.on{border-color:var(--red)}`;document.head.append(st);
 const panel=new PromptPanel(app);panel.show(resolvePrompts((PROMPT_SCENES[id]??PROMPT_SCENES.conflict).cands),touch);
 return ()=>{const out:Check[]=[];
  for(const s of Object.values(PROMPT_SCENES)){const v=resolvePrompts(s.cands),keys=v.lines.map(l=>l.key);
   out.push({name:`「${s.label}」キー1つに操作1つ`,ok:new Set(keys).size===keys.length,detail:v.lines.map(l=>`${keyCap(l.key,touch)} ${l.label}`).join(' / ')||'なし'});
   const shown=new Set([...v.lines.map(l=>l.id)]);const lost=s.cands.filter(c=>!shown.has(c.id)&&!c.blocked&&!v.locked&&!v.others.some(o=>o.label===c.label));
   out.push({name:`「${s.label}」選ばれなかった操作も案内に出る`,ok:!lost.length,detail:lost.length?lost.map(c=>c.label).join('、'):`ほかに ${v.others.length} 件 · 使えない ${v.blocked.length} 件`});
   const illegal=s.cands.filter(c=>c.illegal&&shown.has(c.id));
   out.push({name:`「${s.label}」使えない・見られる理由が出る`,ok:v.blocked.every(b=>b.reason)&&illegal.every(c=>v.lines.find(l=>l.id===c.id)?.warning),detail:[...v.blocked.map(b=>b.reason),...v.lines.filter(l=>l.warning).map(l=>l.warning)].join(' / ')||'対象なし'});}
  // Layout of the busiest scene at this size.
  panel.show(resolvePrompts(PROMPT_SCENES.conflict.cands.concat(PROMPT_SCENES.locked.cands.map(c=>({...c,id:c.id+'2'})),PROMPT_SCENES.seen.cands)),touch);
  const r=panel.root.getBoundingClientRect();
  out.push({name:'案内が画面の下半分に収まる',ok:r.left>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&r.top>=innerHeight*.45,detail:`上 ${Math.round(r.top)} · 下 ${Math.round(r.bottom)} / 画面 ${innerHeight} · 幅 ${Math.round(r.width)}`});
  const clipped=[...panel.root.querySelectorAll<HTMLElement>('b,em,kbd,p')].filter(e=>e.scrollWidth>e.clientWidth+1);
  out.push({name:'案内の文字が枠からはみ出さない',ok:!clipped.length,detail:clipped.length?clipped.map(e=>e.textContent?.slice(0,12)).join('、'):'なし'});
  if(touch)out.push({name:'iPad ではタッチのボタン名で出る',ok:!panel.root.textContent!.match(/(^|\s)E(\s|$)/)&&panel.root.textContent!.includes('使う・拾う'),detail:[...panel.root.querySelectorAll('kbd')].map(k=>k.textContent).join(' / ')});
  panel.show(resolvePrompts((PROMPT_SCENES[id]??PROMPT_SCENES.conflict).cands),touch);
  return out;};}

// Intel (09-08 09-17 11-14): the club's own conversations, announcement and note, learned in a played order
// (?at=<seconds> shows the ledger at that moment). The chance states come from the game's Chances on the same events.
const INTEL_RUN:{time:number;id:string}[]=[{time:95,id:'drop_mic'},{time:96,id:'drop_clue'},{time:310,id:'drop_tech'},{time:640,id:'meet_clue'},{time:700,id:'meet_rumor'}];
function intelAt(at:number){
 const bus=new MissionEvents(),chances=new Chances(clubChances as unknown as ChancesData,bus);
 const sources=intelSources({dialogue:clubDialogue as Parameters<typeof intelSources>[0]['dialogue'],script:stage3 as Parameters<typeof intelSources>[0]['script'],
  place:id=>(clubMap.schedulePlaces as Record<string,{label:string}>)[id]?.label,person:npcLabel});
 const ledger=new IntelLedger(sources,clubChances,bus);
 // meet_clue alone stands for the office note being read (data-script's discover inside the hold's done).
 for(const e of INTEL_RUN.filter(e=>e.time<=at)){bus.emit({type:'dialogue.heard',time:e.time,id:e.id});ledger.settle();}
 return {ledger,chances};}
function intelInfo(ledger:IntelLedger,chances:Chances,at:number):IntelInfo{
 const status=(id:string)=>{const s=chances.states.get(id);return !s?'':s.status==='active'?`進行中 ${s.stage}/3`:s.status==='complete'?'達成':s.status==='lost'?'消滅':'';};
 // Older than two minutes counts as already read.
 for(const e of ledger.entries)if(at-e.time>120)e.read=true;
 return {groups:[...ledger.byChance()].map(([id,g])=>({id,title:g.title,status:status(id),entries:g.entries.map(e=>({...e,clock:clockText(e.time)}))})),
  missing:ledger.missing(clubChances).map(m=>({title:'？？？',rumor:m.rumor}))};}
function runIntel(toast:(t:string)=>void):()=>Check[]{
 const at=+(params.get('at')??800);
 const panel=new IntelPanel(app,()=>toast('ゲームでは一時停止に戻る'));
 const {ledger,chances}=intelAt(at);
 // The note is recorded in a microtask (intel.ts); show the page after it.
 queueMicrotask(()=>panel.open(intelInfo(ledger,chances,at)));
 return ()=>{const out:Check[]=[],sheet=panel.root.querySelector<HTMLElement>('section')!;
  const ids=ledger.entries.map(e=>e.id);
  out.push({name:'会話・放送・メモが学んだ順に記録される',ok:JSON.stringify(ids)===JSON.stringify(['drop_mic','drop_tech','meet_note','meet_rumor'].filter(id=>INTEL_RUN.some(r=>r.time<=at&&(r.id===id||id==='meet_note'&&r.id==='meet_clue')))),detail:ids.join(' → ')});
  out.push({name:'どの手がかりにも、開くチャンスが付く',ok:ledger.entries.every(e=>e.chances.length>0),detail:ledger.entries.map(e=>`${e.title}→${e.chances.map(c=>c.title).join('')}`).join(' / ')});
  out.push({name:'台詞の言葉と場所が残る',ok:ledger.entries.every(e=>e.lines.length&&e.lines.every(l=>l.length>4))&&ledger.entries.filter(e=>e.kind!=='note').every(e=>e.where),detail:ledger.entries.map(e=>e.where||'（メモ）').join('、')});
  out.push(...common(sheet));
  for(const b of panel.root.querySelectorAll<HTMLButtonElement>('[data-kind]')){b.click();out.push(...common(sheet).filter(c=>!c.ok).map(c=>({...c,name:`「${b.textContent}」で：${c.name}`})));}
  panel.root.querySelector<HTMLButtonElement>('[data-kind=""]')!.click();
  return out;};}

// Pause (11-12) with Intel and settings (11-16): Intel shows the count of new entries on its button; settings are
// kept in this browser under the lab's own key (settings.ts), never the game's.
function runPause(toast:(t:string)=>void):()=>Check[]{
 const store=(()=>{try{return localStorage;}catch{return undefined;}})();
 const {ledger,chances}=intelAt(800);let settings=loadSettings(store);
 const back=()=>{intel.close();options.close();menu.open(pauseInfo());menu.badge('intel',ledger.unread?`${ledger.unread}`:'');};
 const intel=new IntelPanel(app,back);
 const options=new SettingsPanel(app,s=>{settings=s;saveSettings(s,store);},back);
 const menu=new PauseMenu(app,[['resume','続ける','Esc'],['intel','Intel（手がかり）',''],['map','地図','Tab'],['help','操作',''],['settings','設定',''],['look','姿を変える',''],['reset','最初からやり直す',''],['prep','作戦準備へ','']].map(([id,label,key])=>({id,label,key,
  run:id==='intel'?()=>{menu.close();intel.open(intelInfo(ledger,chances,800));ledger.markRead();}:id==='settings'?()=>{menu.close();options.open(settings);}:()=>toast(`「${label}」を押した`)})));
 const drop=(clubChances as Record<string,{title:string;steps:{text:string}[]}>).drop;
 const pauseInfo=()=>({objectives:[{text:'投資家を排除する',state:'open'},{text:'脱出する',state:'open'},{text:'監視カメラの記録を残さない',state:'open',bonus:true}],
  status:[{text:'立入禁止',en:'TRESPASSING',tone:'amber'},{text:'捜索中',en:'SEARCHING',tone:'amber'},{text:'溶け込んでいる',en:'BLENDING',tone:'teal'}],
  loadout:'ワイヤー、コイン、毒、消音ピストル（喫煙所の植え込み）',clock:clockText(800),tracked:{title:drop.title,step:drop.steps[1].text}});
 queueMicrotask(()=>{menu.open(pauseInfo());menu.badge('intel',ledger.unread?`${ledger.unread}`:'');
  if(params.get('open')==='intel')menu.root.querySelector<HTMLButtonElement>('[data-act="intel"]')!.click();
  if(params.get('open')==='settings')menu.root.querySelector<HTMLButtonElement>('[data-act="settings"]')!.click();});
 return ()=>{const out:Check[]=[];
  back();out.push(...common(menu.root.querySelector('section')!));
  out.push({name:'Intel のボタンに新しい手がかりの数が出る',ok:!!menu.root.querySelector('[data-act="intel"] .hm-badge')||!ledger.unread,detail:`新しい ${ledger.unread}`});
  menu.root.querySelector<HTMLButtonElement>('[data-act="intel"]')!.click();
  out.push({name:'一時停止 → Intel が開き、戻ると一時停止に戻る',ok:intel.root.classList.contains('open')&&!menu.root.classList.contains('open'),detail:'Intel を開いた'});
  out.push(...common(intel.root.querySelector('section')!).map(c=>({...c,name:'Intel：'+c.name})));
  intel.root.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  out.push({name:'Intel を Esc で閉じると一時停止に戻り、新しい数が消える',ok:menu.root.classList.contains('open')&&!intel.root.classList.contains('open')&&!menu.root.querySelector('[data-act="intel"] .hm-badge'),detail:`新しい ${ledger.unread}`});
  menu.root.querySelector<HTMLButtonElement>('[data-act="settings"]')!.click();
  out.push(...common(options.root.querySelector('section')!).map(c=>({...c,name:'設定：'+c.name})));
  // Every control changes its value and the reset button brings the defaults back.
  const before=JSON.stringify(options.values),moved:string[]=[];
  for(const d of SETTING_DEFS){const btn=options.root.querySelector<HTMLButtonElement>(`[data-setting="${d.id}"] ${d.kind==='toggle'?'.hm-toggle':'button:not([disabled]):not([aria-pressed="true"])'}`);const v=options.values[d.id];btn?.click();if(options.values[d.id]!==v)moved.push(d.id);}
  out.push({name:'設定の項目はどれも押すと変わる',ok:moved.length===SETTING_DEFS.length,detail:SETTING_DEFS.map(d=>`${d.label} ${settingText(d,options.values[d.id])}`).join(' / ')});
  const saved=loadSettings(store);
  out.push({name:'変えた設定は保存され、読み直しても同じ',ok:!store||JSON.stringify(saved)===JSON.stringify(options.values),detail:store?'このブラウザに保存':'保存できないブラウザ（既定値で動く）'});
  options.root.querySelector<HTMLButtonElement>('[data-id="reset"]')!.click();
  out.push({name:'「標準に戻す」で既定値に戻る',ok:JSON.stringify(options.values)===JSON.stringify(defaultSettings()),detail:before===JSON.stringify(defaultSettings())?'最初から既定値':'既定値に戻した'});
  out.push({name:'壊れた保存（範囲外・型違い）は既定値と端に直る',ok:JSON.stringify(cleanSettings({lookSpeed:99,invertY:'yes',hudScale:'huge',volume:-5}))===JSON.stringify({...defaultSettings(),lookSpeed:2.5,volume:0}),detail:JSON.stringify(cleanSettings({lookSpeed:99,invertY:'yes',hudScale:'huge',volume:-5}))});
  options.root.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  return out;};}

// Feedback (11-19 13-11 13-08): every cue in feedback.ts as a button — it plays its sound and shows its mark on the
// stand-in HUD; the floors row walks four steps on each floor kind the club uses. Volume and shake follow settings.
function runFeedback():()=>Promise<Check[]>{
 const store=(()=>{try{return localStorage;}catch{return undefined;}})(),settings=loadSettings(store);
 app.innerHTML=`<div id="scene"></div><div class="hm hm-fb"><div class="hm-fb-stage" data-id="stage"><span class="hm-fb-chip" data-id="chip">E 操作</span><i class="hm-fb-edge"></i><b class="hm-fb-badge">INTEL +1</b></div>
<section class="hm-fb-panel"><h3>CUES · 操作と出来事</h3><div class="hm-fb-grid">${Object.entries(CUES).map(([id,c])=>`<button data-cue="${id}"><b>${c.label}</b><small>${c.when}</small></button>`).join('')}</div>
<h3>FOOTSTEPS · 床ごとの足音</h3><div class="hm-fb-grid steps">${Object.entries(FOOTSTEPS).map(([id,f])=>`<button data-step="${id}"><b>${f.label}</b><small>${Object.entries(clubLook.floors as Record<string,unknown>).filter(([k])=>!k.startsWith('_')&&footstepFor(clubLook.floors as Record<string,unknown>,k)===id).map(([k])=>k).slice(0,3).join('・')||'クラブでは未使用'}</small></button>`).join('')}</div>
<p class="hm-fb-note">音量 ${Math.round(cueVolume(settings)*100)}% · 画面の揺れ ${settings.shake?'オン':'オフ'}（設定画面で変えられる）</p></section></div>`;
 const st=document.createElement('style');st.textContent=`#scene{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#3a4048,#14181c 70%)}`;document.head.append(st);
 let audio:AudioContext|undefined;
 const stage=app.querySelector<HTMLElement>('[data-id="stage"]')!;
 const show=(visual:string,shake=0)=>{stage.dataset.visual='';void stage.offsetWidth;stage.dataset.visual=visual;stage.classList.toggle('shake',!!settings.shake&&shake>0);};
 const play=(parts:SoundPart[],at=0)=>{try{audio??=new AudioContext();void audio.resume();playParts(audio,parts,cueVolume(settings),audio.currentTime+at);}catch{/* no audio here */}};
 app.querySelectorAll<HTMLButtonElement>('[data-cue]').forEach(b=>b.onclick=()=>{const c=CUES[b.dataset.cue!];play(c.sound);show(c.visual,c.shake);});
 app.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b=>b.onclick=()=>{for(let i=0;i<4;i++)play(FOOTSTEPS[b.dataset.step!].sound,i*.42);show('step');});
 // Renders a cue offline and reports its loudest sample.
 const peak=async(parts:SoundPart[],volume:number)=>{const len=cueSeconds(parts)+.05,ctx=new OfflineAudioContext(1,Math.ceil(44100*len),44100);playParts(ctx,parts,volume,0);const buf=await ctx.startRendering();return buf.getChannelData(0).reduce((m,v)=>Math.max(m,Math.abs(v)),0);};
 return async()=>{const out:Check[]=[],bad:string[]=[];
  for(const [id,c] of Object.entries(CUES)){const p=await peak(c.sound,1);if(!(p>.005&&p<1))bad.push(`${c.label} ${p.toFixed(3)}`);if(!c.visual)bad.push(`${id} に画面の印がない`);}
  out.push({name:'どの操作・出来事にも音と画面の印がある（音は割れない）',ok:!bad.length,detail:bad.join('、')||`${Object.keys(CUES).length} 件`});
  const steps:string[]=[];for(const [id,f] of Object.entries(FOOTSTEPS)){const p=await peak(f.sound,1);if(!(p>.005&&p<1))steps.push(`${id} ${p.toFixed(3)}`);}
  out.push({name:'床の種類ごとの足音が鳴る',ok:!steps.length,detail:steps.join('、')||Object.values(FOOTSTEPS).map(f=>f.label).join('・')});
  const kinds=[...new Set(Object.entries(clubLook.floors as Record<string,unknown>).filter(([k])=>!k.startsWith('_')).map(([,v])=>String((v as unknown[])[3])))];
  out.push({name:'クラブの床すべてに足音がある',ok:kinds.every(k=>FOOTSTEPS[k]),detail:kinds.join('・')});
  out.push({name:'音量 0 では鳴らない',ok:await peak(CUES.spotted.sound,0)===0&&cueVolume({volume:0,effects:100})===0,detail:'全体の音量 0%'});
  const s0=settings.shake;settings.shake=false;app.querySelector<HTMLButtonElement>('[data-cue="spotted"]')!.click();const still=!stage.classList.contains('shake');settings.shake=s0;
  out.push({name:'「画面の揺れ」オフでは揺れない',ok:still,detail:still?'揺れなかった':'揺れた'});
  out.push(...common(app.querySelector<HTMLElement>('.hm-fb-panel')!));
  return out;};}

// ---- The lab shell: a live view and the checks at every size ----
function runShell(){
 document.title='UI ラボ';
 app.innerHTML=`<div id="lab"><main><nav id="bar"><b>UI ラボ</b><span class="sub">作戦準備・一時停止・結果（HITMAN の形、CLEAN HANDS の色）</span>
<select id="screen">${SCREENS.map(s=>`<option value="${s.id}">${s.label}</option>`).join('')}</select><select id="size">${SIZES.map(s=>`<option value="${s.id}">${s.label}</option>`).join('')}</select></nav>
<div id="stage"><div id="frame-wrap"><iframe id="frame" title="画面"></iframe></div></div></main>
<aside id="panel"><section><h2>この版の扱い</h2><p>ゲームは前の画面（作戦準備・一時停止・結果・HUD）のまま。ここの判定がすべて通り、課題が片づき、見た目も確かめられたら、ゲームをこの画面に切り替える。</p></section>
<section><h2>決まり</h2><ul><li>銃は1丁まで。身につけて持ち込むか、持ち込みの場所に先に置くか。</li><li>持ち込み場所には、選んだ銃か道具枠の道具を1つ置ける。</li><li>道具 1・2 に同じ物は入らない。ワイヤーはいつも持つ。</li><li>PC と iPad 横で、はみ出さず、スクロールなしで「作戦開始」が見え、ボタンは 44px 以上。</li></ul></section>
<section><h2>残っている課題</h2><ul><li>済み（11/8）：GHOST の表示を地図の上の外に出した。iPad では「持ち物ボタンで選ぶ」と出す。</li><li>ゲームに入れる時：操作の表（controls.ts）に持ち物の列のキーとタッチの「持ち物」ボタンを戻す。</li><li>HUD：ゲームに入れる時、状況・体力・GHOST・持ち物の作り方を game.ts に戻す（docs/DEVELOPMENT.md）。</li><li>iPad の実機（タッチ）ではまだ見ていない。</li><li>12/1 追加（操作の案内・結果の内訳・Intel・設定・手応え・持ち込みの見取り図）：ゲームに入れる時、game.ts から操作の候補（action-prompts.ts）、ミッションの出来事（result-report.ts・intel.ts）、設定（settings.ts）を渡す。メモの手がかりは hold の完了で intel.record を呼ぶ。</li><li>大きさの判定は PC 1280×720・1366×768・1920×1080 と iPad 横 1080×810。</li></ul></section>
<section><h2>今の装備</h2><pre id="loadout">—</pre></section>
<section><h2>自動判定</h2><button id="run">すべて判定（全画面 × 4サイズ）</button><div id="summary"></div><div id="results"></div></section></aside></div>`;
 const style=document.createElement('style');style.textContent=`html,body,#app{overflow:hidden}#lab{display:grid;grid-template-columns:1fr 380px;height:100vh}
main{display:flex;flex-direction:column;min-width:0}#bar{display:flex;gap:10px;align-items:center;padding:10px 16px;border-bottom:1px solid var(--faint);flex-wrap:wrap}#bar .sub{color:var(--dim);font-size:12px;flex:1}
#bar select,#panel button{font:13px var(--jp);background:#161b20;color:var(--paper);border:1px solid var(--faint);padding:6px 10px}
#stage{flex:1;position:relative;overflow:hidden;background:#0d1114}#frame-wrap{position:absolute;left:50%;top:50%;transform-origin:center}
#frame{display:block;border:0;background:#000;box-shadow:0 0 0 1px var(--faint),0 20px 60px rgba(0,0,0,.6)}
#panel{overflow:auto;border-left:1px solid var(--faint);padding:8px 18px 30px;background:#12171b}#panel h2{font:600 13px var(--jp);color:var(--dim);margin:18px 0 8px;letter-spacing:.08em}
#panel p,#panel li{font-size:12px;line-height:1.7;color:rgba(243,239,230,.85)}#panel ul{padding-left:18px;margin:0}#loadout{font:11px/1.5 Consolas,monospace;white-space:pre-wrap;margin:0;color:var(--paper)}
#summary{margin:10px 0;font-weight:700}.pass{color:var(--teal)}.fail{color:var(--red)}#results h3{font:600 12px var(--jp);margin:14px 0 4px}
#results table{width:100%;border-collapse:collapse;font-size:11.5px}#results td{padding:3px 4px;border-top:1px solid var(--faint);vertical-align:top}#results td:first-child{width:22px;font-weight:700}#results small{color:var(--dim)}
#runner{position:fixed;left:-99999px;top:0;border:0}`;document.head.append(style);
 const $=<E extends HTMLElement>(s:string)=>document.querySelector<E>(s)!;
 const frame=$<HTMLIFrameElement>('#frame'),wrap=$('#frame-wrap'),stage=$('#stage');
 const fit=()=>{const s=SIZES.find(x=>x.id===$<HTMLSelectElement>('#size').value)!,k=Math.min((stage.clientWidth-40)/s.w,(stage.clientHeight-40)/s.h,1);
  frame.style.width=s.w+'px';frame.style.height=s.h+'px';wrap.style.transform=`translate(-50%,-50%) scale(${k})`;};
 const touch=()=>$<HTMLSelectElement>('#size').value==='ipad'?'&touch=1':'';
 const load=()=>{frame.src=`${location.pathname}?embed=${$<HTMLSelectElement>('#screen').value}${touch()}`;fit();$('#loadout').textContent='—';};
 $('#screen').onchange=load;$('#size').onchange=load;addEventListener('resize',fit);
 addEventListener('message',e=>{const d=e.data;if(d?.source!=='ui-lab'||e.source!==frame.contentWindow)return;
  if(d.loadout||d.started){const l=cleanLoadout(d.loadout??d.started,mission);$('#loadout').textContent=`${describe(l)}\n銃 ${loadoutGuns(l).length}/${GUN_LIMIT}\n${JSON.stringify(l)}`;}});
 load();
 // Each screen at each size in a hidden iframe of that exact size; the screen runs its own checks and posts them back.
 const runOne=(screen:string,size:typeof SIZES[number])=>new Promise<Check[]>(done=>{const f=document.createElement('iframe');f.id='runner';f.style.width=size.w+'px';f.style.height=size.h+'px';
  const on=(e:MessageEvent)=>{if(e.source!==f.contentWindow||e.data?.source!=='ui-lab')return;if(e.data.ready)setTimeout(()=>f.contentWindow!.postMessage({source:'ui-lab-shell',run:true},'*'),300);
   if(e.data.checks){removeEventListener('message',on);f.remove();done(e.data.checks);}};
  addEventListener('message',on);f.src=`${location.pathname}?embed=${screen}${size.id==='ipad'?'&touch=1':''}`;document.body.append(f);});
 $('#run').onclick=async()=>{$('#summary').textContent='判定中…';$('#results').innerHTML='';let pass=0,all=0;const report:Record<string,Check[]>={};
  for(const s of SCREENS)for(const z of SIZES){const c=await runOne(s.id,z);report[`${s.id}@${z.id}`]=c;pass+=c.filter(x=>x.ok).length;all+=c.length;
   $('#results').insertAdjacentHTML('beforeend',`<h3>${s.label} · ${z.label}</h3><table>${c.map(x=>`<tr><td class="${x.ok?'pass':'fail'}">${x.ok?'○':'×'}</td><td>${x.name}<br><small>${x.detail}</small></td></tr>`).join('')}</table>`);}
  $('#summary').className=pass===all?'pass':'fail';$('#summary').textContent=`${pass} / ${all} 合格${pass===all?' — リリース条件を満たす':''}`;
  (window as unknown as {__uiLab:object}).__uiLab={pass,all,report};};
}

// Started last, once every table above exists.
if(embed)runEmbed(embed);else runShell();
