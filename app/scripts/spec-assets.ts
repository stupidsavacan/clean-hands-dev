// 2026-12-02: the model ledger docs/ASSETS.md, made from what is in assets/ (spec-docs.ts writes it). Look here before
// making a model: the 12/02 modeling run remade a wire that assets/wire already had, because nothing listed it.
// tests/assets.test.ts fails when the page is out of date or when a new model takes a name another folder already uses.
import {readdirSync,readFileSync,statSync} from 'node:fs';

const repo=new URL('../../',import.meta.url);
const NPC_DATA=new URL('../src/npc-data.ts',import.meta.url);

/** Each folder of assets/: how its models are made, how they reach the game, and where to look at them. */
export const FOLDERS:Record<string,{what:string;make:string;game:string;lab:string}>={
 characters:{what:'人物（NPC・変装・客）。服装レシピから作る',make:'`assets/characters/source`（服装ラボのレシピ。README）',game:'`scripts/embed-npcs.mjs` → `src/npc-data.ts`。club_*・test_* は `src/engine/event-outfits.ts` が直接読む',lab:'服装ラボ'},
 'player-wardrobe':{what:'主人公（07）の体・髪・服',make:'`source/build_player_wardrobe.py`（Blender）',game:'`scripts/embed-npcs.mjs` → `src/player-data.ts`',lab:'服装ラボ・アニメーションラボ'},
 outfits:{what:'服装ラボの部品の元（07 の上着）',make:'`agent07-jacket/build_jacket.py`',game:'服装ラボだけ',lab:'服装ラボ'},
 items:{what:'持ち物（道具・近接武器・投げる物）',make:'`source/build_items.py`（Blender。README）',game:'`scripts/embed-items.mjs` → `src/item-data.ts`',lab:'持ち物ラボ'},
 briefcase:{what:'ブリーフケース（ふたが開く）。items の briefcase より優先',make:'`source/`',game:'`scripts/embed-items.mjs`（OWN）',lab:'持ち物ラボ'},
 toolbox:{what:'工具箱。items の toolbox より優先',make:'`source/`',game:'`scripts/embed-items.mjs`（OWN）',lab:'持ち物ラボ'},
 guns:{what:'銃（作り込み版）',make:'`source/`',game:'`scripts/embed-guns.mjs` → `src/gun-data.ts`（hd）',lab:'アニメーションラボ'},
 'guns-simple':{what:'銃（簡易版。ゲームの既定）',make:'`source/`',game:'`scripts/embed-guns.mjs`（simple）・`embed-combat.mjs`（麻酔銃）',lab:'アニメーションラボ'},
 'm55-combat':{what:'撃ち合い：警備の拳銃・消音ピストル・突撃銃・短機関銃・弾・銃口の火・車・木箱・プランター・カウンター',make:'`source/`（Blender）',game:'`scripts/embed-combat.mjs` → `src/combat-data.ts`',lab:'戦闘ラボ'},
 props:{what:'仕草と設備の小物（テレビ・ラジカセ・掃除機・シンク・遺体袋・保管箱など）',make:'`source/build_props.py`（Blender。README）',game:'`scripts/embed-props.mjs` → `src/prop-data.ts`',lab:'アニメーションラボ'},
 wire:{what:'M3 のワイヤー（巻いた形・張った形の2つ）',make:'`build_wire.py`',game:'使われていない（モデル図鑑だけ）',lab:'モデル図鑑'},
 locker:{what:'ロッカー',make:'—',game:'使われていない（モデル図鑑だけ）',lab:'モデル図鑑'},
};
/** Models with the same name in two folders, and why. A new pair not listed here fails tests/assets.test.ts. */
export const SAME_NAME:Record<string,string>={
 briefcase:'items のものは古い簡易版。ゲームは assets/briefcase を使う',
 toolbox:'items のものは古い簡易版。ゲームは assets/toolbox を使う',
 wire:'ゲームは items の wire（2026-12-02）。assets/wire は前の M3 の物で、図鑑だけ。どちらかにまとめる（未決）',
 compact_smg:'guns（作り込み）と guns-simple（簡易）の2組を意図して持つ',hunting_rifle:'同上',machine_pistol:'同上',revolver:'同上',
 shotgun:'同上',shotgun_short:'同上',sniper_rifle:'同上',tranq_pistol:'同上',
};
/** Model folders outside this repo (2026-12-02 survey). The game no longer reads any of them. */
export const OUTSIDE:[string,string][]=[
 ['outputs/character-revision','人物の前の作業場所（Astra の再制作、blend・作業画像 290MB）。モデル32体は assets/characters と同じ中身。blend はここにだけある'],
 ['outputs/player-wardrobe','主人公の前の作業場所。モデル・作り方・blend は assets/player-wardrobe に写した'],
 ['outputs/repaired','11/01 ごろの修理版の人物・小物（モデル図鑑が読む）'],
 ['outputs/models、outputs/baseline-20261031-1034','10/31 の基準モデル（モデル図鑑が読む）'],
 ['outputs/protagonist-studies-20261028、astra-*、emma-*、lowpoly-women-study、claude-spa-attendant','人物の試作（モデル図鑑が読む）'],
 ['outputs/m6-observatory','未マージの天文台の舞台（ブランチ stage/observatory）'],
 ['Documents/clean-hands','11/03 の配布用リポジトリ（stupidsavacan/clean-hands）。models/ の下に未コミットの銃・持ち物がある'],
];

type Row={folder:string;id:string;path:string;bytes:number};
function walk(dir:URL,out:string[]=[]){for(const e of readdirSync(dir,{withFileTypes:true})){const u=new URL(e.name+(e.isDirectory()?'/':''),dir);if(e.isDirectory())walk(u,out);else if(e.name.endsWith('.glb'))out.push(u.pathname);}return out;}
export function assetRows():Row[]{
 const root=new URL('assets/',repo),base=decodeURIComponent(new URL(repo).pathname);
 return walk(root).map(p=>decodeURIComponent(p)).map(p=>{const rel=p.slice(base.length),parts=rel.split('/');
  return {folder:parts[1],id:parts.at(-1)!.replace(/\.glb$/,''),path:rel,bytes:statSync(new URL(rel,repo)).size};}).sort((a,b)=>a.folder.localeCompare(b.folder)||a.path.localeCompare(b.path));
}
export function sameNames(rows=assetRows()){const by=new Map<string,Set<string>>();for(const r of rows){if(r.path.includes('/unused-reverted/'))continue;(by.get(r.id)??by.set(r.id,new Set()).get(r.id)!).add(r.folder);}
 return [...by].filter(([,f])=>f.size>1).map(([id,f])=>({id,folders:[...f].sort()}));}

function use(r:Row,npc:Set<string>){
 if(r.path.includes('/unused-reverted/'))return '使わない（戻した物）';
 if(r.folder==='characters'){if(/^(club|test)_/.test(r.id))return 'ゲーム（舞台の衣装）';if(r.path.includes('/models/')&&npc.has(r.id))return 'ゲーム';return '服装ラボ';}
 if(r.folder==='items'&&(r.id==='briefcase'||r.id==='toolbox'))return '使わない（専用版がある）';
 return FOLDERS[r.folder]?.game.startsWith('使われていない')?'図鑑だけ':FOLDERS[r.folder]?.game==='服装ラボだけ'?'服装ラボ':'ゲーム';
}
const kb=(n:number)=>n<1024*1024?`${Math.round(n/1024)} KB`:`${(n/1024/1024).toFixed(1)} MB`;

export function assetsMarkdown(){
 const rows=assetRows(),npc=new Set([...readFileSync(NPC_DATA,'utf8').matchAll(/^ "([^"]+)":/gm)].map(m=>m[1]));
 const folders=[...new Set(rows.map(r=>r.folder))];
 return ['# モデルの台帳','',
  'このページは `assets/` の中身から `app/scripts/spec-assets.ts` が作っています（`npm run docs`）。',
  '','**モデルを作る・直す前に、ここで同じ物がないか探してください。** 同じ名前のモデルが別のフォルダにできると `tests/assets.test.ts` が落ちます（2026-12-02：前からあったワイヤーを作り直してしまったため）。','',
  '## フォルダごとの作り方とゲームへの入り方','','| フォルダ | 中身 | 作り方 | ゲームへの入り方 | 見る所 | 数 |','|---|---|---|---|---|---|',
  ...folders.map(f=>{const d=FOLDERS[f];return `| \`assets/${f}\` | ${d?.what??'（説明なし）'} | ${d?.make??'—'} | ${d?.game??'—'} | ${d?.lab??'—'} | ${rows.filter(r=>r.folder===f).length} |`;}),'',
  '## 同じ名前のモデル','','| 名前 | フォルダ | わけ |','|---|---|---|',
  ...sameNames(rows).map(s=>`| \`${s.id}\` | ${s.folders.join('・')} | ${SAME_NAME[s.id]??'**未登録**'} |`),'',
  '## リポジトリの外にあるモデル','','ゲームのビルドはどれも読みません（2026-12-02 から）。モデル図鑑（`src/model-gallery-manifest.ts`）は一部を読みます。','','| 場所 | 中身 |','|---|---|',
  ...OUTSIDE.map(([p,w])=>`| ${p} | ${w} |`),'',
  `## すべてのモデル（${rows.length}）`,'','| フォルダ | 名前 | 使われ方 | 大きさ | パス |','|---|---|---|---|---|',
  ...rows.map(r=>`| ${r.folder} | \`${r.id}\` | ${use(r,npc)} | ${kb(r.bytes)} | \`${r.path}\` |`),''].join('\n');
}
