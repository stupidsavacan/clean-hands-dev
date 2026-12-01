// The HITMAN-style menus (2026-11-06), worked on in the UI lab (ui-lab.html) until they are good enough to replace the
// game's screens. Layout and information design follow HITMAN (planning: briefing + a row of loadout slots, each opening
// its choices; pause: a menu list beside the objectives and situation; result: rank, score lines and stats side by side);
// colours and type are CLEAN HANDS's own (style.css variables). The loadout rules are loadout.ts (one gun at most).
// Every class lives under .hm so the file can be imported into the game without touching its current screens.
import './menus.css';
import {SETTING_GROUPS,SETTING_DEFS,cleanSettings,defaultSettings,settingText,type Settings} from './settings';
import {INTEL_KIND,type IntelEntry,type IntelKind} from './intel';
import {blockedReason,choose,cleanLoadout,loadoutGuns,IN_CASE,type Choice,type Loadout,type LoadoutMission,type Slot as LoadoutSlot} from './loadout';

// layout (2026-12-01, 08-12 11-11, UI lab): the ground floor's rooms, so the pickup choices show where each place is
// and whether it is in a staff area (the club's map JSON has these rooms; no per-map code).
export type PlanLayout={rooms:{label:string;type:string;floor?:number;minX:number;minZ:number;maxX:number;maxZ:number}[];spawn?:{x:number;z:number}};
export type PlanMission=LoadoutMission&{title:string;targets:string[];briefing:{id:string;label:string;text:string}[];layout?:PlanLayout};
type SlotId=LoadoutSlot|'suit';
type Slot={id:SlotId|string;title:string;en:string;value:string;note:string;fixed?:boolean;muted?:boolean};
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));

export class PlanScreen{
 readonly root:HTMLElement;readonly m:PlanMission;readonly text:{eyebrow:string;agent:()=>string};plan:Loadout;slot='';
 onStart?:(l:Loadout)=>void;onLook?:()=>void;
 constructor(host:HTMLElement,m:PlanMission,text:{eyebrow:string;agent:()=>string}){
  this.m=m;this.text=text;
  this.plan=cleanLoadout(null,m);
  this.root=document.createElement('div');this.root.className='hm modal hm-plan';this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-label','作戦準備');
  this.root.innerHTML=`<section class="hm-sheet"><header class="hm-head"><div><div class="eyebrow">${esc(text.eyebrow)}</div><h2 data-id="title"></h2></div><p data-id="agent"></p></header>
<div class="hm-body"><div class="hm-brief"><h3>BRIEFING</h3><div data-id="targets"></div></div>
<div class="hm-load"><h3>LOADOUT</h3><div data-id="slots" class="hm-slots"></div><div data-id="picker" class="hm-picker" hidden></div><p data-id="guns" class="hm-guns"></p></div></div>
<footer><button data-id="look">姿を変える</button><button data-id="go" class="hm-go">作戦開始</button></footer></section>`;
  host.append(this.root);
  this.q('look').onclick=()=>this.onLook?.();this.q('go').onclick=()=>this.onStart?.(cleanLoadout(this.plan,this.m));
  this.root.addEventListener('keydown',e=>{if(e.key==='Escape'&&this.slot){e.stopPropagation();this.slot='';this.render();}});}
 private q(id:string){return this.root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;}
 get isOpen(){return this.root.classList.contains('open');}
 open(saved:unknown){this.plan=cleanLoadout(saved,this.m);this.slot='';this.q('title').textContent=this.m.title;this.q('agent').textContent=`AGENT · ${this.text.agent()}`;
  this.q('targets').innerHTML=this.m.briefing.map(b=>{const on=this.m.targets.includes(b.id);return `<article class="${on?'on':'off'}"><span>${on?'TARGET':'この版では対象外'}</span><b>${esc(b.label)}</b><p>${esc(b.text)}</p></article>`;}).join('')||'<p class="hm-empty">この版では標的はいない。建物を歩いて確かめる。</p>';
  this.render();this.root.classList.add('open');this.q('go').focus();}
 close(){this.root.classList.remove('open');}
 private label(list:Choice[],id:string,none:string){return list.find(o=>o.id===id)?.label??none;}
 slots():Slot[]{const m=this.m,p=this.plan,tool=(i:number)=>p.tools[i]??'',at=(m.pickups??[]).find(x=>x.id===p.pickup),gun=this.label(m.pistols,p.pistol,'持ち込まない');
  return [{id:'start',title:'開始地点',en:'STARTING LOCATION',value:this.label(m.starts,p.start,'—'),note:m.starts.find(s=>s.id===p.start)?.note??''},
   {id:'suit',title:'スーツ',en:'SUIT',value:this.text.agent(),note:'押すと姿を変える'},
   {id:'pistol',title:'銃',en:'WEAPON',value:p.pistol?gun:'持ち込まない',note:p.pistol?(at?`${at.label}に置いておく`:p.pickup===IN_CASE?'ケースの中に入れておく。検査では見つかる':'身につけて持ち込む。入口の検査で止められる'):'銃は1丁まで'},
   ...(m.cases?.length?[{id:'case',title:'ケース',en:'BRIEFCASE',value:this.label(m.cases,p.case,'持たない'),note:p.case?'手に持って始める':'銃を入れて持ち込める'}]:[]),
   {id:'gear0',title:'道具 1',en:'GEAR',value:this.label(m.tools,tool(0),'空き'),note:p.toolPickup?.tool===tool(0)?'持ち込み場所で回収':m.tools.find(t=>t.id===tool(0))?.note??''},
   {id:'gear1',title:'道具 2',en:'GEAR',value:this.label(m.tools,tool(1),'空き'),note:p.toolPickup?.tool===tool(1)?'持ち込み場所で回収':m.tools.find(t=>t.id===tool(1))?.note??''},
   ...m.fixedTools.map(f=>({id:'fixed-'+f.id,title:'いつも持つ',en:'STANDARD',value:f.label,note:f.note??'',fixed:true})),
   ...(m.pickups?.length?[{id:'pickup',title:'持ち込み',en:'AGENCY PICKUP',value:at?at.label:p.pickup===IN_CASE?'ケースの中':'使わない',note:!p.pistol?'先に銃を選ぶ':at?`${gun}を先に置いておく`:p.pickup===IN_CASE?`${gun}をケースに入れて持つ`:'銃を先に置いておく場所',muted:!p.pistol}]:[]),
   ...(m.toolPickupEnabled&&m.pickups?.length?[{id:'toolPickup',title:'道具の事前配置',en:'GEAR PICKUP',
    value:p.toolPickup?this.label(m.tools,p.toolPickup.tool,'—'):'使わない',
    note:p.toolPickup?this.label(m.pickups,p.toolPickup.at,'—'):'道具枠から1つ置く'}]:[])];}
 options(slot:string):{title:string;key:SlotId;items:(Choice&{why?:string})[];current:string}|null{const m=this.m,p=this.plan,why=(k:LoadoutSlot,id:string)=>blockedReason(p,m,k,id);
  if(slot==='start')return {title:'開始地点',key:'start',items:m.starts.map(s=>({...s,why:why('start',s.id)})),current:p.start};
  if(slot==='pistol')return {title:'持ち込む銃（1丁まで）',key:'pistol',items:m.pistols,current:p.pistol};
  if(slot==='case')return {title:'持って始めるケース',key:'case',items:[{id:'',label:'持たない'},...(m.cases??[])],current:p.case};
  if(slot==='gear0'||slot==='gear1'){const i=slot==='gear0'?0:1;return {title:`道具 ${i+1}`,key:slot,items:[{id:'',label:'空き'},...m.tools.map(t=>({...t,why:why(slot,t.id)}))],current:p.tools[i]??''};}
  if(slot==='toolPickup'&&m.toolPickupEnabled){
   const items=(m.pickups??[]).flatMap(at=>m.tools.map(tool=>({id:tool.id+'@'+at.id,label:tool.label,note:at.label})));
   return {title:'事前に置く道具（道具枠から1つ）',key:'toolPickup',
    items:[{id:'',label:'使わない'},...items.map(item=>({...item,why:why('toolPickup',item.id)}))],
    current:p.toolPickup?p.toolPickup.tool+'@'+p.toolPickup.at:''};
  }
  if(slot==='pickup'){const gun=this.label(m.pistols,p.pistol,'');return {title:p.pistol?`${gun}を置いておく場所（入口の検査の内側。置けるのはこの1丁だけ）`:'銃を置いておく場所（先に銃を選ぶ。銃は1丁まで）',key:'pickup',items:[{id:'',label:'使わない',note:p.pistol?'身につけて持ち込む':''},...(m.cases?.length?[{id:IN_CASE,label:'ケースの中',note:'見えないが、検査では見つかる',why:why('pickup',IN_CASE)}]:[]),...(m.pickups??[]).map(x=>({...x,why:why('pickup',x.id)}))],current:p.pickup};}
  return null;}
 /** The ground floor from above: rooms (staff areas hatched), the start and every pickup; the chosen one in red. */
 minimap(key:'pickup'|'toolPickup'){const L=this.m.layout,pk=this.m.pickups??[];if(!L||!pk.length)return '';
  const rooms=L.rooms.filter(r=>(r.floor??0)===0),x0=Math.min(...rooms.map(r=>r.minX)),z0=Math.min(...rooms.map(r=>r.minZ)),x1=Math.max(...rooms.map(r=>r.maxX)),z1=Math.max(...rooms.map(r=>r.maxZ));
  const gun=this.plan.pistol&&this.plan.pickup&&this.plan.pickup!==IN_CASE?this.plan.pickup:'',tool=this.plan.toolPickup?.at??'',chosen=key==='pickup'?gun:tool,other=key==='pickup'?tool:gun;
  const pin=(p:{id:string;x:number;z:number})=>`<g class="hm-mm-pin${p.id===chosen?' on':p.id===other?' used':''}" data-pin="${esc(p.id)}" transform="translate(${p.x-x0} ${p.z-z0})"><circle r="1.5"/><text y="4.6">${esc(p.id)}</text></g>`;
  return `<svg class="hm-minimap" viewBox="-2 -2 ${x1-x0+4} ${z1-z0+6}" role="img" aria-label="1階の見取り図：持ち込みの場所">
${rooms.map(r=>`<rect class="${r.type==='public'?'pub':'staff'}" x="${r.minX-x0}" y="${r.minZ-z0}" width="${r.maxX-r.minX}" height="${r.maxZ-r.minZ}"><title>${esc(r.label)}</title></rect>`).join('')}
${L.spawn?`<g class="hm-mm-start" transform="translate(${L.spawn.x-x0} ${L.spawn.z-z0})"><path d="M0 -1.6 L1.4 1.2 L-1.4 1.2Z"/></g>`:''}${pk.map(pin).join('')}
<text class="hm-mm-key" x="0" y="${z1-z0+3.4}">▲ 開始　▨ 職員区域</text></svg>`;}
 render(){const slots=this.q('slots'),picker=this.q('picker');
  slots.innerHTML=this.slots().map(s=>`<button class="slot${s.id===this.slot?' active':''}${s.fixed?' fixed':''}${s.muted?' muted':''}" data-slot="${s.id}" ${s.fixed?'aria-disabled="true"':''} aria-expanded="${s.id===this.slot}"><small>${s.en}</small><span>${esc(s.title)}</span><b>${esc(s.value)}</b><i>${esc(s.note)}</i></button>`).join('');
  const o=this.slot?this.options(this.slot):null;picker.hidden=!o;
  const map=o&&(o.key==='pickup'||o.key==='toolPickup')?this.minimap(o.key):'';picker.classList.toggle('with-map',!!map);
  picker.innerHTML=o?`<h4>${esc(o.title)}</h4>${map}<div class="opts">${o.items.map(i=>{const no=i.why||i.open===false;return `<button class="opt${i.id===o.current?' on':''}" data-key="${o.key}" data-value="${i.id}" ${no?'disabled':''}><b>${esc(i.label)}</b>${i.why?`<i class="why">${esc(i.why)}</i>`:i.note?`<i>${esc(i.note)}</i>`:''}</button>`;}).join('')}</div>`:'';
  const g=loadoutGuns(this.plan),at=(id:string)=>(this.m.pickups??[]).find(x=>x.id===id)?.label??id;
  this.q('guns').textContent=g.length?`持ち込む銃 1/1 — ${this.label(this.m.pistols,g[0].id,'')}（${g[0].at==='carried'?'身につける':at(g[0].at)}）`:'持ち込む銃 0/1';
  slots.querySelectorAll<HTMLButtonElement>('.slot').forEach(b=>b.onclick=()=>{const id=b.dataset.slot!;if(id==='suit'){this.onLook?.();return;}if(id.startsWith('fixed-'))return;this.slot=this.slot===id?'':id;this.render();
   if(this.slot)picker.querySelector<HTMLButtonElement>('.opt.on,.opt:not([disabled])')?.focus();});
  // Pointing at a place lights it on the map.
  const hot=(b:HTMLButtonElement|null)=>picker.querySelectorAll<SVGGElement>('.hm-mm-pin').forEach(g=>g.classList.toggle('hot',!!b&&g.dataset.pin===(b.dataset.value??'').split('@').pop()));
  picker.querySelectorAll<HTMLButtonElement>('.opt').forEach(b=>{b.addEventListener('pointerenter',()=>hot(b));b.addEventListener('focus',()=>hot(b));b.addEventListener('pointerleave',()=>hot(null));});
  picker.querySelectorAll<HTMLButtonElement>('.opt').forEach(b=>b.onclick=()=>{const k=b.dataset.key as LoadoutSlot,v=b.dataset.value!;this.plan=choose(this.plan,this.m,k,v);
   const back=this.slot;this.slot='';this.render();slots.querySelector<HTMLButtonElement>(`[data-slot="${back}"]`)?.focus();});}
}

// 2026-12-01 (11-12, UI lab): the pause side also shows the mission time and the tracked chance's next step.
export type PauseInfo={objectives:{text:string;state:string;bonus?:boolean}[];status:{text:string;en:string;tone:string}[];loadout:string;note?:string;clock?:string;tracked?:{title:string;step:string}};
export class PauseMenu{
 readonly root:HTMLElement;
 constructor(host:HTMLElement,actions:{id:string;label:string;key?:string;run:()=>void}[]){
  this.root=document.createElement('div');this.root.className='hm modal hm-pause';this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-label','一時停止');
  this.root.innerHTML=`<section class="hm-menu"><nav class="hm-list"><div class="eyebrow">PAUSED</div><h2>一時停止</h2>${actions.map(a=>`<button data-act="${a.id}">${esc(a.label)}${a.key?`<small>${a.key}</small>`:''}</button>`).join('')}</nav>
<aside class="hm-side"><p data-id="clock" class="hm-clock"></p><h3>OBJECTIVES</h3><ul data-id="obj"></ul><div data-id="tracked"></div><h3>SITUATION</h3><div data-id="status"></div><h3>LOADOUT</h3><div data-id="loadout" class="hm-loadout"></div><p data-id="note"></p></aside></section>`;
  host.append(this.root);for(const a of actions)this.root.querySelector<HTMLButtonElement>(`[data-act="${a.id}"]`)!.onclick=a.run;}
 /** A small mark after an action's name (the number of new Intel entries); empty removes it. */
 badge(id:string,text:string){const b=this.root.querySelector<HTMLElement>(`[data-act="${id}"]`);if(!b)return;b.querySelector('.hm-badge')?.remove();if(text)b.querySelector('small')?.insertAdjacentHTML('beforebegin',`<em class="hm-badge">${esc(text)}</em>`)??b.insertAdjacentHTML('beforeend',`<em class="hm-badge">${esc(text)}</em>`);}
 open(i:PauseInfo){const q=(id:string)=>this.root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  q('obj').innerHTML=i.objectives.map(o=>`<li class="${o.state}${o.bonus?' bonus':''}">${esc(o.text)}</li>`).join('');
  q('status').innerHTML=i.status.map(t=>`<span class="tag ${t.tone}">${esc(t.text)}<small>${t.en}</small></span>`).join('')||'<span class="tag dim">異常なし<small>CLEAR</small></span>';
  q('loadout').textContent=i.loadout||'なし';q('note').textContent=i.note??'';q('clock').textContent=i.clock?`ミッション時間 ${i.clock}`:'';
  q('tracked').innerHTML=i.tracked?`<h3>OPPORTUNITY</h3><div class="hm-track"><b>${esc(i.tracked.title)}</b><span>${esc(i.tracked.step)}</span></div>`:'';
  this.root.classList.add('open');this.root.querySelector<HTMLButtonElement>('.hm-list button')?.focus();}
 close(){this.root.classList.remove('open');}
}

// 2026-12-01 (10-05 10-13 11-13, UI lab): optional pages from result-report.ts — a note under each score line, the ghost
// conditions and the run's timeline, and on a failure the cause, what led to it and what to try next.
export type ResultInfo={eyebrow:string;title:string;rank:string;text:string;lines:{label:string;count:string;points:number|string;cls?:string;note?:string}[];stats:[string,string][];
 ghost?:{label:string;ok:boolean;note:string}[];timeline?:{time:string;text:string;tone:string}[];cause?:{title:string;text:string;lead:string[];next:string[]}};
export class ResultScreen{
 readonly root:HTMLElement;page='score';
 /** Shows one page of the result (score, run, cause) when it has more than one. */
 showPage(id:string){this.root.querySelector<HTMLButtonElement>(`[data-tab="${id}"]`)?.click();}
 constructor(host:HTMLElement,actions:{id:string;label:string;run:()=>void}[]){
  this.root=document.createElement('div');this.root.className='hm modal hm-result';this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-label','結果');
  this.root.innerHTML=`<section class="hm-res"><div class="eyebrow" data-id="eyebrow"></div><div class="hm-res-head"><h2 data-id="title"></h2><div class="hm-rank" data-id="rank" aria-label="ランク"></div></div><p data-id="text"></p>
<nav data-id="tabs" class="hm-tabs" hidden></nav><table data-id="lines" class="hm-lines" data-page="score"></table><dl data-id="stats" class="hm-stats" data-page="score"></dl>
<div data-id="ghost" class="hm-res-page" data-page="run" hidden></div><div data-id="cause" class="hm-res-page" data-page="cause" hidden></div><footer>${actions.map(a=>`<button data-act="${a.id}">${esc(a.label)}</button>`).join('')}</footer></section>`;
  host.append(this.root);for(const a of actions)this.root.querySelector<HTMLButtonElement>(`[data-act="${a.id}"]`)!.onclick=a.run;}
 open(r:ResultInfo){const q=(id:string)=>this.root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  q('eyebrow').textContent=r.eyebrow;q('title').textContent=r.title;q('rank').textContent=r.rank;q('rank').dataset.rank=r.rank;q('text').textContent=r.text;
  q('lines').innerHTML=r.lines.map(l=>`<tr class="${l.cls??''}"><th>${esc(l.label)}${l.note?`<small>${esc(l.note)}</small>`:''}</th><td>${esc(l.count)}</td><td>${typeof l.points==='number'?(l.points>0&&l.cls!=='total'?'+':'')+l.points.toLocaleString():esc(l.points)}</td></tr>`).join('');
  q('stats').innerHTML=r.stats.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  q('ghost').innerHTML=r.ghost||r.timeline?`<div><h3>GHOST</h3><ul class="hm-ghost">${(r.ghost??[]).map(g=>`<li class="${g.ok?'ok':'no'}">${esc(g.label)}<small>${esc(g.note)}</small></li>`).join('')}</ul></div>
<div><h3>TIMELINE</h3><ol class="hm-timeline">${(r.timeline??[]).map(t=>`<li class="${esc(t.tone)}"><time>${esc(t.time)}</time>${esc(t.text)}</li>`).join('')||'<li class="note">記録なし</li>'}</ol></div>`:'';
  q('cause').innerHTML=r.cause?`<div><h3>LEAD-UP · 直前の出来事</h3><ol class="hm-timeline">${r.cause.lead.map(x=>`<li class="bad">${esc(x)}</li>`).join('')}</ol></div>
<div><h3>NEXT TIME</h3><ul class="hm-next">${r.cause.next.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
  const pages:[string,string][]=[...(r.cause?[['cause','原因'] as [string,string]]:[]),['score','スコア'],...(r.ghost||r.timeline?[['run','ゴースト・経過'] as [string,string]]:[])];
  const tabs=q('tabs');tabs.hidden=pages.length<2;
  tabs.innerHTML=pages.map(([id,label])=>`<button data-tab="${id}">${label}</button>`).join('');
  const show=(id:string)=>{this.page=id;for(const el of this.root.querySelectorAll<HTMLElement>('[data-page]'))el.hidden=el.dataset.page!==id;for(const b of tabs.querySelectorAll<HTMLButtonElement>('button'))b.setAttribute('aria-pressed',String(b.dataset.tab===id));};
  tabs.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.onclick=()=>show(b.dataset.tab!));show(pages[0][0]);
  this.root.classList.add('open');this.root.querySelector<HTMLButtonElement>('footer button:last-child')?.focus();}
 close(){this.root.classList.remove('open');}
}

// 2026-12-01 (09-08 09-17 11-14, UI lab): the Intel page — everything overheard or read, grouped by the chance it opens,
// filterable by kind, with the chances still unknown and where their rumour is. Data from intel.ts's IntelLedger.
export type IntelInfo={groups:{id:string;title:string;status:string;entries:(IntelEntry&{clock:string})[]}[];missing:{title:string;rumor:string}[]};
export class IntelPanel{
 readonly root:HTMLElement;filter:IntelKind|''='';private info:IntelInfo={groups:[],missing:[]};
 constructor(host:HTMLElement,onClose:()=>void){
  this.root=document.createElement('div');this.root.className='hm modal hm-intel';this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-label','Intel');
  this.root.innerHTML=`<section class="hm-intel-sheet"><header class="hm-head"><div><div class="eyebrow">INTEL</div><h2>手がかり</h2></div><p data-id="count"></p></header>
<nav class="hm-tabs" data-id="filters">${(['',...Object.keys(INTEL_KIND)] as (IntelKind|'')[]).map(k=>`<button data-kind="${k}">${k?INTEL_KIND[k]:'すべて'}</button>`).join('')}</nav>
<div class="hm-intel-list" data-id="list"></div><footer><button data-id="close">戻る · Esc</button></footer></section>`;
  host.append(this.root);
  this.root.querySelector<HTMLButtonElement>('[data-id="close"]')!.onclick=onClose;
  this.root.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach(b=>b.onclick=()=>{this.filter=b.dataset.kind as IntelKind|'';this.render();});
  this.root.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}});}
 open(info:IntelInfo){this.info=info;this.render();this.root.classList.add('open');this.root.querySelector<HTMLButtonElement>('[data-id="close"]')!.focus();}
 close(){this.root.classList.remove('open');}
 render(){const q=(id:string)=>this.root.querySelector<HTMLElement>(`[data-id="${id}"]`)!,all=this.info.groups.flatMap(g=>g.entries);
  q('count').textContent=`${new Set(all.map(e=>e.id)).size} 件${all.some(e=>!e.read)?` · 新しい ${new Set(all.filter(e=>!e.read).map(e=>e.id)).size}`:''}`;
  this.root.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===this.filter)));
  const groups=this.info.groups.map(g=>({...g,entries:g.entries.filter(e=>!this.filter||e.kind===this.filter)})).filter(g=>g.entries.length);
  q('list').innerHTML=groups.map(g=>`<article class="hm-intel-group"><h4>${esc(g.title)}${g.status?`<span>${esc(g.status)}</span>`:''}</h4>${g.entries.map(e=>`<div class="hm-intel-item${e.read?'':' new'}"><small>${INTEL_KIND[e.kind]}${e.where?` · ${esc(e.where)}`:''} · ${esc(e.clock)}${e.read?'':' · NEW'}</small><b>${esc(e.title)}</b>${e.lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`).join('')}</article>`).join('')
   +(this.info.missing.length&&!this.filter?`<article class="hm-intel-group missing"><h4>まだ手がかりがない</h4>${this.info.missing.map(m=>`<div class="hm-intel-item"><b>${esc(m.title)}</b><p>手がかり：${esc(m.rumor)}</p></div>`).join('')}</article>`:'')
   ||'<p class="hm-empty">まだ何も聞いていない。人の話に耳を傾ける。</p>';}
}

// 2026-12-01 (11-16, UI lab): settings from settings.ts. Steps with − and ＋ (no sliders: easier with a finger),
// toggles and choices as buttons, all at least 44px. Changes are handed to onChange at once; the panel never stores.
export class SettingsPanel{
 readonly root:HTMLElement;values:Settings=defaultSettings();
 constructor(host:HTMLElement,onChange:(s:Settings)=>void,onClose:()=>void){
  this.root=document.createElement('div');this.root.className='hm modal hm-settings';this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-label','設定');
  this.root.innerHTML=`<section class="hm-set-sheet"><header class="hm-head"><div><div class="eyebrow">OPTIONS</div><h2>設定</h2></div><p>変えるとすぐに反映</p></header>
<div class="hm-set-body">${SETTING_GROUPS.map(g=>`<div class="hm-set-group"><h3>${g.en}</h3>${g.items.map(d=>`<div class="hm-set-row" data-setting="${d.id}"><div><b>${esc(d.label)}</b>${d.note?`<small>${esc(d.note)}</small>`:''}</div><div class="hm-set-ctl"></div></div>`).join('')}</div>`).join('')}</div>
<footer><button data-id="reset">標準に戻す</button><button data-id="close" class="hm-go">戻る · Esc</button></footer></section>`;
  host.append(this.root);
  const set=(id:string,v:number|boolean|string)=>{this.values=cleanSettings({...this.values,[id]:v});this.render();onChange(this.values);};
  this.root.addEventListener('click',e=>{const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-set]');if(!b)return;const d=SETTING_DEFS.find(x=>x.id===b.dataset.set)!,v=this.values[d.id];
   if(d.kind==='range')set(d.id,(v as number)+(b.dataset.dir==='+'?d.step:-d.step));else if(d.kind==='toggle')set(d.id,!v);else set(d.id,b.dataset.value!);});
  this.root.querySelector<HTMLButtonElement>('[data-id="reset"]')!.onclick=()=>{this.values=defaultSettings();this.render();onChange(this.values);};
  this.root.querySelector<HTMLButtonElement>('[data-id="close"]')!.onclick=onClose;
  this.root.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}});}
 open(values:Settings){this.values=cleanSettings(values);this.render();this.root.classList.add('open');this.root.querySelector<HTMLButtonElement>('button[data-set]')?.focus();}
 close(){this.root.classList.remove('open');}
 render(){for(const d of SETTING_DEFS){const ctl=this.root.querySelector<HTMLElement>(`[data-setting="${d.id}"] .hm-set-ctl`)!,v=this.values[d.id];
  ctl.innerHTML=d.kind==='range'?`<button data-set="${d.id}" data-dir="-" aria-label="${esc(d.label)}を下げる" ${v===d.min?'disabled':''}>−</button><output>${settingText(d,v)}</output><button data-set="${d.id}" data-dir="+" aria-label="${esc(d.label)}を上げる" ${v===d.max?'disabled':''}>＋</button>`
   :d.kind==='toggle'?`<button data-set="${d.id}" aria-pressed="${v}" class="hm-toggle">${settingText(d,v)}</button>`
   :d.options.map(o=>`<button data-set="${d.id}" data-value="${o.id}" aria-pressed="${o.id===v}">${esc(o.label)}</button>`).join('');}}
}
