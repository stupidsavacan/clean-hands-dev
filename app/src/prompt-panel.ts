// 2026-12-01 (UI lab only): draws action-prompts.ts's PromptView at the bottom centre, as HITMAN places its context
// prompts: one row per key, a hold bar, the warning when the act is illegal and someone would see it, the other actions
// on the same key, and the blocked ones with their reason. Keys read as the keyboard letter on PC and as the touch
// button's name on iPad (controls.ts), so the prompt names the button the player actually has.
import './menus.css';
import {CONTROLS} from './controls.ts';
import type {PromptView} from './action-prompts.ts';

const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
export function keyCap(code:string,touch:boolean){
 const c=CONTROLS.find(x=>x.code===code);
 if(touch&&c?.touch)return c.touch.label;
 return code.replace(/^Key/,'').replace(/^Digit/,'').replace(/^Shift(Left|Right)$/,'Shift');
}

export class PromptPanel{
 readonly root:HTMLElement;
 constructor(host:HTMLElement){this.root=document.createElement('div');this.root.className='hm hm-prompt';this.root.setAttribute('aria-live','polite');host.append(this.root);}
 show(v:PromptView,touch=false){
  // The same warning on several rows (one set of watchers) is said once, under the last of them.
  const last=new Map(v.lines.map((l,i)=>[l.warning,i]));
  const row=(l:PromptView['lines'][number],i:number)=>`<div class="hm-p-row${l.warning?' warn':''}" data-id="${esc(l.id)}"><kbd>${esc(keyCap(l.key,touch))}</kbd><b>${l.hold?'長押し ':''}${esc(l.label)}</b>${l.hold?`<span class="hm-p-bar"><i style="width:${Math.round(l.progress*100)}%"></i></span>`:''}${l.warning&&last.get(l.warning)===i?`<em>${esc(l.warning)}</em>`:''}</div>`;
  this.root.innerHTML=v.lines.map(row).join('')
   +(v.blocked.length?`<div class="hm-p-blocked">${v.blocked.map(b=>`<div class="hm-p-row no"><kbd>${esc(keyCap(b.key,touch))}</kbd><b>${esc(b.label)}</b><em>${esc(b.reason)}</em></div>`).join('')}</div>`:'')
   +(v.others.length?`<p class="hm-p-others">ほかに：${v.others.map(o=>`${esc(o.label)}（${esc(o.how)}）`).join(' · ')}</p>`:'')
   +(v.locked?'<p class="hm-p-others">終わるまでほかの操作はできない。離すと中断。</p>':'');
  this.root.hidden=!v.lines.length&&!v.blocked.length;
 }
}
