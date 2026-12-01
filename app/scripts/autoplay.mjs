// 2026-12-01 (ROADMAP2 15-11): a browser playthrough of the shared-engine maps, run on today's build, with a log that
// says which build it ran on (sha-256 of the page) — so a saved log can no longer stand in for a run of a later build.
// It plays with real keys where the game reads keys (walking, pause, map) and uses window.__cleanHands for the rest.
//   node scripts/autoplay.mjs                  club and test stage on http://127.0.0.1:5185/ (npx vite --port 5185)
//   BASE=http://127.0.0.1:8796/ PAGES=club-prototype.html node scripts/autoplay.mjs
// Writes investigation/autoplay-<date>.json; exits 1 when a step fails or the page logs an error.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const require=createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON??'C:/Users/gamit/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const {chromium}=require('playwright');
const BASE=process.env.BASE??'http://127.0.0.1:5185/';
const PAGES=(process.env.PAGES??'club.html,test-stage.html').split(',');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE??'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-gpu','--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist']});
const runs=[];let failed=0;
try{
 for(const name of PAGES){
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[],steps=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const step=async(label,fn)=>{const t0=Date.now();try{const detail=await fn();steps.push({step:label,ok:true,detail,ms:Date.now()-t0});}catch(e){failed++;steps.push({step:label,ok:false,detail:String(e).slice(0,300),ms:Date.now()-t0});}console.log(`${name} ${steps.at(-1).ok?'OK  ':'FAIL'} ${label} ${JSON.stringify(steps.at(-1).detail??'').slice(0,140)}`);};
  const ev=f=>page.evaluate(f);
  const response=await page.goto(BASE+name);
  const build=createHash('sha256').update(await response.body()).digest('hex');
  await step('読み込み',async()=>{await page.waitForFunction(()=>window.__cleanHands?.state().modelReady,{},{timeout:180000});return 'modelReady';});
  await step('作戦準備から開始',async()=>{await page.locator('#prep-go').click();await page.waitForFunction(()=>window.__cleanHands.mission().phase==='targets'&&!window.__cleanHands.mission().prepOpen);return ev(()=>window.__cleanHands.mission().targets);});
  await step('W で歩く（位置が変わる）',async()=>{const a=await ev(()=>({...window.__cleanHands.state().position}));await page.mouse.click(640,360);await page.keyboard.down('w');await page.waitForTimeout(1500);await page.keyboard.up('w');
   const b=await ev(()=>({...window.__cleanHands.state().position}));const d=Math.hypot(b.x-a.x,b.z-a.z);if(d<.5)throw Error(`動いた距離 ${d.toFixed(2)} m`);return `${d.toFixed(1)} m`;});
  // The game ignores Esc for 350 ms after the pointer lock is released (engine/game.ts), so keys are spaced 0.5 s apart.
  const key=async k=>{await page.waitForTimeout(500);await page.keyboard.press(k);await page.waitForTimeout(200);};
  await step('Esc で一時停止、もう一度で戻る',async()=>{await key('Escape');await page.waitForFunction(()=>window.__cleanHands.state().paused,{},{timeout:5000});await key('Escape');await page.waitForFunction(()=>!window.__cleanHands.state().paused,{},{timeout:5000});return 'ok';});
  await step('Tab で地図を開き、Esc で閉じる',async()=>{await key('Tab');await page.waitForFunction(()=>window.__cleanHands.state().mapOpen,{},{timeout:5000});await key('Escape');await page.waitForFunction(()=>!window.__cleanHands.state().mapOpen,{},{timeout:5000});return 'ok';});
  await step('時間を進めると予定が動く',async()=>{const a=await ev(()=>JSON.stringify(window.__cleanHands.schedule()));await ev(()=>window.__cleanHands.jumpTime(300));await page.waitForTimeout(800);const b=await ev(()=>JSON.stringify(window.__cleanHands.schedule()));if(a===b)throw Error('予定が変わらない');return 'jumpTime 300';});
  if(name.startsWith('club')){
   await step('DJの案内を聞くとチャンスが見つかる',async()=>{await ev(()=>{const a=window.__cleanHands;a.jumpTime(600);a.teleport(24,26,0);a.timeScale(4);});
    await page.waitForFunction(()=>window.__cleanHands.chances().some(c=>c.status!=='undiscovered'),{},{timeout:60000});await ev(()=>window.__cleanHands.timeScale(1));
    return ev(()=>window.__cleanHands.chances().map(c=>`${c.title}:${c.status}`));});
   await step('警戒した人の眉が動く（表情）',async()=>{const i=await ev(()=>{const a=window.__cleanHands,n=a.director().npcs.find(n=>n.id==='gate_frisk');a.teleport(n.pos.x+1.5,n.pos.z-1.5,0);a.inspectionCamera({x:n.pos.x+1.5,y:1.7,z:n.pos.z-1.5},{x:n.pos.x,y:1.5,z:n.pos.z});
     // faces() follows the order of the drawn people (inspectionObjects().npcs), not of director().npcs.
     const at=a.inspectionObjects().npcs.findIndex(v=>v.id==='gate_frisk');const before=a.faces()[at];n.state='alert';return {i:at,before};});
    await page.waitForTimeout(1200);const after=await page.evaluate(i=>window.__cleanHands.faces()[i],i.i);
    if(!after||!i.before||after.join()===i.before.join())throw Error(`変わらない ${JSON.stringify(i.before)} → ${JSON.stringify(after)}`);await ev(()=>window.__cleanHands.inspectionRelease());return `${i.before} → ${after}`;});
  }
  await step('記録された出来事',async()=>ev(()=>[...new Set(window.__cleanHands.events().map(e=>e.type))]));
  await step('ブラウザのエラーなし',async()=>{if(errors.length)throw Error(errors.slice(0,3).join(' / '));return 0;});
  runs.push({page:name,build,steps,errors});await page.close();
 }
}finally{await browser.close();}
const date=new Date().toISOString().slice(0,10).replaceAll('-','');
const out=fileURLToPath(new URL(`../../investigation/autoplay-${date}.json`,import.meta.url));
writeFileSync(out,JSON.stringify({date:new Date().toISOString(),base:BASE,runs,failed},null,1)+'\n');
console.log(`saved ${out} · failed ${failed}`);process.exit(failed?1:0);
