// 2026-12-01 (ROADMAP2 11-16, UI lab only): the player's settings — what each one is, its range and default, and how
// a saved copy is read back (anything missing or out of range falls back to the default). The game does not read it
// yet; the lab stores it under its own key so nothing the game keeps is touched. Controller and accessibility options
// beyond these are a research item (11-18) and are not here.
export type SettingDef=
 {id:string;label:string;note:string;kind:'range';min:number;max:number;step:number;default:number;unit?:string}|
 {id:string;label:string;note:string;kind:'toggle';default:boolean}|
 {id:string;label:string;note:string;kind:'choice';options:{id:string;label:string}[];default:string};

export const SETTING_GROUPS:{title:string;en:string;items:SettingDef[]}[]=[
 {title:'カメラ',en:'CAMERA',items:[
  {id:'lookSpeed',label:'視点の速さ',note:'マウスと指で向きを変える速さ',kind:'range',min:.3,max:2.5,step:.1,default:1,unit:'倍'},
  {id:'invertY',label:'上下を反転',note:'上に動かすと下を向く',kind:'toggle',default:false},
  {id:'shake',label:'画面の揺れ',note:'撃った時・倒れた時の揺れ',kind:'toggle',default:true}]},
 {title:'画面',en:'DISPLAY',items:[
  {id:'hudScale',label:'HUD の大きさ',note:'状況・地図・持ち物の列',kind:'choice',options:[{id:'small',label:'小'},{id:'normal',label:'標準'},{id:'large',label:'大'}],default:'normal'},
  {id:'subtitles',label:'字幕',note:'人の話を文字で出す',kind:'toggle',default:true},
  {id:'subtitleSize',label:'字幕の大きさ',note:'',kind:'choice',options:[{id:'small',label:'小'},{id:'normal',label:'標準'},{id:'large',label:'大'}],default:'normal'}]},
 {title:'音',en:'AUDIO',items:[
  {id:'volume',label:'全体の音量',note:'',kind:'range',min:0,max:100,step:5,default:80,unit:'%'},
  {id:'effects',label:'効果音',note:'足音・操作音・銃声',kind:'range',min:0,max:100,step:5,default:100,unit:'%'}]},
];
export const SETTING_DEFS=SETTING_GROUPS.flatMap(g=>g.items);
export type Settings=Record<string,number|boolean|string>;
export const SETTINGS_KEY='clean-hands-ui-lab-settings';

export const defaultSettings=():Settings=>Object.fromEntries(SETTING_DEFS.map(d=>[d.id,d.default]));

/** A saved copy made safe: unknown keys dropped, wrong types and out-of-range numbers back to the default or the edge. */
export function cleanSettings(raw:unknown):Settings{
 const src=raw&&typeof raw==='object'?raw as Record<string,unknown>:{},out=defaultSettings();
 for(const d of SETTING_DEFS){const v=src[d.id];
  if(d.kind==='range'&&typeof v==='number'&&Number.isFinite(v))out[d.id]=Math.min(d.max,Math.max(d.min,Math.round(v/d.step)*d.step));
  else if(d.kind==='toggle'&&typeof v==='boolean')out[d.id]=v;
  else if(d.kind==='choice'&&typeof v==='string'&&d.options.some(o=>o.id===v))out[d.id]=v;}
 for(const d of SETTING_DEFS)if(d.kind==='range')out[d.id]=+(out[d.id] as number).toFixed(3);
 return out;
}
export function loadSettings(store?:Pick<Storage,'getItem'>):Settings{try{const s=store?.getItem(SETTINGS_KEY);return cleanSettings(s?JSON.parse(s):null);}catch{return defaultSettings();}}
export function saveSettings(s:Settings,store?:Pick<Storage,'setItem'>){try{store?.setItem(SETTINGS_KEY,JSON.stringify(cleanSettings(s)));return true;}catch{return false;}}
export function settingText(d:SettingDef,v:number|boolean|string){return d.kind==='range'?`${v}${d.unit??''}`:d.kind==='toggle'?(v?'オン':'オフ'):d.options.find(o=>o.id===v)?.label??String(v);}
