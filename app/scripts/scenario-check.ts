// 2026-12-01: the scenario check without a browser (src/map-editor/scenario-checks.ts).
//   npm run scenario:check                       -> every map that has a data script
//   npm run scenario:check -- --map test-stage   -> one map
//   npm run scenario:check -- --json             -> the same as JSON
//   npm run scenario:check -- --fast             -> skip the walking checks (no walking grid is built)
// Errors make the exit code 1 (warnings do not).
import {readFileSync} from 'node:fs';
import {checkScenario,type ScenarioIssue} from '../src/map-editor/scenario-checks.ts';
import {probeOf,type Doc} from '../src/map-editor/core.ts';

// Each map with a data script: its files in src/data (dialogue and chances may be missing).
export const SCENARIO_MAPS:Record<string,{layout:string;schedule:string;script:string;chances?:string;dialogue?:string;devices?:string}>={
 club:{layout:'club-layout',schedule:'club-schedule',script:'club-stage3',chances:'club-chances',dialogue:'club-dialogue',devices:'club-mission'},
 ferry:{layout:'ferry-layout',schedule:'ferry-schedule',script:'ferry-mission',chances:'ferry-chances',dialogue:'ferry-dialogue'},
 'test-stage':{layout:'test-stage-layout',schedule:'test-stage-schedule',script:'test-stage-mission',dialogue:'test-stage-dialogue'},
};
const read=(n:string)=>JSON.parse(readFileSync(new URL('../src/data/'+n+'.json',import.meta.url),'utf8'));

export function scenarioIssues(name:string,walk=true):ScenarioIssue[]{
 const m=SCENARIO_MAPS[name];if(!m)throw new Error(`地図がありません: ${name}（${Object.keys(SCENARIO_MAPS).join(', ')}）`);
 const layout=read(m.layout);
 const doc={...layout,devices:m.devices?read(m.devices).devices:layout.devices??[]} as Doc;
 const rules=read('club-rules').schedule;
 return checkScenario({doc,schedule:read(m.schedule),script:read(m.script),chances:m.chances?read(m.chances):{},dialogue:m.dialogue?read(m.dialogue):{},
  rules,probe:walk?probeOf(doc):undefined});
}

if(process.argv[1]?.replace(/\\/g,'/').endsWith('scripts/scenario-check.ts')){
 const args=process.argv.slice(2),only=args.includes('--map')?args[args.indexOf('--map')+1]:null;
 const all:Record<string,ScenarioIssue[]>={};
 for(const name of only?[only]:Object.keys(SCENARIO_MAPS))all[name]=scenarioIssues(name,!args.includes('--fast'));
 if(args.includes('--json'))console.log(JSON.stringify(all,null,1));
 else for(const [name,issues] of Object.entries(all)){
  console.log(`# ${name}`);
  for(const i of issues)console.log(`${i.level==='error'?'エラー':'注意'}\t${i.area}\t${i.text}`);
  console.log(issues.length?`エラー ${issues.filter(i=>i.level==='error').length} 件・注意 ${issues.filter(i=>i.level==='warning').length} 件`:'問題なし');
 }
 if(Object.values(all).flat().some(i=>i.level==='error'))process.exitCode=1;
}
