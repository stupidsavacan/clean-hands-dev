// 2026-12-01 (ROADMAP2 03-08 03-11 11-09, UI lab only): which action a key does when several are in reach, and why the
// others are not offered. The game still picks its one prompt in engine/game.ts (a fixed chain of ??); this is the rule
// the UI lab shows, written so the game can hand it the same candidates later.
//
// - One action per key. The one in progress keeps its key (nothing else on that key is offered until it ends).
// - Otherwise the highest rank wins (ACTION_RANK, the order game.ts already uses), then the nearest.
// - The rest on that key are listed as "others" (face them or step closer to choose them), at most two.
// - A blocked action is shown with its reason when it would have won its key, or when nothing else uses that key.
// - An action people would see as illegal says who is watching (the "you will be seen" reason).
export type ActionCandidate={
 id:string;key:string;label:string;
 // A kind from ACTION_RANK, or a number for a one-off.
 kind:keyof typeof ACTION_RANK|number;
 distance?:number;
 // Why it cannot be done now ("鍵がかかっている。鍵かバールが要る"); empty or missing when it can.
 blocked?:string;
 // Seconds to hold (0 or missing: a press) and how far a hold has gone (0..1).
 hold?:number;progress?:number;
 // Seen doing this, it is illegal: the people who would see it now.
 illegal?:boolean;watchers?:string[];
};
export type PromptLine={id:string;key:string;label:string;hold:number;progress:number;warning:string};
export type PromptView={
 // One per key, highest rank first.
 lines:PromptLine[];
 // Other actions on a key that is already used: what to do to pick them instead.
 others:{key:string;label:string;how:string}[];
 // Actions that would have been offered, with the reason they are not.
 blocked:{key:string;label:string;reason:string}[];
 // A hold is running: nothing else may start.
 locked:boolean;
};

// The order engine/game.ts uses today (line "s.prompt=..."): carrying a body first, then the disguise check, the body,
// a dropped gun, the stage's own holds, items, doors, devices, hiding and blending.
export const ACTION_RANK={
 restart:100,drag:90,disguise_check:85,body:80,chance:75,pickup_weapon:70,pickup_item:60,door:50,device:40,ladder:45,hide:30,blend:20,info:10,
} as const;
const rankOf=(c:ActionCandidate)=>typeof c.kind==='number'?c.kind:ACTION_RANK[c.kind];
const order=(a:ActionCandidate,b:ActionCandidate)=>rankOf(b)-rankOf(a)||(a.distance??0)-(b.distance??0)||a.id.localeCompare(b.id);

export function warningFor(c:ActionCandidate){
 if(!c.illegal)return '';
 const w=c.watchers??[];
 if(!w.length)return '違法な行動。今は誰にも見られていない';
 const names=[...new Map(w.map(n=>[n,w.filter(x=>x===n).length])).entries()].map(([n,k])=>k>1?`${n}${k}人`:n).join('、');
 return `違法な行動。${names}に見られる`;
}

export function resolvePrompts(candidates:ActionCandidate[]):PromptView{
 const running=candidates.filter(c=>!c.blocked&&(c.progress??0)>0).sort(order)[0];
 const line=(c:ActionCandidate):PromptLine=>({id:c.id,key:c.key,label:c.label,hold:c.hold??0,progress:c.progress??0,warning:warningFor(c)});
 if(running)return {lines:[line(running)],others:[],blocked:[],locked:true};
 const keys=[...new Set(candidates.map(c=>c.key))];
 const lines:PromptLine[]=[],others:PromptView['others']=[],blocked:PromptView['blocked']=[];
 for(const key of keys){
  const all=candidates.filter(c=>c.key===key).sort(order),open=all.filter(c=>!c.blocked),win=open[0];
  if(win)lines.push(line(win));
  for(const c of open.slice(1,3))others.push({key,label:c.label,how:(c.distance??0)>(win!.distance??0)?'近づくか向きを変えると選べる':'向きを変えると選べる'});
  for(const c of all.filter(c=>c.blocked))if(!win||rankOf(c)>=rankOf(win))blocked.push({key,label:c.label,reason:c.blocked!});
 }
 const rankOfLine=(l:PromptLine)=>rankOf(candidates.find(c=>c.id===l.id)!);
 lines.sort((a,b)=>rankOfLine(b)-rankOfLine(a));
 return {lines,others,blocked:blocked.slice(0,2),locked:false};
}

// The words a locked door shows (doors.ts says only "施錠"): what would open it.
export function lockedDoorReason(door:{label:string;key?:string},keyLabel?:string,crowbar=true){
 const ways=[door.key?`${keyLabel??'鍵'}`:'',crowbar?'バール':''].filter(Boolean);
 return ways.length?`${door.label}は施錠。${ways.join('か')}が要る`:`${door.label}は施錠。こちらからは開けられない`;
}
