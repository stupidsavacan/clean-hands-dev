// 2026-12-01: the schedule timeline in the map lab. One row per person, one bar per row of their plan, across the
// mission loop. Drag the edge between two bars to change when one ends and the next begins; click a bar to change the
// place or what they do, split it or remove it. People who follow a routine show the plan it makes (striped); they can
// be turned into a written plan, or their routine's steps edited for everyone on it. The scenes' start times
// (club-stage3.json scenes) are drawn as lines, so a plan can be read against them. Every edit goes through MapModel,
// so Ctrl+Z works and saving writes the schedule with the layout (tools/dev-servers.py).
import type {MapModel,Doc} from '../map-editor/core.ts';
import type {ScriptData} from '../engine/data-script.ts';
import type {ScenarioIssue} from '../map-editor/scenario-checks.ts';
import {MIN_ROW,actorsOf,expandedPlans,moveBoundary,removeRow,routineToPlan,routinesOf,setRoutineStep,setRow,splitRow,useRoutine} from '../map-editor/schedule-edit.ts';

export type TimelineOptions={
 host:HTMLElement;model:()=>MapModel;loop:number;
 script:()=>ScriptData|null;
 /** Problems with the schedule (the scenario check without walking). */
 issues:()=>ScenarioIssue[];
 /** After every edit (the page redraws the plan, marks the map unsaved). */
 changed:()=>void;
 /** Show a schedule place on the plan. */
 showPlace:(key:string)=>void;
};
type Sel={actor:string;index:number}|{routine:string}|null;

const COLORS=['#57c4b0','#e7a95a','#8fa4ff','#d77fb2','#9fcf6b','#e0d36a','#6fc6e8','#c99bf0','#ef8a73'];
const colorOf=(what:string)=>{let h=0;for(const c of what)h=h*31+c.charCodeAt(0)>>>0;return COLORS[h%COLORS.length];};
const clock=(s:number)=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const STEP=5;// seconds a drag snaps to

export function createTimeline(o:TimelineOptions){
 const host=o.host;
 let selected:Sel=null,filter='',openRoutines=new Set<string>();
 host.innerHTML=`
 <div class="tl-head"><b>予定の表</b><span class="muted">バーの境目をドラッグで時間を変える（Shift で1秒単位）。バーをクリックで場所・動作を直す。</span>
  <span class="grow"></span><input id="tl-filter" placeholder="人物で絞る" size="12"><span id="tl-issues"></span></div>
 <div class="tl-main"><div class="tl-scroll"><div class="tl-axis"></div><div class="tl-rows"></div></div><aside class="tl-side"></aside></div>`;
 const rows=host.querySelector<HTMLElement>('.tl-rows')!,axis=host.querySelector<HTMLElement>('.tl-axis')!,side=host.querySelector<HTMLElement>('.tl-side')!;
 const input=host.querySelector<HTMLInputElement>('#tl-filter')!;input.oninput=()=>{filter=input.value.trim();render();};
 const doc=()=>o.model().doc as Doc;
 const places=()=>(doc().schedulePlaces??{}) as Record<string,{label?:string}>;
 const edit=(fn:(d:Doc)=>unknown)=>{o.model().change(d=>{fn(d);});o.changed();};

 /** The scene start times (and how long before them the scene sets off). */
 function markers(){
  const out:{time:number;lead:number;label:string}[]=[];
  for(const [id,s] of Object.entries(o.script()?.scenes??{}))for(const st of s.starts??[])
   for(const t of st.every??(st.once!==undefined?[st.once]:[]))out.push({time:t,lead:st.lead,label:`${id} ${clock(t)}`});
  return out;
 }
 const pct=(t:number)=>`${t/o.loop*100}%`;

 function renderAxis(){
  axis.replaceChildren();
  const tick=o.loop>1200?120:60;
  for(let t=0;t<=o.loop;t+=tick){const m=document.createElement('span');m.className='tl-tick';m.style.left=pct(t);m.textContent=clock(t);axis.append(m);}
  for(const m of markers()){
   const band=document.createElement('span');band.className='tl-lead';band.style.left=pct(Math.max(0,m.time-m.lead));band.style.width=pct(Math.min(m.time,m.lead));band.title=`${m.label} の準備（${m.lead} 秒前から）`;axis.append(band);
   const line=document.createElement('span');line.className='tl-mark';line.style.left=pct(m.time);line.textContent=m.label;axis.append(line);
  }
 }

 function render(){
  renderAxis();
  const d=doc(),actors=actorsOf(d),plans=expandedPlans(d,o.loop),marks=markers();
  rows.replaceChildren();
  const groups=new Map<string,string[]>();
  for(const [id,a] of Object.entries(actors))if(a.routine)(groups.get(a.routine)??groups.set(a.routine,[]).get(a.routine)!).push(id);
  const shown=(id:string)=>!filter||id.includes(filter);
  // Routines first, folded: one line per routine, its people when opened.
  for(const [routine,ids] of groups){
   if(!ids.some(shown))continue;
   const head=document.createElement('div');head.className='tl-row tl-group'+(selected&&'routine' in selected&&selected.routine===routine?' sel':'');
   const name=document.createElement('button');name.className='tl-name';name.textContent=`${openRoutines.has(routine)?'▾':'▸'} ルーティン ${routine}（${ids.length}人）`;
   name.onclick=()=>{if(openRoutines.has(routine))openRoutines.delete(routine);else openRoutines.add(routine);selected={routine};render();};
   head.append(name,document.createElement('div'));rows.append(head);
   if(openRoutines.has(routine)||filter)for(const id of ids.filter(shown))rows.append(row(id,plans[id]?.plan??[],true,marks));
  }
  for(const [id,a] of Object.entries(actors)){
   if(a.routine||!shown(id))continue;
   if(a.follow){const r=document.createElement('div');r.className='tl-row';const n=document.createElement('span');n.className='tl-name';n.textContent=id;
    const t=document.createElement('div');t.className='tl-track tl-follow';t.textContent=`${a.follow} に付き添う`;r.append(n,t);rows.append(r);continue;}
   rows.append(row(id,a.plan??[],false,marks));
  }
  renderSide();renderIssues();
 }

 function row(id:string,plan:{from:number;to:number;place:string;do:string}[],routine:boolean,marks:{time:number}[]){
  const r=document.createElement('div');r.className='tl-row';
  const name=document.createElement('span');name.className='tl-name';name.textContent=id;name.title=id;
  const track=document.createElement('div');track.className='tl-track';
  for(const m of marks){const l=document.createElement('span');l.className='tl-markline';l.style.left=pct(m.time);track.append(l);}
  plan.forEach((e,i)=>{
   const bar=document.createElement('button');bar.className='tl-bar'+(routine?' tl-routine':'');
   const isSel=!!selected&&'actor' in selected&&selected.actor===id&&selected.index===i;if(isSel)bar.classList.add('sel');
   bar.style.left=pct(e.from);bar.style.width=pct(e.to-e.from);bar.style.background=colorOf(e.do);
   const label=places()[e.place]?.label??e.place;
   bar.textContent=`${e.do} · ${label}`;bar.title=`${clock(e.from)}〜${clock(e.to)}　${e.do}　${label}（${e.place}）`;
   bar.onclick=ev=>{ev.stopPropagation();selected=routine?{routine:actorsOf(doc())[id].routine!}:{actor:id,index:i};render();if(!routine)o.showPlace(e.place);};
   track.append(bar);
   if(!routine&&i>0){
    const edge=document.createElement('span');edge.className='tl-edge';edge.style.left=pct(e.from);edge.title='ドラッグで境目の時間を変える';
    edge.onpointerdown=ev=>drag(ev,track,id,i);track.append(edge);
   }
  });
  r.append(name,track);return r;
 }

 function drag(ev:PointerEvent,track:HTMLElement,actor:string,index:number){
  // The rows are rebuilt while dragging (the edge under the pointer goes with them), so the drag listens on the window.
  ev.preventDefault();
  const m=o.model(),box=track.getBoundingClientRect();m.beginDrag();
  const move=(e:PointerEvent)=>{const raw=(e.clientX-box.left)/box.width*o.loop,t=e.shiftKey?Math.round(raw):Math.round(raw/STEP)*STEP;
   m.dragTo(d=>{moveBoundary(d,actor,index,t);});render();};
  const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);m.endDrag();o.changed();};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
 }

 function renderSide(){
  side.replaceChildren();
  const d=doc();
  if(!selected){side.innerHTML='<p class="muted">バーかルーティンを選んでください。</p>';return;}
  if('routine' in selected){
   const name=selected.routine,r=routinesOf(d)[name];
   if(!r){selected=null;return renderSide();}
   const h=document.createElement('h3');h.textContent=`ルーティン ${name}`;side.append(h);
   const note=document.createElement('p');note.className='muted';note.textContent='{id} は人物の id に置き換わります。秒数は最小と最大、重みは選ばれやすさ。';side.append(note);
   r.steps.forEach((s,i)=>{
    const box=document.createElement('div');box.className='tl-step';
    const f=(label:string,value:string|number,set:(v:string)=>void,type='text')=>{const l=document.createElement('label');l.textContent=label;const x=document.createElement('input');x.type=type;x.value=String(value);
     x.onchange=()=>{edit(()=>set(x.value));};l.append(x);box.append(l);};
    f('動作',s.do,v=>setRoutineStep(doc(),name,i,{do:v}));
    f('場所',s.place??(s.places??[]).join(','),v=>setRoutineStep(doc(),name,i,v.includes(',')?{places:v.split(',').map(x=>x.trim()),place:undefined}:{place:v,places:undefined}));
    f('最小秒',s.seconds[0],v=>setRoutineStep(doc(),name,i,{seconds:[Number(v),s.seconds[1]]}),'number');
    f('最大秒',s.seconds[1],v=>setRoutineStep(doc(),name,i,{seconds:[s.seconds[0],Number(v)]}),'number');
    f('重み',s.weight??1,v=>setRoutineStep(doc(),name,i,{weight:Number(v)}),'number');
    side.append(box);
   });
   const ids=Object.entries(actorsOf(d)).filter(([,a])=>a.routine===name).map(([id])=>id);
   const pick=document.createElement('select');for(const id of ids)pick.add(new Option(id,id));
   const out=document.createElement('button');out.textContent='この人を手書きの予定にする';
   out.onclick=()=>{const id=pick.value;edit(dd=>routineToPlan(dd,id,o.loop));selected={actor:id,index:0};render();};
   const reroll=document.createElement('button');reroll.textContent='この人の予定を引き直す';
   reroll.onclick=()=>{const id=pick.value,seed=Math.floor(Math.random()*1e9);edit(dd=>useRoutine(dd,id,name,seed));render();};
   const row=document.createElement('div');row.className='row';row.append(pick,out,reroll);side.append(row);
   return;
  }
  const {actor,index}=selected,plan=actorsOf(d)[actor]?.plan,e=plan?.[index];
  if(!e){selected=null;return renderSide();}
  const h=document.createElement('h3');h.textContent=`${actor} · ${clock(e.from)}〜${clock(e.to)}（${e.to-e.from} 秒）`;side.append(h);
  const placeSel=document.createElement('select');
  for(const [key,p] of Object.entries(places()))placeSel.add(new Option(`${p.label??''} (${key})`,key,false,key===e.place));
  if(!places()[e.place])placeSel.add(new Option(`（無い場所）${e.place}`,e.place,true,true));
  placeSel.onchange=()=>{edit(dd=>setRow(dd,actor,index,{place:placeSel.value}));o.showPlace(placeSel.value);render();};
  const doInput=document.createElement('input');doInput.value=e.do;doInput.setAttribute('list','tl-actions');
  const known=new Set(Object.values(expandedPlans(d,o.loop)).flatMap(a=>a.plan.map(x=>x.do)));
  const list=document.createElement('datalist');list.id='tl-actions';for(const k of known)list.append(new Option(k));
  doInput.onchange=()=>{edit(dd=>setRow(dd,actor,index,{do:doInput.value.trim()||e.do}));render();};
  const field=(label:string,el:HTMLElement)=>{const f=document.createElement('label');f.className='tl-field';f.textContent=label;f.append(el);side.append(f);};
  field('場所',placeSel);field('動作',doInput);side.append(list);
  const buttons=document.createElement('div');buttons.className='row';
  const split=document.createElement('button');split.textContent='真ん中で分ける';split.disabled=e.to-e.from<MIN_ROW*2;
  split.onclick=()=>{edit(dd=>splitRow(dd,actor,index,(e.from+e.to)/2));render();};
  const del=document.createElement('button');del.textContent='この行を消す';del.disabled=(plan?.length??0)<2;
  del.onclick=()=>{edit(dd=>removeRow(dd,actor,index));selected={actor,index:Math.max(0,index-1)};render();};
  const show=document.createElement('button');show.textContent='地図で見る';show.onclick=()=>o.showPlace(e.place);
  buttons.append(split,del,show);side.append(buttons);
 }

 function renderIssues(){
  const all=o.issues(),el=host.querySelector<HTMLElement>('#tl-issues')!;
  el.textContent=all.length?`予定・台本の問題 ${all.length} 件`:'予定・台本の問題なし';el.className=all.some(i=>i.level==='error')?'tl-bad':all.length?'tl-warn':'ok';
  el.title=all.map(i=>`${i.level==='error'?'エラー':'注意'} ${i.text}`).join('\n');
 }

 return {render,select:(s:Sel)=>{selected=s;render();}};
}
