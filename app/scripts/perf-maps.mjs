// 2026-12-01 (ROADMAP2 15-14): every current map measured the same way, so numbers from different days compare.
// Same window (1280x720, DPR 1), same GPU flags, the mission started from its planning screen, 2 s to settle, then
// 240 frames at the start point. Writes investigation/perf-maps-<date>.json and prints a table.
//   node scripts/perf-maps.mjs                         the pages on http://127.0.0.1:5185/ (npx vite --port 5185)
//   BASE=http://127.0.0.1:8796/ PAGES=club-prototype.html,test-stage.html node scripts/perf-maps.mjs
// Needs Playwright (PLAYWRIGHT_PACKAGE_JSON) and Chrome (CHROMIUM_EXECUTABLE); it changes nothing in the game.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const require=createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON??'C:/Users/gamit/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const {chromium}=require('playwright');
const BASE=process.env.BASE??'http://127.0.0.1:5185/';
const PAGES=(process.env.PAGES??'club.html,test-stage.html,index.html,party.html').split(',');
const args=['--enable-gpu','--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE??'C:/Program Files/Google/Chrome/Application/chrome.exe',args});
const rows=[],errors=[];
try{
 for(const name of PAGES){
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(`${name}: ${e.message}`));page.on('console',m=>{if(m.type()==='error')errors.push(`${name}: ${m.text()}`);});
  try{
   await page.goto(BASE+name);
   await page.waitForFunction(()=>window.__cleanHands?.state?.().modelReady,{},{timeout:180000});
   for(const id of ['#cc-go','#prep-go'])if(await page.locator(id).isVisible().catch(()=>false))await page.locator(id).click();
   await page.waitForTimeout(2000);
   const m=await page.evaluate(()=>new Promise(resolve=>{const a=window.__cleanHands,frames=[],calls=[],tris=[],js=[];let last=performance.now(),i=0;
    const step=t=>{frames.push(t-last);last=t;const p=a.performance?.();if(p){calls.push(p.drawCalls);tris.push(p.triangles);js.push(p.jsFrameMs);}
     if(++i<240)requestAnimationFrame(step);else{const q=(v,f)=>{const s=[...v].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*f))]??null;};
      const gl=document.querySelector('canvas')?.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
      resolve({fps:+(1000/q(frames,.5)).toFixed(1),p95FrameMs:+q(frames,.95).toFixed(1),jsFrameMs:js.length?+q(js,.5).toFixed(2):null,drawCalls:q(calls,.5),triangles:q(tris,.5),
       npcs:a.director?.().npcs.length??null,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):''});}};
    requestAnimationFrame(step);}));
   rows.push({page:name,...m});console.log(`${name.padEnd(18)} ${String(m.fps).padStart(6)} fps  p95 ${m.p95FrameMs} ms  js ${m.jsFrameMs} ms  calls ${m.drawCalls}  tris ${m.triangles}  npcs ${m.npcs}`);
  }catch(e){rows.push({page:name,error:String(e).slice(0,300)});console.log(`${name}: ${String(e).slice(0,200)}`);}
  await page.close();
 }
}finally{await browser.close();}
const date=new Date().toISOString().slice(0,10).replaceAll('-','');
const out=fileURLToPath(new URL(`../../investigation/perf-maps-${date}.json`,import.meta.url));
writeFileSync(out,JSON.stringify({date:new Date().toISOString(),base:BASE,method:'1280x720 DPR1, Chrome headless ANGLE D3D11, mission started, 2 s settle, 240 frames at the start point, medians',rows,errors},null,1)+'\n');
console.log('saved',out);
