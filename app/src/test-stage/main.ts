// 2026-11-10 (Issue #1): a second, small map run by the same engine as the club, with NPC ids, rooms, props, exits and a
// safe room the club does not have. It has no code of its own beyond wiring engine parts to its data: if a feature
// only works with club ids, it breaks here. Open it at http://127.0.0.1:8796/test-stage.html (after npm run build:all).
import {runGame,type GameDef} from '../engine/game';
import {buildGameMap,type MapLayout} from '../map-layout';
import layout from '../data/test-stage-layout.json';
import schedule from '../data/test-stage-schedule.json';
import stage from '../data/test-stage-mission.json';
import dialogue from '../data/test-stage-dialogue.json';
// Rules, looks, weapons and items are shared game settings, not the club's map.
import look from '../data/club-look.json';
// 2026-12-01: the stage's own light over the day (engine/ambience.ts timeOfDay) on top of the shared look.
import stageLook from '../data/test-stage-look.json';
import rules from '../data/club-rules.json';
import combat from '../data/club-combat.json';
import detection from '../data/club-detection.json';
import crowd from '../data/club-crowd.json';
import clubMission from '../data/club-mission.json';
import {DataScript,type ScriptData} from '../engine/data-script';
import type {CrowdData} from '../engine/crowd';

const map=buildGameMap(layout as unknown as MapLayout&Record<string,unknown>,{section:{id:'test',label:'検証ステージ',surface:'carpet'}});
const stageRules={...rules,m4:{...rules.m4,uniformModels:{...rules.m4.uniformModels,...stage.uniformModels}}};
const mission={title:'検証ステージ',targets:['host'],briefing:[{id:'host',label:'主催者',text:'主催者を排除して正面玄関から出る。'}],
 tools:clubMission.tools,toolSlots:clubMission.toolSlots,fixedTools:clubMission.fixedTools,pistols:clubMission.pistols,
 starts:[{id:'T1',label:'正面玄関',open:true,note:'ロビーから入る'}],pickups:[],cases:clubMission.cases,cleaners:[],devices:[]};

runGame({
 map,schedule,mission,look:{...look,ambience:{...look.ambience,...stageLook.ambience}} as GameDef['look'],rules:stageRules as GameDef['rules'],
 detection:{...detection,worldItems:layout.worldItems,blend:[],monitor:{...detection.monitor,id:''}},
 combat:{...combat,placed:[]},dialogue,actions:{radius:1.3,clothes:[],acts:[]},chances:{},
 crowd:{...crowd,places:[]} as CrowdData,
 // Everything the test stage's script does is data (test-stage-mission.json), run by the same engine part as the club.
 createScript:c=>new DataScript(c,c.chances,stage as unknown as ScriptData),
 text:{
  mapTitle:'TEST',mapLabel:'検証ステージ',pause:'検証用の小さな地図です。',help:'<h2>検証ステージ</h2><p>クラブと同じエンジンで、クラブにない人物・部屋・はしごを動かします。</p>',
  prepEyebrow:'検証ステージ · 準備',loadSmall:'検証ステージ',loading:'検証ステージを準備しています。',brief:'主催者を排除して脱出してください。',
  targetDown:'ターゲットを排除した。正面玄関（X）から脱出する。',venue:'会場',hint:'奥の部屋と作業場は職員区画。照明係は作業場のはしごで上の通路へ上がる。',
 },
});
