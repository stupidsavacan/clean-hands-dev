import {runGame,type GameDef} from '../engine/game';
import {DataScript,type ScriptData} from '../engine/data-script';
import {assertMapLayout,buildGameMap} from '../map-layout';
import layout from '../data/ferry-layout.json';
import schedule from '../data/ferry-schedule.json';
import mission from '../data/ferry-mission.json';
import dialogue from '../data/ferry-dialogue.json';
import chances from '../data/ferry-chances.json';
import stageLook from '../data/ferry-look.json';
import detection from '../data/ferry-detection.json';
import look from '../data/club-look.json';
import rules from '../data/club-rules.json';
import combat from '../data/club-combat.json';
import crowd from '../data/club-crowd.json';
import type {CrowdData} from '../engine/crowd';
import {decorate} from './scenery';

assertMapLayout(layout);
const map=buildGameMap(layout,{section:{id:'ferry',label:'フェリー',surface:'service'}});
const stageRules={...rules,schedule:{...rules.schedule,...mission.scheduleRules},disguises:{...rules.disguises,...mission.disguises,bodyguard:{...rules.disguises.bodyguard,regulated:'allow'}},m4:{...rules.m4,uniformModels:{...rules.m4.uniformModels,...mission.uniformModels}}};
const script:ScriptData=mission;
runGame({
 map,schedule,mission,look:{...look,...stageLook,ambience:{contactShadows:look.ambience.contactShadows,deviceLamps:true,faces:true}} as GameDef['look'],
 rules:stageRules as GameDef['rules'],detection:detection as GameDef['detection'],
 combat:{...combat,placed:[]},
 dialogue,actions:{radius:1.3,clothes:[],acts:[]},chances,crowd:{...crowd,places:[]} as CrowdData,
 createScript:c=>new DataScript(c,c.chances,script,{clothes:mission.clothes}),
 decorate,
 text:{
  mapTitle:'NIGHT CROSSING',mapLabel:'フェリー',pause:'夜行便',help:'<h2>夜行便</h2><p>甲板と船内を探索し、二人の標的を追う。</p>',
  prepEyebrow:'フェリー · 準備',loadSmall:'フェリー',loading:'夜行便を準備しています',brief:'二等客室から船内へ。会長と密輸の仲介人を探す。',
  targetDown:'標的を排除した。救命艇か舷門へ。',venue:'フェリー',hint:'客用階段、外の階段、船員通路から上の甲板へ。',
 },
});
