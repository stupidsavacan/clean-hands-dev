import {carriedPoints} from '../carry-sight';
import {DoorSystem,type DoorDef} from '../doors';
import {DoorMotion} from './door-motion';
import {waterAt,waterThrow,stepWaterPush,type WaterArea,type WaterPush} from './water.ts';
import {TerrainFall} from './terrain-fall';
// The shared game engine (2026-11-04). Every map runs this file: club/main.ts, and any map made from now on, passes its
// data and its few map-only pieces (engine/types.ts GameDef) to runGame. Fix or add a system here, or in the modules it
// uses, and every map gets it. Do not copy this file for a new map. (The hotel src/main.ts and the party
// src/party/main.ts are older copies kept as prototypes; they do not follow changes made here.)
import * as T from 'three';
import {LandedCoinPickups} from '../coin-pickup.ts';
import {coinMesh,renderHeldCoins} from '../coin-pickup-pose.ts';
import {applyTraversalPose,traversalContacts} from '../traversal-pose.ts';
import {sampleContactTraversal,traversalSupport} from '../traversal-contact.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {M3_MODELS} from '../m3-data';
import { PLAYER_BASE64 } from '../player-data';
import { bodyScales, gaitStyleOf, heightScale, loadLook, saveLook, type Look } from '../wardrobe';
import { applyLook } from '../appearance';
import { openCreator } from '../creator';
import { Hud, type HudMark, type HudState, type Perm } from '../hud';
import { NPC_MODELS } from '../npc-data';
import {eventOutfits} from './event-outfits';
import { CollisionWorld, bounds, floorAt, floorLabel, floorOf, inside, plateY, screenMovement, stairProgress, type Block, type Position, type Rect, type Stair } from '../world';
import { CROUCH_SPEED, Locomotion, RUN_SPEED, WALK_SPEED, type Pose } from '../locomotion';
import { Rig } from '../rig';
import { Director, permission, zoneAt, type AiEvent, type Mission, type PlayerView, type Rules } from '../ai';
import { NavGrid } from '../nav';
import { seeThrough,sightBoxes,visibleWall } from '../sight';
import { NpcView, STATE_COLOR } from '../npc-view';
import { PITCH_LIMIT, AimShoulder, THIRD_DISTANCE, VIEW_LABEL, VIEW_ORDER, cameraMovement, cameraRight, lookDirection, type ViewMode } from '../camera';
import { M3System, type HideDef } from '../m3';
import { M3View } from '../m3-view';
import {CHARACTER_MODELS} from '../character-data';
import {M4System,type Checkpoint} from '../m4';
import {M4View} from '../m4-view';
import {MissionEvents} from '../events';
import {MissionClock} from '../schedule';
import {GamepadInput,readGamepads,type PadAction} from './gamepad';
import {coverAt,stageHides,traversalAvailable,type PlayerCover} from './stage-traversal';
import {TraversalSchedule} from './schedule';
import {applyDarkZones} from './lighting';
import {withScriptDefaults} from './script';
import {DialogueSystem} from '../dialogue';
import {ClubCrowd} from './crowd';
import {CrowdView} from './crowd-view';
import {withDutyBlend} from './duties';
import {ClubWeapons} from './weapons';
import {ClubTrace} from './trace';
import {DUCT_VIEW_LAYER,EngineTraversal} from './traversal';
import {ladderGeometry,traversalPoints,type Traversal} from '../party/traversal';
import {batchScenery} from '../static-batches';
import {npcLayerVisible} from '../npc-culling';
import {ScoreLedger,computeResult,type MissionResult} from '../score';
import {MissionFlow,FAIL_TEXT,venueText} from '../mission';
import weaponsData from '../data/weapons.json';
import {CombatSystem,type CombatRules,type WeaponDef} from '../combat';
import {itemMaster} from '../items';
import {CombatView} from '../combat-view';
import {buildCover,coveredIds} from '../cover-props';
import {DetectionSystem,type Camera,type DetectionData} from '../detection';
import {DetectionView,itemMesh} from '../detection-view';
import {cleanLoadout,IN_CASE,type Choice,type Loadout,type LoadoutMission} from '../loadout';
import {isWireVariant,meleeOf,THROW_RANGE,isCase} from '../melee';
import {GesturePlayer} from '../gestures';
const playerGestures=new GesturePlayer();
import {RestartHold} from '../restart-hold';
import {holdPose,holdKind,strikePose,surrenderPose} from '../hold-pose';
import {loadItemModels,itemModel} from '../item-models';
import {DeviceSystem,DEVICE_KINDS,type DeviceDef} from '../devices';
import {deviceControl} from '../device-contact-pose.ts';
import type {Npc} from '../ai.ts';
import {ChoreSystem} from '../chores';
// 2026-12-01 round 2: bodies bagged and dragged to the stage's storage (HD17, HD19).
import {BodyRecovery} from '../body-recovery';
import {stageStorage,type StageStorage} from '../stage-storage';
// HD18: things left lying about are told to a guard and taken to the stage's item storage.
import {LostProperty} from '../lost-property';
import scoringData from '../data/scoring.json';
import type partyMap from '../data/party.json';
import type partyMission from '../data/party-mission.json';
import type {EngineSchedule,GameDef,MissionScript,TrainingDef} from './types';
import type {SchedulePlace} from '../schedule';
import {Ambience,type AmbienceData} from './ambience';
import '../style.css';
export type {GameDef,MissionScript} from './types';
export function runGame(def:GameDef){
const rawMap=def.map as {collisionOnlyIds?:string[];doors?:DoorDef[];devices?:DeviceDef[];playerCover?:PlayerCover[];spawn:{x:number;y?:number;z:number};water:WaterArea[];waterPushes?:WaterPush[];exits?:Array<{id:string;key?:string;floor:number;x:number;z:number;radius:number}>};
const hotelData=rawMap as unknown as typeof partyMap;
const clubLook=def.look,rulesData=def.rules,combatData=def.combat,dialogueData=def.dialogue,chancesData=def.chances,killsData=def.actions,crowdData=def.crowd;
const scheduleData=def.schedule;
const missionData=def.mission as typeof partyMission;
const detectionData=def.detection;
const restartHold=new RestartHold(rulesData.controls.restartHoldSeconds);
// Party geometry and collision use the same generated solids.
const map=hotelData as unknown as Omit<typeof hotelData,'stairs'|'cameras'|'checkpoints'>&{stairs:Stair[];cameras:Camera[];checkpoints:Checkpoint[]};

const app=document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML=`<canvas id="view" tabindex="0" aria-label="CLEAN HANDS ゲーム画面。WASDで移動"></canvas><canvas id="hud" aria-hidden="true"></canvas>
<div id="overlay"><span id="m3-status"></span><div id="m4-status" role="status"></div><nav class="top-actions"><button id="explore">探索表示 あり · N</button><button id="view-mode">視点 三人称 · V</button><button id="help">操作</button><button id="pause">一時停止 · Esc</button></nav><div id="aim"></div><div id="mission-clock" aria-label="ミッション時計"></div><div id="chance-hud"></div><div id="field-status"></div><div id="combat-status" role="status"></div><div id="gun-reticle" aria-hidden="true"><i></i><b></b></div><div id="rec-status" role="status"></div><div id="dialogue-subtitle" role="status" aria-live="polite"></div>
<details id="debug"><summary>練習・動作記録</summary><button id="m4-training">M4 変装・検査の練習</button><button id="m3-training">M3 背後アクション練習</button><button id="m3-discover">練習：発見者を向かせる</button><button id="m3-normal">通常ミッションへ</button><a class="motion-link" href="./motions/index.html" target="_blank">モーションを見る ↗</a><button id="guide">M1 案内ルートを歩く</button><label>時間 <select id="time-rate"><option value="1">×1</option><option value="4">×4</option></select></label><label>指定の分 <input id="time-minute" type="number" min="0" max="180" step="1" value="0"></label><button id="time-jump">指定時刻へ</button><pre id="schedule-status"></pre><pre id="metrics">読み込み中</pre><pre id="qa-result">案内ルートはカメラ・透過・階切替の確認にも使えます。</pre></details>
<div id="pause-modal" class="modal" role="dialog" aria-modal="true" aria-label="一時停止"><section class="dialog"><div class="eyebrow">PAUSED</div><h2>少し、作戦を練る。</h2><p>${def.text.pause}</p><footer><button id="to-prep">準備画面へ</button><button id="change-look">姿を変える</button><button id="reset">最初からやり直す</button><button id="resume">続ける · Esc</button></footer></section></div>
<div id="help-modal" class="modal" role="dialog" aria-modal="true" aria-label="操作方法"><section class="dialog"><div class="eyebrow">FIELD NOTES</div>${def.text.help}<footer><button id="close-help">始める</button></footer></section></div>
<div id="map-modal" class="modal" role="dialog" aria-modal="true" aria-label="マップ"><section class="dialog map-dialog"><nav><span><b>${def.text.mapTitle}</b> · 区画図</span><button hidden data-map-floor="-1">B1</button><button data-map-floor="0" class="active">1F</button><button data-map-floor="1">2F</button><button hidden data-map-floor="2">RF</button><button id="close-map">閉じる · Tab</button></nav><div id="chance-list"></div><div id="target-schedules"></div><canvas id="big-map" width="1200" height="800" aria-label="${def.text.mapLabel}"></canvas><p>▲ 現在位置　黄：職員　赤：厳重　階段とはしごで上階へ進めます。</p></section></div>
<div id="result-modal" class="modal" role="dialog" aria-modal="true" aria-label="結果"><section class="dialog result"><div class="eyebrow" id="result-eyebrow">RESULT</div><div class="result-head"><h2 id="result-title"></h2><div id="result-rank" aria-label="ランク"></div></div><p id="result-text"></p><table id="result-lines"></table><dl id="result-stats"></dl><footer><button id="result-prep">準備画面へ</button><button id="retry">同じ準備でもう一度 · R</button></footer></section></div>
<div id="prep-modal" class="modal" role="dialog" aria-modal="true" aria-label="準備"><section class="dialog prep"><div class="eyebrow">${def.text.prepEyebrow}</div><h2 id="prep-title"></h2><div id="prep-targets"></div><div class="prep-cols"><div><h3>持ち込み道具</h3><div id="prep-tools"></div><h3>拳銃</h3><div id="prep-pistol"></div><h3>拳銃を置いておく場所</h3><div id="prep-pickup"></div><h3>ケース</h3><div id="prep-case"></div></div><div><h3>開始地点</h3><div id="prep-starts"></div><p id="prep-agent"></p></div></div><footer><button id="prep-look">姿を変える</button><button id="prep-go">作戦開始</button></footer></section></div></div>
<div id="load"><div><small>${def.text.loadSmall}</small><strong>CLEAN HANDS</strong><p id="load-text">${def.text.loading}</p><progress></progress></div></div>`;
const $=<E extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<E>(s)!;
for(const id of ['m3-status','m4-status','combat-status','rec-status','m4-training','m3-training','m3-discover','m3-normal','guide','qa-result'])$('#'+id).hidden=true;
const canvas=$<HTMLCanvasElement>('#view');
let renderer:T.WebGLRenderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});}catch(e){$('#load-text').textContent='WebGLの初期化に失敗しました。ブラウザのハードウェアアクセラレーションを確認してください。';throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,rulesData.render.pixelRatioCap));renderer.shadowMap.enabled=false;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=clubLook.exposure;
const scene=new T.Scene();scene.background=new T.Color(clubLook.background);scene.fog=new T.Fog(clubLook.background,70,140);
const camera=new T.PerspectiveCamera(30,1,.1,150);
const hemi=new T.HemisphereLight(clubLook.ambientSky,clubLook.ambientGround,clubLook.ambientIntensity);scene.add(hemi);
const sun=new T.DirectionalLight(clubLook.sunColor,clubLook.sunIntensity);sun.position.set(-12,23,10);sun.castShadow=false;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-24;sun.shadow.camera.right=24;sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;sun.shadow.normalBias=.045;sun.shadow.bias=-.0002;scene.add(sun);
// One group per floor (B1, 1F with everything outdoors, 2F, RF); in the overhead view floors above the agent are hidden.
const floorGroups=new Map<number,T.Group>([...new Set([-1,0,1,2,...map.floors.map(f=>f.floor)])].map(f=>{const g=new T.Group();g.name=`FLOOR_${floorLabel(f)}`;scene.add(g);return [f,g];}));
const group=(floor:number)=>floorGroups.get(floor)??scene;
const mats=new Map<string,T.MeshStandardMaterial>();
function material(color:string){if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.93,flatShading:true}));return mats.get(color)!;}
const occluders:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
// A mesh the camera ray can fade (walls, roofs, palms, the watchtower, sails) gets its own transparent material.
function fadeable(ob:T.Mesh,floor:number){const m=(ob.material as T.MeshStandardMaterial).clone();m.transparent=true;m.opacity=1;ob.material=m;occluders.push(ob as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>);ob.userData.fadeFloor=floor;}
function box(name:string,x:number,y:number,z:number,w:number,h:number,d:number,color:string,parent:T.Object3D=scene,fade=false){const ob=new T.Mesh(new T.BoxGeometry(w,h,d),material(color));ob.name=name;ob.position.set(x,y+h/2,z);ob.castShadow=true;ob.receiveShadow=true;parent.add(ob);if(fade)fadeable(ob,[...floorGroups].find(([,g])=>g===parent)?.[0]??0);return ob;}
function cylinder(name:string,a:T.Vector3,b:T.Vector3,r:number,color:string,parent:T.Object3D=scene){const mesh=new T.Mesh(new T.CylinderGeometry(r,r,a.distanceTo(b),6),material(color));mesh.name=name;mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());mesh.castShadow=true;parent.add(mesh);return mesh;}
type Area={minX:number;maxX:number;minZ:number;maxZ:number};
const centre=(r:Area)=>({x:(r.minX+r.maxX)/2,z:(r.minZ+r.maxZ)/2,w:r.maxX-r.minX,d:r.maxZ-r.minZ});
function cut(r:Area,holes:Area[]):Area[]{let parts=[r];for(const h of holes){const next:Area[]=[];for(const p of parts){if(h.minX>=p.maxX||h.maxX<=p.minX||h.minZ>=p.maxZ||h.maxZ<=p.minZ){next.push(p);continue;}const z0=Math.max(p.minZ,h.minZ),z1=Math.min(p.maxZ,h.maxZ);
 if(h.minZ>p.minZ)next.push({...p,maxZ:h.minZ});if(h.maxZ<p.maxZ)next.push({...p,minZ:h.maxZ});if(h.minX>p.minX)next.push({minX:p.minX,maxX:h.minX,minZ:z0,maxZ:z1});if(h.maxX<p.maxX)next.push({minX:h.maxX,maxX:p.maxX,minZ:z0,maxZ:z1});}parts=next;}return parts;}
const SURFACE:Record<string,string>={asphalt:'#202735',paving:'#c9c8af',grass:'#8fa77e',sand:'#e3d3a6',poolstone:'#e8e0cc',wood:'#b59b78',marble:'#dfd8c6',tile:'#d2d4ca',service:'#b6bebc',carpet:'#293650',stone:'#8f8a7e'};
const floorTextures=new Map<string,T.CanvasTexture>();
// 2026-11-03: every room gets the finish a real club would have (club-look.json floors): polished concrete on the
// dance floor, oak at the bar, quarry tile in the kitchen, carpet in VIP, steel grating on the catwalk.
function clubFloor(mesh:T.Mesh,label:string,w:number,d:number){const f=(clubLook.floors as Record<string,(string|number)[]>)[label];if(!f)return;const [base,line,step,kind,roughness,metalness]=f as [string,string,number,string,number,number];
 const key=label+':'+w+':'+d;let tex=floorTextures.get(key);if(!tex){const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d')!;ctx.fillStyle=base;ctx.fillRect(0,0,256,256);
  let seed=label.length*97+7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  // Fine grain so no surface reads as flat paint.
  for(let i=0;i<(kind==='carpet'||kind==='speckle'?2600:900);i++){ctx.fillStyle=rnd()<.5?'rgba(0,0,0,.07)':'rgba(255,255,255,.05)';const r=kind==='speckle'?1.6:1;ctx.fillRect(rnd()*256,rnd()*256,r,r);}
  ctx.strokeStyle=line;ctx.fillStyle=line;
  // The canvas covers `span` metres; repeat follows from it.
  let span=2;
  if(kind==='slab'&&step>0){span=step;ctx.lineWidth=2;ctx.strokeRect(1,1,254,254);}
  else if(kind==='tile'){span=step*4;ctx.lineWidth=step<.2?3:4;for(let i=0;i<=256;i+=64){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,256);ctx.moveTo(0,i);ctx.lineTo(256,i);ctx.stroke();}}
  else if(kind==='plank'){span=step*8;ctx.lineWidth=2;for(let row=0;row<8;row++){const y=row*32;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(256,y);ctx.stroke();const off=(row*83)%256;ctx.beginPath();ctx.moveTo(off,y);ctx.lineTo(off,y+32);ctx.stroke();ctx.fillStyle=rnd()<.5?'rgba(0,0,0,.06)':'rgba(255,255,255,.04)';ctx.fillRect(0,y+1,256,30);}}
  else if(kind==='grate'){span=step*16;ctx.lineWidth=3;for(let i=0;i<=256;i+=16){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,256);ctx.moveTo(0,i);ctx.lineTo(256,i);ctx.stroke();}}
  else if(kind==='carpet'){span=1.2;ctx.lineWidth=3;for(let i=-256;i<=256;i+=64){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+256,256);ctx.moveTo(i+256,0);ctx.lineTo(i,256);ctx.stroke();}}
  tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(w/span,d/span);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;floorTextures.set(key,tex);}
 mesh.material=new T.MeshStandardMaterial({map:tex,roughness,metalness});}
// Ground: one slab per section, open where the sea, the pool basin and the cellar stairs are.
// A map may have a pool (cut out of the ground) or not.
const pool=(map as {pool?:Rect|null}).pool??null;
const groundHoles=[...rawMap.water.filter(w=>!w.dry),...(pool?[pool]:[]),...map.stairs.filter(s=>s.low<0)];
for(const s of map.sections)for(const r of cut(s,groundHoles)){const c=centre(r);box('NAV_ground',c.x,-.5,c.z,c.w,.5,c.d,clubLook.street);}
// box('road',-1.5,-.5,-42,129,.5,9.2,'#55575a');// The sea lies only south of the shore, so nothing shows through under the land (the cellar looks up at the ground slab).
// box('sea',-1.5,-.64,(map.ground.maxZ+120)/2-8,260,.06,120-map.ground.maxZ+16,'#4f9da7');
// A room listed earlier wins the overlap (zoneAt is first match), so it is cut out of later ones: the cloak's back
// room inside the lobby flickered with two floors drawn on top of each other (playtest 2026-11-03).
const groundRooms=map.rooms.filter(r=>r.floor===0);
for(const [i,r] of groundRooms.entries())for(const p of cut(r,[...groundHoles,...groundRooms.slice(0,i)])){const c=centre(p);clubFloor(box('floor-'+r.id,c.x,.004,c.z,c.w,.012,c.d,SURFACE[r.surface]??'#ddd'),r.label,c.w,c.d);}
// Floor plates: 2F and RF slabs (their undersides are the ceilings below) and the cellar floor.
for(const f of map.floors)for(const a of f.areas){const c=centre(a),room=map.rooms.find(r=>r.floor===f.floor&&c.x>=r.minX&&c.x<=r.maxX&&c.z>=r.minZ&&c.z<=r.maxZ);clubFloor(box('NAV_plate',c.x,f.y-.5,c.z,c.w,.5,c.d,SURFACE[room?.surface??'paving']??'#ddd3ba',group(f.floor)),room?.label??'',c.w,c.d);}
// Pool: a recessed basin ringed with stone.
for(const wall of map.walls){const rail=wall.id.startsWith('rail-'),visible=visibleWall(wall);const mesh=box(rail?'rail-'+wall.id:'FADE_'+wall.id,wall.x,visible.y,wall.z,wall.w,visible.h,wall.d,rail?clubLook.rail:wall.id.startsWith('glass')?'#5c9daf':(clubLook.walls.find(([k])=>wall.id.includes(k))?.[1]??'#bcbca5'),group(wall.floor??0),!rail&&!wall.id.startsWith('glass'));if(wall.id.startsWith('glass')){mesh.material=new T.MeshStandardMaterial({color:'#80c1d5',transparent:true,opacity:.16,roughness:.2,depthWrite:false});box('glass-frame',wall.x,wall.y+1.05,wall.z,wall.w,.05,wall.d,'#c5a46a',group(1));}}
// Stairs: 32 treads per flight, solid underneath, built along the direction of climb.
const STAIR_STEPS=32;
for(const s of map.stairs){const geos:T.BufferGeometry[]=[],along=s.rise==='-z'||s.rise==='+z',len=(along?s.maxZ-s.minZ:s.maxX-s.minX)/STAIR_STEPS;
 for(let i=0;i<STAIR_STEPS;i++){const h=(i+1)*(s.high-s.low)/STAIR_STEPS,g=new T.BoxGeometry(along?s.maxX-s.minX:len,h,along?len:s.maxZ-s.minZ);const k=(i+.5)*len;
  const x=s.rise==='+x'?s.minX+k:s.rise==='-x'?s.maxX-k:(s.minX+s.maxX)/2,z=s.rise==='+z'?s.minZ+k:s.rise==='-z'?s.maxZ-k:(s.minZ+s.maxZ)/2;g.translate(x,s.low+h/2,z);geos.push(g);}
 const steps=new T.Mesh(mergeGeometries(geos),material((clubLook.stairs as Record<string,string>)[s.id]??'#bcbca5'));steps.name='stair-steps';steps.castShadow=true;steps.receiveShadow=true;group(s.low<0?0:s.floor??0).add(steps);geos.forEach(g=>g.dispose());}
// Props by id prefix. Water, the pool fence, lockers and the panel are drawn elsewhere.
const PROP:[string,string][]=[...clubLook.props as [string,string][],['car','#5d6b78'],['truck','#d8d4c8'],['crate','#a2835c'],['counter','#8b9c88'],['stove','#7b8783'],['machine','#d9dcd6'],['rack','#6f7c86'],['sofa','#7a5a4f'],['planter','#b8b698'],['table','#efeadf'],['shelf','#6b5644'],['desk','#5d5f5a'],['backdrop','#c46a4f'],['tower','#d7cbb0'],['hut','#c9b48c'],['tank','#c74d3a'],['yacht','#f4f1ea'],['stage','#6d4c3d'],['cart','#9fb0b8'],['bed','#e4ddd0'],['massage','#e4ddd0'],['stairhouse','#cfc8b8'],['barrel','#7a4f33']];
const cabinetMaterials=new Map<string,T.MeshStandardMaterial>();
function cabinetMaterial(books:boolean){const key=books?'books':'panel';let m=cabinetMaterials.get(key);if(m)return m;const c=document.createElement('canvas');c.width=128;c.height=128;const ctx=c.getContext('2d')!;ctx.fillStyle='#66503b';ctx.fillRect(0,0,128,128);if(books){for(let row=0;row<3;row++)for(let j=0;j<9;j++){ctx.fillStyle=['#4c665d','#a58b63','#855e52','#637080'][j%4];ctx.fillRect(7+j*13,8+row*39,10,31);ctx.fillStyle='#c1ad83';ctx.fillRect(9+j*13,13+row*39,6,2);}}else{ctx.fillStyle='#8d7354';ctx.fillRect(8,8,112,112);ctx.fillStyle='#6d5842';ctx.fillRect(13,13,102,102);ctx.fillStyle='#a99066';ctx.fillRect(61,13,4,102);}const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;m=new T.MeshStandardMaterial({map,roughness:.9});cabinetMaterials.set(key,m);return m;}
// Cars, crates, planters and counters are drawn by their M5.5 models once those load (buildCover); only the rest are boxes.
const coverIds=coveredIds(map.blockers as Block[]);
// 2026-11-10 (Issue #1): what a blocker looks like comes from its `prefab` (safe, bookshelf, locker, none) or, failing
// that, its id prefix (shelf-, car-, planter-...). Hides and devices draw their own (lockers, the freezer, a sink), and
// water is see-through: none of those are named here.
type Prefab='safe'|'bookshelf'|'cabinet'|'locker'|'none';
const prefabOf=(b:Block&{prefab?:string}):Prefab|undefined=>b.prefab as Prefab|undefined??(b.id.startsWith('shelf-')?'cabinet':undefined);
const drawnBySystem=new Set([...(map.hides as {id:string}[]).map(h=>h.id),...(rawMap.devices??(missionData as {devices?:DeviceDef[]}).devices??[]).map(d=>d.id)]);
const sofaSeats=new Map(Object.values(map.schedulePlaces as Record<string,SchedulePlace>).flatMap(p=>p.seat?[[p.seat.furniture,p] as const]:[]));
for(const b of map.blockers){const prefab=prefabOf(b);if(prefab==='none'||prefab==='locker'||drawnBySystem.has(b.id)||def.decoratedBlockers?.has(b.id)||seeThrough(b.id)||coverIds.has(b.id))continue;const color=PROP.find(([k])=>b.id.startsWith(k))?.[1]??'#8b9c88',parent=group(b.floor??0);
 const seat=sofaSeats.get(b.id);
 if(seat?.seat){
  const nx=Math.round(Math.sin(seat.heading)),nz=Math.round(Math.cos(seat.heading));
  const back=.21;
  box('COL_'+b.id,b.x,b.y,b.z,b.w,seat.seat.height,b.d,color,parent);
  box(b.id+'-back',b.x-nx*(b.w-back)/2,b.y+seat.seat.height,b.z-nz*(b.d-back)/2,nx?back:b.w,b.h-seat.seat.height,nz?back:b.d,color,parent);
  continue;
 }
 if(prefab==='safe'){
  const t=.06,shelf=.42,color='#303840';
  for(const sign of [-1,1])box('safe-side',b.x+sign*(b.w-t)/2,b.y,b.z,t,b.h,b.d,color,parent);
  box('safe-back',b.x,b.y,b.z-(b.d-t)/2,b.w,b.h,t,color,parent);
  for(const y of [0,shelf-t,b.h-t])box('safe-shelf',b.x,b.y+y,b.z,b.w,t,b.d,color,parent);
  continue;
 }
 const ob=box('COL_'+b.id,b.x,b.y,b.z,b.w,b.h,b.d,color,parent,b.id.startsWith('tower')||b.id.startsWith('stairhouse'));
 if(b.id.startsWith('planter'))box('hedge',b.x,b.y+b.h,b.z,b.w*.9,.65,b.d*.94,'#6c8976',parent);
 if(b.id.startsWith('car'))box('car-cabin',b.x,b.y+b.h,b.z,b.w*.86,.55,b.d*.86,'#2f3a44',parent);
 if(b.id.startsWith('yacht')){cylinder('yacht-mast',new T.Vector3(b.x-2,b.y+b.h,b.z),new T.Vector3(b.x-2,b.y+b.h+9,b.z),.08,'#bdb7a8',parent);const sail=new T.Mesh(new T.ConeGeometry(2.6,8,3),material('#fbf8f0'));sail.position.set(b.x+.6,b.y+b.h+4.6,b.z);sail.scale.set(1,1,.08);sail.castShadow=true;parent.add(sail);fadeable(sail,0);}
 if(prefab==='cabinet'||prefab==='bookshelf')ob.material=cabinetMaterial(prefab==='bookshelf');void ob;}
// Palms (they fade like walls when they stand between the camera and the agent).
for(const [x,z] of map.palms as number[][]){const trunk=cylinder('palm-trunk',new T.Vector3(x,0,z),new T.Vector3(x+.35,4.2,z),.14,'#98836a');fadeable(trunk,0);for(let j=0;j<6;j++){const a=j*Math.PI/3;const g=new T.ConeGeometry(.65,2.7,3);g.rotateZ(Math.PI*.45);const m=new T.Mesh(g,material('#6d8c70'));m.rotation.y=a;m.position.set(x+.35+Math.cos(a)*.7,4.2,z+Math.sin(a)*.7);m.castShadow=true;scene.add(m);fadeable(m,0);}}
const panelLamp=new T.Mesh(new T.BoxGeometry(.03,.07,.07),new T.MeshStandardMaterial({color:'#3fdc8c'}));
// Mark the exits once the targets are down.
const exitRings=map.exits.map(e=>{
 const ring=new T.Mesh(new T.RingGeometry(e.radius-.12,e.radius,40),new T.MeshBasicMaterial({color:'#9fe0c8',transparent:true,depthWrite:false}));
 ring.rotation.x=-Math.PI/2;ring.position.set(e.x,plateY(map,e.floor)+.03,e.z);ring.visible=false;group(e.floor).add(ring);
 return ring;
});
// Security cameras (CAM_): a small housing on the wall, turned toward what it watches.
for(const c of map.cameras){const cam=new T.Group();cam.position.set(c.x,c.y,c.z);cam.rotation.y=c.heading;const body=new T.Mesh(new T.BoxGeometry(.22,.18,.38),material('#2c3034'));body.position.z=.12;body.rotation.x=.35;const lens=new T.Mesh(new T.CylinderGeometry(.05,.05,.04,10),new T.MeshStandardMaterial({color:'#1b4d6b',emissive:'#1b4d6b',emissiveIntensity:.6}));lens.rotation.x=Math.PI/2;lens.position.set(0,-.06,.32);cam.add(body,lens);cam.name=c.id;group(c.floor).add(cam);}
for(const t of map.traversals as Traversal[]){if(t.kind==='duct')continue;for(const p of [t.start,t.end]){const ring=new T.Mesh(new T.TorusGeometry(.35,.035,5,16),material('#b89e6f'));ring.rotation.x=Math.PI/2;ring.position.set(p.x,p.y+.04,p.z);group(floorOf(p.y)).add(ring);}
 // Ladders and drainpipes: the same rails and rungs as the generic ladder motion (ladder-motion.ts) climbs.
 const ladder=ladderGeometry(t),vec=(p:Position)=>new T.Vector3(p.x,p.y,p.z);
 for(const [a,b] of ladder?.rails??[])cylinder('ladder-rail-'+t.id,vec(a),vec(b),.025,'#b89e6f');
 for(const [a,b] of ladder?.rungs??[])cylinder('rung-'+t.id,vec(a),vec(b),.025,'#b89e6f');
 const points=traversalPoints(t);for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],a=new T.Vector3(p.x,p.y,p.z),b=new T.Vector3(q.x,q.y,q.z);
 if(t.kind==='window'&&!t.door)for(const side of [-.35,.35])cylinder('window-handhold-'+t.id,a.clone().add(new T.Vector3(side,1,0)),b.clone().add(new T.Vector3(side,1,0)),.025,'#b89e6f');
 if(t.kind!=='vault'&&!t.door&&Math.abs(p.y-q.y)<.5)cylinder('route-'+t.id,a,b,.025,'#b89e6f');
 if(t.kind!=='vault'&&!t.door&&Math.abs(p.y-q.y)<.01){const length=a.distanceTo(b),plank=box('traversal-footing-'+t.id,(p.x+q.x)/2,p.y-.08,(p.z+q.z)/2,.8,.08,length,'#8b7554');plank.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);}
 }}
// Small props mark existing actions; their low profile does not add invisible collision.
for(const m of map.markers){const {x,y,z}=m.at,parent=group(floorOf(y));
 // 2026-11-10 (Issue #1): the marker's `prop` says what stands there (no marker ids in the engine).
 const prop=(m as {prop?:string}).prop??'winch';
 if(prop==='none')continue;
 if(prop==='uniform'||prop==='uniform-dark'){box('folded-uniform-'+m.id,x,y+.01,z,.5,.08,.38,prop==='uniform'?'#f1eadd':'#85a9ad',parent);box('uniform-collar-'+m.id,x,y+.09,z-.12,.18,.025,.09,'#363b3f',parent);}
 else if(prop==='recorder'){box('recorder',x,y+.01,z,.45,.12,.3,'#303c42',parent);box('recorder-screen',x,y+.13,z,.32,.008,.18,'#74a58e',parent);}
 else if(prop==='papers'){for(let i=0;i<3;i++)box('papers',x+i*.015,y+.012+i*.008,z,.28,.008,.36,'#ede7d5',parent);}
 else if(prop==='glass'){const cup=new T.Mesh(new T.CylinderGeometry(.07,.035,.12,10),material('#b77a64'));cup.position.set(x,y+.18,z);parent.add(cup);cylinder('glass-stem',new T.Vector3(x,y+.015,z),new T.Vector3(x,y+.13,z),.012,'#c9d8d3',parent);box('glass-base',x,y+.008,z,.13,.012,.13,'#c9d8d3',parent);}
 else{box('winch-base-'+m.id,x,y+.01,z,.35,.08,.28,'#5c686c',parent);cylinder('winch-handle-'+m.id,new T.Vector3(x,y+.09,z),new T.Vector3(x,y+.32,z),.025,'#b89e6f',parent);cylinder('winch-grip-'+m.id,new T.Vector3(x-.13,y+.32,z),new T.Vector3(x+.13,y+.32,z),.03,'#b89e6f',parent);}}

const cellarHatch=new T.Object3D();

for(const l of clubLook.linings)box('lining',l.x,0,l.z,l.w,l.h,l.d,l.color,group(0));
for(const c of clubLook.ceilings){const plane=new T.Mesh(new T.PlaneGeometry(c.maxX-c.minX,c.maxZ-c.minZ),new T.MeshStandardMaterial({color:c.color,emissive:c.emissive,roughness:.95}));plane.name='club-ceiling';plane.rotation.x=Math.PI/2;plane.position.set((c.minX+c.maxX)/2,c.y,(c.minZ+c.maxZ)/2);group(2).add(plane);}
const pointLights=clubLook.points.map(p=>{const light=new T.PointLight(p.color,p.intensity,p.distance);light.position.set(p.x,p.y,p.z);scene.add(light);return light;});
const emitters=new Map<string,T.Mesh>();
for(const p of clubLook.emissive){const mesh=box(p.id,p.x,p.y,p.z,p.w,p.h,p.d,p.color,group(floorOf(p.y)));mesh.material=new T.MeshStandardMaterial({color:p.color,emissive:p.color,emissiveIntensity:1.5});emitters.set(p.id,mesh);}
// Map-only scenery and effects (engine/types.ts Decor).
const deco=def.decorate?.({scene,hemi,look:clubLook,group,box,material})??{};
const chandelier=deco.spin??new T.Object3D();
// 2026-12-01: contact shadows, the skyline, time-of-day light, device lamps and faces from the look data (engine/ambience.ts).
const ambience=new Ambience({scene,hemi,sun,data:(clubLook as {ambience?:AmbienceData}).ambience??{},bounds:map.ground,maxActors:200});const lampTop=new Map<string,number>();

const navLabels:{text:string;x:number;y:number;z:number;floor:number}[]=[...map.labels,...map.exits.map(e=>({text:`${e.id} ${e.label}`,x:e.x,y:plateY(map,e.floor)+2.7,z:e.z,floor:e.floor}))];
// Static meshes belong to the map sections they overlap; a section outside the view frustum is skipped as a whole.
const sections=(map.sections??[]).map(s=>({id:s.id,box:new T.Box3(new T.Vector3(s.minX,-5,s.minZ),new T.Vector3(s.maxX,12,s.maxZ)),seen:true}));
let sectionMeshes:{mesh:T.Object3D;in:number[]}[]=[];{scene.updateMatrixWorld(true);const b=new T.Box3();scene.traverse(o=>{if(!(o as T.Mesh).isMesh||o===chandelier||o===cellarHatch)return;b.setFromObject(o);const hit=sections.flatMap((s,i)=>s.box.intersectsBox(b)?[i]:[]);if(hit.length&&hit.length<sections.length)sectionMeshes.push({mesh:o,in:hit});});}
sectionMeshes=batchScenery(sectionMeshes,new Set(mats.values()));
// Everything built so far is static: compute its matrices once instead of every frame.
scene.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});scene.matrixAutoUpdate=true;for(const o of deco.animated??[])o.matrixAutoUpdate=true;chandelier.matrixAutoUpdate=true;sun.matrixAutoUpdate=true;sun.target.matrixAutoUpdate=true;
// Things the map adds now keep animating (the club's light show).
deco.afterFreeze?.();
const frustum=new T.Frustum(),viewProjection=new T.Matrix4(),npcSphere=new T.Sphere(new T.Vector3(),1.3),npcShadowSphere=new T.Sphere(new T.Vector3(),rulesData.render.npcShadowCullRadius);
function cullSections(){camera.updateMatrixWorld();viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(viewProjection);
 for(const s of sections)s.seen=frustum.intersectsBox(s.box)&&s.box.distanceToPoint(camera.position)<camera.far;for(const m of sectionMeshes)m.mesh.visible=m.in.some(i=>sections[i].seen);}
const hud=new Hud($<HTMLCanvasElement>('#hud'),map);let agentLook:Look=loadLook(),creatorOpen=true,toastText='',toastAt=-1e9,lastNow=0;const hudState={} as HudState;let playerScene:T.Object3D|undefined,creatorTemplate:T.Object3D|undefined;const characterTemplates=new Map<string,T.Object3D>(),npcTemplates=new Map<string,T.Object3D>();

// Dev aid: ?spawn=x,z starts the agent elsewhere (used to check stairs and corners).
const spawnParam=new URLSearchParams(location.search).get('spawn')?.split(',').map(Number);if(spawnParam?.length===2&&spawnParam.every(Number.isFinite))map.spawn={x:spawnParam[0],z:spawnParam[1]};
const hides=stageHides(map.hides as HideDef[]);
let activeCover:PlayerCover|undefined;
// People who start on the raised stage stand on its boards, not 28 cm inside it.
function onStage(d:Director){for(const n of d.npcs){const y=world.surface(n.pos.x,n.pos.z,n.pos.y);if(y!==null)n.pos.y=y;}return d;}
const world=new CollisionWorld(map);const mission=map as unknown as Mission,rules=rulesData as Rules,nav=new NavGrid(world),boxes=sightBoxes({...map,walls:map.walls.filter(w=>!rawMap.collisionOnlyIds?.includes(w.id))});const doors=new DoorSystem(world,boxes,rawMap.doors??[]);
let doorMotion:DoorMotion|undefined;
const doorViews=doors.doors.map(state=>{
 const d=state.def,leaf=box('door-leaf-'+d.id,d.x,d.y,d.z,d.w,d.h,d.d,'#625844',group(d.floor??0));
 leaf.matrixAutoUpdate=true;leaf.visible=state.closed;
 return {state,leaf,offset:state.closed?0:1};
});
let director=onStage(new Director(mission,world,nav,boxes,rules));
const crowdCount=new URLSearchParams(location.search).get('crowd');
const crowdMultiplier=crowdCount==='0'?0:crowdCount==='120'?2:1;
let crowdAudio:AudioContext|undefined,lastScream=-Infinity;
let crowd=new ClubCrowd(director,crowdData,crowdMultiplier),crowdView:CrowdView|undefined;
let trace=new ClubTrace(director);
const makeSchedule=(clock:MissionClock,events:MissionEvents):EngineSchedule=>def.createSchedule?.({data:scheduleData,places:map.schedulePlaces,director,clock,events,traversals:map.traversals})
 ??new TraversalSchedule(scheduleData,map.schedulePlaces,director,clock,events,map.traversals);
let events=new MissionEvents(),clock=new MissionClock(rulesData.schedule,events),schedule=makeSchedule(clock,events),dialogue=new DialogueSystem(dialogueData,map.schedulePlaces,director,clock,rulesData.dialogue,events);
let lastAlert=0;let exploration=false;
function toggleExploration(){exploration=!exploration;document.body.classList.toggle('exploration',exploration);$('#explore').textContent=`探索表示 ${exploration?'なし':'あり'} · N`;}
let m3=new M3System(director,hides,rulesData.m3);m3.venue=def.text.venue??m3.venue;m3.heldItem=()=>detection.held;m3.canHide=canHide;const m3View=new M3View(scene);let m4=new M4System(director,map.checkpoints as Checkpoint[],rulesData.m4,hides);const m4View=new M4View(scene);let training=false,m4Training=false,enteredStaff=false;
let m53:MissionScript=withScriptDefaults(def.createScript({director,m3,m4,clock,events,chances:chancesData,schedule}));m53.onTargetDown=(at,t)=>crowd.gasp(at,t);crowd.onPanic=at=>m53.alarm?.(at,'scream');crowd.evacuation=m53.evacuation??null;
const newM57=()=>new EngineTraversal(director,map.traversals,map.traversalRules,(link,p)=>traversalAvailable(link,p,doors));let m57=newM57();
// The mission flow and the score ledger are rebuilt with every mission; the loadout is what the briefing chose.
// pickup (ROADMAP H46, 2026-11-06): '' carries the pistol in; a pickup id leaves it there in advance (past the frisk).
type Pickup={id:string;label:string;note?:string;x:number;z:number;floor:number};const pickups:Pickup[]=(missionData as {pickups?:Pickup[]}).pickups??[];
// One pistol at most (2026-11-06): it is carried in, or left at one pickup. The HITMAN-style planning screen is in the UI lab
// (src/menus.ts, ui-lab.html) until it is finished; its loadout rules are src/loadout.ts.
// HD11 (2026-11-07): the briefcase can be chosen too; the agent starts holding it and the gun may wait inside (pickup 'case').
// The screen reads choices and src/loadout.ts cleans them (one gun at most, a gun in the case only with a case).
const loadoutMission=missionData as unknown as LoadoutMission,cases:Choice[]=loadoutMission.cases??[];
// The exits as the HUD names them: 正門前（E1）か西の搬入路（E2）.
const exitList=(map.exits??[]) as {id:string;label:string}[],exitWords=exitList.map(e=>`${e.label}（${e.id}）`).join('か');
const firstStart=(missionData.starts as {id:string}[])[0]?.id??'';
let loadout:Loadout={tools:missionData.tools.map(t=>t.id),pistol:'',start:firstStart,pickup:'',case:''},prepOpen=false;
let flow=new MissionFlow(missionData.targets,director,events),ledger=new ScoreLedger(events,()=>undefined),lastResult:MissionResult|null=null;
const combatRules=combatData as unknown as CombatRules,weaponDefs=weaponsData as unknown as Record<string,WeaponDef>;
// ROADMAP H15 (2026-11-06): radios the agent can switch on to bring someone over (devices.ts).
const cleanerIds:string[]=(missionData as {cleaners?:string[]}).cleaners??[];
const deviceDefs:DeviceDef[]=rawMap.devices??(missionData as {devices?:DeviceDef[]}).devices??[];
const detData=withDutyBlend(detectionData as unknown as DetectionData,m53.blendSpots);let detection=new DetectionSystem(director,events,m3.hotel,map.cameras as Camera[],detData,map);detection.blendBlocked=()=>!!m53.blendBlocked?.();const itemTable=itemMaster(weaponDefs,rulesData.m4.items,detData.items);detection.items=itemTable;m4.items=itemTable;const detectionView=new DetectionView(scene,detection,map,group);let devices=new DeviceSystem(director,deviceDefs,f=>plateY(map,f),cleanerIds);
// ROADMAP H06/H14/H17 (2026-11-06): blood that stays, and the cleaner who cleans it with the vacuum (chores.ts).
let chores=new ChoreSystem(director,devices,cleanerIds);
let combat=new CombatSystem(director,events,m3.hotel,combatRules,weaponDefs,map.reinforcements).stock(),wasFighting=false,qDown=-1,fireHeld=false,firePressed=false;const combatView=new CombatView(scene);combat.items=itemTable;
let clubWeapons:ClubWeapons;
const storage=stageStorage(map as unknown as Mission&StageStorage);let bodyRecovery:BodyRecovery|undefined,lostProperty:LostProperty|undefined;
let npcViews:NpcView[]=[],panelProgress=0,panelDone=false,coins=rules.noise.coins,tampering=false,missionOver:''|'win'|'caught'='',missionTime=0,peakSuspicion=0;
const coinPickups=new LandedCoinPickups();
const coinsInFlight:{mesh:T.Mesh;from:T.Vector3;to:T.Vector3;t:number}[]=[],landedCoins:T.Mesh[]=[],ripples:T.Mesh[]=[];const spawnPosition=():Position=>({...rawMap.spawn,y:rawMap.spawn.y??0});let position=spawnPosition(),previous={...position},currentFloor=floorOf(position.y);
let unlockedAt=-Infinity,viewMode:ViewMode='third',camYaw=map.spawnHeading,camPitch=.3,camReach=THIRD_DISTANCE[1],pointerLocked=false;
let heading=map.spawnHeading,previousHeading=map.spawnHeading,targetHeading=map.spawnHeading,turnRate=0,zoom=1,crouched=false,crouchBlend=0,paused=false,mapOpen=false,helpOpen=false,mapFloor=0;
let guideIndex=-1,guideStarted=0,guideFrames=0,guideStall=0;let velocity={x:0,z:0},slope=0,forwardAccel=0,gaitSpeed=0;let keys=new Set<string>();const actionPresses=new Set<string>();let travelled=0,sawFade=false,visitedUpper=false,returned=false;
const guideTrace:{floor:number;y:number;fade:number}[]=[];
const shoulder=new AimShoulder(),gamepad=new GamepadInput();
let padUse=false;
let padFrame:ReturnType<GamepadInput['poll']>=null,padFire=false,padAimGun='';
const aiming=()=>!!combat.held&&!m3.locked&&!m4.locked&&!m53.locked&&!m57.locked;
let lastPointer=-Infinity;const pointer=new T.Vector2();const aimRay=new T.Raycaster();let cursorPoint:T.Vector3|null=null;
const avatar=new T.Group();avatar.name='player';scene.add(avatar);const leanGroup=new T.Group();leanGroup.rotation.order='YXZ';avatar.add(leanGroup);
let modelReady=false,modelError='';const staticLockers:T.Object3D[]=[];
let rig:Rig|undefined;const locomotion=new Locomotion();let lastPose:Pose|undefined;
const applyPose=(p:Pose)=>rig?.apply(p);
// The chosen proportions (whole-body scale about the feet plus bone scales) and personal gait.
let bodyHeight=1;
function applyAgent(){if(!playerScene||!rig)return;applyLook(playerScene,agentLook);rig.setBody(bodyScales(agentLook));bodyHeight=heightScale(agentLook);leanGroup.scale.setScalar(bodyHeight);locomotion.style=gaitStyleOf(agentLook.gait);}
async function loadPlayer(){try{const bytes=Uint8Array.from(atob(PLAYER_BASE64),c=>c.charCodeAt(0));const g=await new GLTFLoader().parseAsync(bytes.buffer,'');leanGroup.add(g.scene);playerScene=g.scene;g.scene.userData.characterId='wardrobe';creatorTemplate=clone(g.scene);characterTemplates.set('wardrobe',creatorTemplate);g.scene.traverse(o=>{if((o as T.Mesh).isMesh){o.castShadow=true;o.receiveShadow=true;}});applyLook(g.scene,agentLook);const loader=new GLTFLoader(),models=npcTemplates;await Promise.all(Object.entries(NPC_MODELS).map(async([id,b64])=>{try{models.set(id,(await loader.parseAsync(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer,'')).scene);}catch(e){console.error('NPC model failed',id,e);}}));
 const outfits=new Set([...mission.npcs.map(n=>n.model),...Object.values(rulesData.m4.uniformModels)]);
 await Promise.all([...outfits].map(async id=>{
  const url=id&&eventOutfits.get(id);
  if(url)models.set(id,(await loader.loadAsync(url)).scene);
 }));
 await Promise.all(Object.entries(CHARACTER_MODELS).map(async([id,b64])=>{const gltf=await loader.parseAsync(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer,'');gltf.scene.userData.characterId=id;characterTemplates.set(id,gltf.scene);}));
 await m3View.load(m3);await loadItemModels();
 for(const place of [storage.item,storage.body]){
  if(!place?.marker)continue;
  const crate=itemModel('storage_crate');if(!crate)continue;
  crate.name='storage-'+place.id;
  crate.position.set(place.marker.x,place.y,place.marker.z);
  crate.rotation.y=place.marker.heading??0;
  group(floorOf(place.y)).add(crate);
 }
 for(const b of map.blockers.filter(b=>prefabOf(b)==='locker')){const locker=(await loader.parseAsync(Uint8Array.from(atob(M3_MODELS.locker),c=>c.charCodeAt(0)).buffer,'')).scene;locker.name='club-static-locker';const size=new T.Box3().setFromObject(locker).getSize(new T.Vector3());locker.scale.set(b.w/size.x,b.h/size.y,b.d/size.z);const bounds=new T.Box3().setFromObject(locker),center=bounds.getCenter(new T.Vector3());locker.position.set(b.x-center.x,b.y-bounds.min.y,b.z-center.z);group(b.floor??0).add(locker);staticLockers.push(locker);}
 for(const locker of m3View.lockers){const h=hides.find(h=>h.id===locker.id)!;locker.root.rotation.y=h.heading+Math.PI;const size=new T.Box3().setFromObject(locker.root).getSize(new T.Vector3());locker.root.scale.multiply(new T.Vector3((h.size?.w??.65)/size.x,(h.size?.h??2)/size.y,(h.size?.d??.9)/size.z));group(floorOf(h.y)).add(locker.root);}await combatView.load();combatView.warm(()=>renderer.compile(scene,camera));for(const c of await buildCover(map.blockers as Block[]))group(c.floor).add(c.mesh);for(const c of map.checkpoints){box('CHK_'+c.id,c.x,c.y+.01,c.z,c.width,.025,.08,'#d9b55c');navLabels.push({text:'検査 B',x:c.x,y:c.y+2.4,z:c.z,floor:floorOf(c.y)});}
 npcViews=director.npcs.map((n,i)=>new NpcView(models.get(mission.npcs[i].model??'')??g.scene,n,scene,!!storage.body));npcViews.forEach((v,i)=>v.model=mission.npcs[i].model??'');for(const v of npcViews){
  deco.dressNpc?.(v);
  v.onPosed=view=>combatView.npc(view,clock.elapsed);primeNpc(v);
 }rig=new Rig(g.scene);applyAgent();
 // walk1 is a two-pose sketch whose stride is half the travel speed; the procedural gait replaces it.
 if(!rig.has(['pelvis','thighl','shinl','footl','upperarml','forearml']))throw new Error('リグの骨が不足しています');crowdView=new CrowdView(scene,models,crowd);modelReady=true;
 // The briefing opens first; the saved look is applied now since the creator is no longer the first screen.
 chooseCharacter();creatorOpen=false;openPrep();}catch(e){modelError=String(e);const replacement=new T.Mesh(new T.CapsuleGeometry(.24,1.18,4,8),material('#2b2e35'));replacement.position.y=.85;leanGroup.add(replacement);console.error('Player load failed',e);creatorOpen=false;toast('モデル読込失敗：代替表示です。');}$('#load').classList.add('gone');}
function chooseCharacter(){if(playerScene)leanGroup.remove(playerScene);playerScene=clone(characterTemplates.get(agentLook.character)??creatorTemplate!);leanGroup.add(playerScene);playerScene.traverse(o=>{if((o as T.Mesh).isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});rig=new Rig(playerScene);applyAgent();m4View.refresh(playerScene,rig,m4,agentLook,npcTemplates);}
// The character creator opens first, and again from the pause menu (which restarts the mission).
function showCreator(restart:boolean,after?:()=>void){if(!playerScene||!creatorTemplate)return;creatorOpen=true;keys.clear();actionPresses.clear();unlockPointer();$('#pause-modal').classList.remove('open');paused=false;
 // The creator gets a copy taken before the game ever posed the skeleton, so its rest pose is the true one.
 openCreator(creatorTemplate,agentLook,chosen=>{agentLook=chosen;saveLook(agentLook);chooseCharacter();creatorOpen=false;if(after){after();return;}if(restart)reset();toast(`${agentLook.codename}、${def.text.brief}`);focusGame();lockPointer();},characterTemplates);}
function toast(text:string){toastText=text;toastAt=lastNow;}

function focusGame(){canvas.focus({preventScroll:true});}
function lockPointer(){if(viewMode!=='overhead'&&!pointerLocked&&canvas.requestPointerLock)Promise.resolve(canvas.requestPointerLock()).catch(()=>{});}
function unlockPointer(){if(pointerLocked)document.exitPointerLock();}
function setPause(value:boolean){paused=value;keys.clear();actionPresses.clear();$('#pause-modal').classList.toggle('open',value);if(value){unlockPointer();$('#resume').focus();}else{focusGame();lockPointer();}}
function setMap(value:boolean){mapOpen=value;keys.clear();actionPresses.clear();mapFloor=currentFloor;$('#map-modal').classList.toggle('open',value);if(value){unlockPointer();$('#close-map').focus();}else{focusGame();lockPointer();}}
function setView(mode:ViewMode){viewMode=mode;camera.fov=mode==='overhead'?30:mode==='first'?72:55;camera.near=mode==='overhead'?.1:.04;camera.updateProjectionMatrix();setZoom(mode==='overhead'?0:1);camPitch=mode==='first'?.1:.3;camYaw=heading;
 document.body.dataset.view=mode;$('#view-mode').textContent=`視点 ${VIEW_LABEL[mode]} · V`;if(mode==='overhead')unlockPointer();snapCamera();}
function reset(){window.dispatchEvent(new Event('clean-hands:before-reset'));restartHold.clear();training=false;m4Training=false;enteredStaff=false;position=spawnPosition();previous={...position};currentFloor=floorOf(position.y);guideIndex=-1;heading=previousHeading=targetHeading=camYaw=map.spawnHeading;turnRate=0;velocity={x:0,z:0};slope=forwardAccel=gaitSpeed=0;locomotion.reset();crouched=false;crouchBlend=0;travelled=0;sawFade=false;visitedUpper=false;returned=false;guideTrace.length=0;keys.clear();actionPresses.clear();startMission();snapCamera();}
function startMission(){activeCover=undefined;shoulder.reset();padAimGun='';padFire=false;padUse=false;doors.reset();for(const v of doorViews)v.offset=v.state.closed?0:1;director=onStage(new Director(mission,world,nav,boxes,rules));trace=new ClubTrace(director);crowd=new ClubCrowd(director,crowdData,crowdMultiplier);crowdView?.sync(crowd);events=new MissionEvents();clock=new MissionClock(rulesData.schedule,events);schedule=makeSchedule(clock,events);dialogue=new DialogueSystem(dialogueData,map.schedulePlaces,director,clock,rulesData.dialogue,events);lastAlert=0;$<HTMLSelectElement>('#time-rate').value='1';m3=new M3System(director,hides,rulesData.m3);m3.venue=def.text.venue??m3.venue;m3.heldItem=()=>detection.held;m3.canHide=canHide;m4=new M4System(director,map.checkpoints as Checkpoint[],rulesData.m4,hides);m53=withScriptDefaults(def.createScript({director,m3,m4,clock,events,chances:chancesData,schedule}));m53.onTargetDown=(at,t)=>crowd.gasp(at,t);crowd.onPanic=at=>m53.alarm?.(at,'scream');crowd.evacuation=m53.evacuation??null;m57=newM57();
 flow=new MissionFlow(missionData.targets,director,events);ledger=new ScoreLedger(events,id=>{const n=director.npcs.find(n=>n.id===id);return n&&{role:n.role,target:n.target};});lastResult=null;
 doorMotion=undefined;
 director.onSpotted=n=>events.emit({type:'player.spotted',time:clock.elapsed,id:n.id});m3.onFound=(body,witness)=>{m53.bodyFound?.(body,witness);events.emit({type:'body.found',time:clock.elapsed,id:body.id,life:body.life==='dead'?'dead':'unconscious',judgement:body.deathKind});
 // A body found in its underwear tells security whose uniform the intruder wears (Hitman 2: Silent Assassin; playtest
 // 2026-11-03: a stripped manager was found and the manager's suit still passed). Only guards learn it (compromisedBy).
  if(m4.isUndressed(body)){const outfit=body.outfit??m4.rules.roleDisguise[body.role]??'suit';director.compromised.add(outfit);if(outfit===m4.disguise)toast(`服を奪われた${body.label}が見つかった。警備がこの服を疑っている。`);}};
 if(!loadout.tools.includes('poison_lethal'))m53.poison=0;const carried=m4.extraInventory;m4.extraInventory=()=>[...(carried?.()??[]),...(isCase(detection.held)&&detection.caseGun?[detection.caseGun.id]:[]),...detection.back,...detection.pocket,...combat.guns.map(g=>g.id),...(coins>0?['coin']:[]),...(detection.held?[detection.held]:[])];
 combat=new CombatSystem(director,events,m3.hotel,combatRules,weaponDefs,map.reinforcements).stock();if(loadout.pistol){const at=pickups.find(p=>p.id===loadout.pickup);if(at)combat.stash(loadout.pistol,{x:at.x,y:plateY(map,at.floor),z:at.z});else combat.equip(loadout.pistol);}combatView.reset();detection=new DetectionSystem(director,events,m3.hotel,map.cameras as Camera[],detData,map);detection.blendBlocked=()=>!!m53.blendBlocked?.();combat.items=itemTable;detection.items=itemTable;
 // HD11: a case brought in starts in hand; a gun chosen to wait in it goes inside (out of sight; a frisk finds it).
 if(loadout.case){detection.held=loadout.case;if(loadout.pistol&&loadout.pickup===IN_CASE){const g=combat.guns.find(x=>x.id===loadout.pistol);if(g){combat.guns.splice(combat.guns.indexOf(g),1);if(combat.hand===g.id)combat.hand='';detection.caseGun=g;}}}m4.items=itemTable;detectionView.reset();devices=new DeviceSystem(director,deviceDefs,f=>plateY(map,f),cleanerIds);chores=new ChoreSystem(director,devices,cleanerIds);chores.onErrand=n=>schedule.states.delete(n.id);bindTrace();setBlackout(false);wasFighting=false;fireHeld=false;firePressed=false;
 for(const v of npcViews.splice(director.npcs.length))v.group.removeFromParent();npcViews.forEach((v,i)=>{v.bind(director.npcs[i]);v.npc.actionTime=i*.83;primeNpc(v);});panelProgress=0;panelDone=false;coins=loadout.tools.includes('coin')?rules.noise.coins:0;tampering=false;missionOver='';missionTime=0;peakSuspicion=0;clearCoinProps();(panelLamp.material as T.MeshStandardMaterial).color.set('#3fdc8c');(panelLamp.material as T.MeshStandardMaterial).emissive.set('#3fdc8c');$('#result-modal').classList.remove('open');}
function setZoom(value:number){zoom=value;}
function startGuide(){if(guideIndex>=0){guideIndex=-1;toast('案内ルートを中断しました。');return;}reset();guideIndex=0;guideStarted=performance.now();guideFrames=0;guideStall=0;$('#qa-result').textContent='案内ルート実行中。通常と同じ固定ステップ・衝突・カメラを使用。';toast('ロビーを抜け、大階段から2Fへ。移動キーで中断できます。');focusGame();}
// Practice set-ups (GameDef.training, 2026-11-10 Issue #1): who stands where, what lies ready, what the HUD asks. A map
// without them has no practice buttons.
function practise(t:TrainingDef|undefined){if(!t)return false;reset();training=true;
 for(const n of director.npcs){n.scheduled=false;n.scheduledAway=false;n.scheduleAction='';n.talking=false;n.life='unconscious';n.bodyMode='hidden';}
 for(const a of t.actors){const n=director.npcs.find(n=>n.id===a.id);if(!n)continue;n.life=a.down?'unconscious':'active';if(a.down)n.fall=1;n.bodyMode='ground';n.pos={x:a.x,y:0,z:a.z};n.heading=a.heading;
  n.route.splice(0,n.route.length,[a.x,a.z,600]);n.routeIndex=0;n.wait=600;n.look?.splice(0,2,a.x+Math.sin(a.heading),a.z+Math.cos(a.heading));if(a.zone)n.post.splice(0,n.post.length,a.zone);}
 for(const c of t.clothes??[])m4.clothes.push({id:c.id,disguise:c.disguise,pos:{x:c.x,y:0,z:c.z}});
 position={x:t.player.x,y:0,z:t.player.z};previous={...position};heading=previousHeading=targetHeading=camYaw=t.player.heading;currentFloor=0;
 npcViews.forEach((v,i)=>{v.bind(director.npcs[i]);v.npc.actionTime=i*.83;primeNpc(v);});snapCamera();$('#debug').removeAttribute('open');toast(t.text);focusGame();return true;}
function startTraining(){practise(def.training?.m3);}
function startM4Training(){if(practise(def.training?.m4))m4Training=true;}
$('#m4-training').onclick=startM4Training;$('#m3-training').onclick=startTraining;$('#m3-discover').onclick=()=>{const d=def.training?.m3?.discover;if(!training||!d){toast('先に背後アクション練習を開始してください。');return;}const n=director.npcs.find(n=>n.id===d.id);if(!n)return;n.heading=d.heading;n.look?.splice(0,2,n.pos.x+Math.sin(d.heading),n.pos.z+Math.cos(d.heading));toast(d.text);focusGame();};$('#m3-normal').onclick=()=>{training=false;reset();focusGame();};
$('#explore').onclick=toggleExploration;document.body.classList.toggle('exploration',exploration);$('#guide').onclick=startGuide;$('#change-look').onclick=()=>showCreator(true);$('#retry').onclick=()=>{reset();focusGame();lockPointer();};$('#result-prep').onclick=()=>openPrep();$('#to-prep').onclick=()=>{setPause(false);openPrep();};$('#prep-go').onclick=()=>startFromPrep();$('#prep-look').onclick=()=>{prepOpen=false;$('#prep-modal').classList.remove('open');showCreator(false,()=>openPrep());};$('#pause').onclick=()=>setPause(true);$('#resume').onclick=()=>setPause(false);$('#reset').onclick=()=>{reset();setPause(false);};$('#view-mode').onclick=()=>{cycleView();focusGame();};$('#help').onclick=()=>{helpOpen=true;keys.clear();actionPresses.clear();unlockPointer();$('#help-modal').classList.add('open');$('#close-help').focus();};$('#close-help').onclick=()=>{helpOpen=false;$('#help-modal').classList.remove('open');focusGame();lockPointer();};$('#close-map').onclick=()=>setMap(false);
document.querySelectorAll<HTMLButtonElement>('[data-map-floor]').forEach(b=>b.onclick=()=>{mapFloor=Number(b.dataset.mapFloor);});
function keyDown(e:KeyboardEvent){if(creatorOpen||prepOpen||(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea')))return;if(['Tab','Escape','AltLeft','AltRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.repeat)return;
 if(e.code==='KeyN'){toggleExploration();return;}if(e.code==='Escape'){if(performance.now()-unlockedAt<350)return;if(helpOpen){helpOpen=false;$('#help-modal').classList.remove('open');focusGame();}else if(mapOpen)setMap(false);else setPause(!paused);return;}
 if(missionOver){if(e.code==='KeyR'||e.code==='Enter'){reset();toast('最初からやり直します。');}return;}
 if(e.code==='Tab'&&!paused&&!helpOpen){setMap(!mapOpen);return;}if(paused||mapOpen||helpOpen)return;
 if(e.code==='KeyG'){if(!m53.locked&&!throwHeld())throwCoin();return;}
 if(e.code==='KeyQ'){qDown=performance.now();return;}if(e.code==='KeyR'&&combat.hand){if(combat.reload()){combatView.play('reload',performance.now(),combat.hand);toast('弾を込める。');}return;}
 if(e.code==='KeyE'&&!training&&!m57.locked&&!m3.hiddenIn&&combat.nearestDrop(position)&&!m3.body(position)&&!m3.dragged){const got=clubWeapons.pickup(playerView());if(got){trace.instant(clock.elapsed,playerView(),'pickup',got);toast(`${got}を拾った。`);}return;}
 if(e.code==='Space'){firePressed=true;fireHeld=true;return;}
 // K: the sword in hand onto the back (two at most), or the one on the back into the hand. (H is the wire, B the frisk.)
 if(e.code==='KeyK'&&!training){if(combat.hand&&!detection.held&&detection.back.length){combat.hand='';}const r=detection.holster();toast(r==='on'?`刀を背中に背負った（${detection.back.length}/2）。見えているので違法。`:r==='off'?'背中の刀を抜いた。':detection.held&&!detection.canHolster()?(detection.back.length>=2?'背中はもういっぱい（2本まで）。':'背中に背負えるのは刀だけ。'):'背中に何もない。');return;}
 // I with a case (briefcase, toolbox) in hand: the gun (the long one first) goes into it out of sight, or comes back out.
 if(e.code==='KeyI'&&!training){if(!isCase(detection.held)){toast('ブリーフケースか工具箱を持っている時に使えます。');return;}
  if(detection.caseGun){const g=detection.caseGun,cls=weaponDefs[g.id].class;if(combat.guns.some(x=>weaponDefs[x.id].class===cls)){toast('同じ種類の銃を持っているので出せない。');return;}combat.guns.push(g);detection.caseGun=null;detection.caseOpenedAt=performance.now();m4.revision++;toast(`ケースから${weaponDefs[g.id].label}を出した。`);return;}
  const g=combat.guns.find(x=>weaponDefs[x.id].class==='long')??combat.guns.find(x=>x.id===combat.hand)??combat.guns[0];if(!g){toast('しまう銃がない。');return;}
  combat.guns.splice(combat.guns.indexOf(g),1);if(combat.hand===g.id)combat.hand='';detection.caseGun=g;detection.caseOpenedAt=performance.now();m4.revision++;toast(`${weaponDefs[g.id].label}をケースにしまった。見えないが、検査では見つかる。`);return;}
 if(e.code==='KeyU'&&!training){const put=detection.putDown(position);if(put)toast(`${put}を置いた。`);return;}
 if(e.code==='KeyE'&&!training&&!m3.body(position)&&!m3.dragged&&!m3.locked&&!m53.locked&&!m53.prompt(playerView())&&!m57.locked&&!m57.prompt(playerView())){
  if(detection.blend){detection.stopBlend();toast('溶け込みをやめた。');return;}
  if(doorMotion)return;
  const door=doors.near(position);
  if(door){
   if(!doors.action(door,detection.held,m4.inventory())){finishDoorUse(door);return;}
   doorMotion=new DoorMotion(door,position,combat.hand||detection.held&&detection.held!=='crowbar'?'l':'r');
   return;
  }
  const cover=coverAt(rawMap.playerCover??[],nav,position);
  if(cover){
   if(activeCover===cover){activeCover=undefined;}
   else{activeCover=cover;crouched=true;position={...cover.at};velocity={x:0,z:0};heading=previousHeading=targetHeading=cover.heading;}
   return;
  }
  if(devices.near(position)){const d=devices.toggle(position);if(!d)return;toast(devices.on.has(d.id)?`${d.label}を${d.kind==='sink'?'開けた':'点けた'}。${d.kind==='sink'?'担当の清掃員が':'近くの人が'}${DEVICE_KINDS[d.kind].doing}。`:`${d.label}を${d.kind==='sink'?'閉めた':'消した'}。`);return;}
  // Taking a tool puts the gun away first, so the hand never holds both.
  if(detection.nearestItem(position)){if(combat.hand)combat.hand='';const got=detection.pickup(position)!;trace.instant(clock.elapsed,playerView(),'pickup',got);const l=detection.legality(detection.held,m4.disguise);toast(l.legality==='suspicious'?(l.ok?`${got}を持った。この服なら怪しまれない。`:`${got}を持った。この服では怪しまれる。`):`${got}を持った。`);return;}
  const spot=detection.startBlend(playerView());if(spot){targetHeading=spot.heading;toast(`${spot.label}（溶け込み中）。Eか移動でやめる。`);return;}
  if(detection.nearRecorder(position))detection.beginRecorder(permission(rules,m4.disguise,zoneAt(mission.zones,position.x,position.z,currentFloor))==='allow');}
 if(e.code==='KeyY'){if(viewMode==='third')shoulder.swap(aiming());return;}
 if(e.code==='KeyZ'){setZoom((zoom+1)%3);return;}if(e.code==='KeyV'){cycleView();return;}if(e.code==='KeyC'){activeCover=undefined;if(!crouched||!world.blocked(position.x,position.y,position.z,1.8))crouched=!crouched;return;}
 keys.add(e.code);if(['KeyE','KeyF','KeyX','KeyJ','KeyP'].includes(e.code))actionPresses.add(e.code);if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))guideIndex=-1;return true;
}
window.addEventListener('keydown',keyDown);
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyR')restartHold.clear();if(e.code==='Space')fireHeld=false;if(e.code==='KeyQ'&&qDown>=0){const held=performance.now()-qDown;qDown=-1;if(missionOver||paused||mapOpen||helpOpen||creatorOpen||prepOpen||training)return;
  if(held>=700){const g=combat.drop(position);if(g)toast(`${weaponDefs[g.id].label}を捨てた。`);return;}const was=combat.hand,now=combat.cycle();if(now)combat.hand=now;
  // One thing in the right hand (2026-11-05): a tool that cannot be pocketed is set down when a gun comes out.
  // A sword goes onto the back rather than the floor (full spec rows 69/72: hand and back are exclusive).
  const put=now&&detection.held?(detection.canHolster()?(detection.holster(),toast('刀を背中に背負った。'),null):detection.putDown(position)):null;combatView.play(now?'draw':'holster',performance.now(),now||was);if(now)toast(`${put?put+'を置いて、':''}${weaponDefs[now].label}を構えた。見られると撃ち合いになる。`);}});window.addEventListener('blur',()=>{keys.clear();actionPresses.clear();if(modelReady&&!mapOpen&&!helpOpen&&!creatorOpen&&!prepOpen&&!missionOver)setPause(true);});document.addEventListener('visibilitychange',()=>{keys.clear();actionPresses.clear();});
function cycleView(){setView(VIEW_ORDER[(VIEW_ORDER.indexOf(viewMode)+1)%VIEW_ORDER.length]);toast(`視点：${VIEW_LABEL[viewMode]}`+(viewMode==='overhead'?'':' · クリックでマウス視点'));}
function padAction(action:PadAction,down:boolean){
 if(action==='fire'){padFire=down;if(down)firePressed=true;return;}
 if(action==='aim'){
  if(down&&!training&&!m3.locked&&!m4.locked&&!m53.locked&&!m57.locked&&!combat.hand&&!detection.held&&combat.guns.length){
   padAimGun=combat.cycle();
   combatView.play('draw',performance.now(),padAimGun);
  }else if(!down&&padAimGun){
   if(combat.hand===padAimGun){combat.hand='';combatView.play('holster',performance.now(),padAimGun);}
   padAimGun='';
  }
  return;
 }
 const code={crouch:'KeyC',use:'KeyE',view:'KeyV',shoulder:'KeyY'}[action];
 if(action==='use'){
  const wasHeld=keys.has(code);
  padUse=down&&keyDown(new KeyboardEvent('keydown',{code}))===true;
  if(down&&!wasHeld)keys.delete(code);
  return;
 }
 if(down)keyDown(new KeyboardEvent('keydown',{code}));
}
function look(dx:number,dy:number){if(viewMode==='overhead'||paused||mapOpen||helpOpen)return;const [lo,hi]=PITCH_LIMIT[viewMode];camYaw=Math.atan2(Math.sin(camYaw-dx*.0024),Math.cos(camYaw-dx*.0024));camPitch=T.MathUtils.clamp(camPitch+dy*.0022,lo,hi);}
// 2026-11-06: what the one-file mobile page (mobile.ts, touch.ts) needs from inside the game; keys go in as key events.
Object.assign(window,{__mobile:{look,aim:(x:number,y:number)=>{pointer.set(x/innerWidth*2-1,-y/innerHeight*2+1);lastPointer=performance.now();},blocked:()=>creatorOpen||prepOpen||paused||mapOpen||helpOpen||!modelReady||!!missionOver,state:()=>({crouched,hasWire:m4.hasWire||isWireVariant(detection.held),armed:!!combat.hand}),drop:()=>{const g=combat.drop(position);if(g)toast(`${weaponDefs[g.id].label}を捨てた。`);}}});
document.addEventListener('pointerlockchange',()=>{const was=pointerLocked;pointerLocked=document.pointerLockElement===canvas;if(was&&!pointerLocked)unlockedAt=performance.now();if(was&&!pointerLocked&&viewMode!=='overhead'&&!paused&&!mapOpen&&!helpOpen&&modelReady&&!creatorOpen&&!missionOver)setPause(true);});
document.addEventListener('mousemove',e=>{if(pointerLocked)look(e.movementX,e.movementY);});
// Without pointer lock (denied or embedded), dragging with the left button still turns the view.
canvas.addEventListener('pointermove',e=>{if(!pointerLocked&&e.buttons&1)look(e.movementX,e.movementY);});
canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);lastPointer=performance.now();if(viewMode==='overhead')$('#aim').style.cssText=`display:block;left:${e.clientX-4}px;top:${e.clientY-4}px`;});canvas.addEventListener('pointerleave',()=>{$('#aim').style.display='none';lastPointer=-Infinity;});canvas.addEventListener('pointerdown',e=>{if(combat.hand&&e.button===0&&(pointerLocked||viewMode==='overhead')&&!paused&&!mapOpen&&!helpOpen&&!missionOver&&!creatorOpen&&!prepOpen){firePressed=true;fireHeld=true;}focusGame();lockPointer();});addEventListener('pointerup',e=>{if(e.button===0)fireHeld=false;});

const camTarget=new T.Vector3(position.x,.8,position.z),camDesired=new T.Vector3();const azimuth=Math.PI/4,elevation=50*Math.PI/180;
const ACTION_LABEL:Record<string,string>={club_press:'ドロップ',meet_dock:'密会',chat:'談笑',photo:'記念撮影',tour:'ヨット見学',lounge:'休憩',tasting:'試飲・試食',drink:'飲む',speech:'スピーチ',wait:'待機',phone:'電話',work:'仕事',massage:'マッサージ',dance:'ダンス',escort:'付き添い',serve:'給仕',cook:'料理',clean:'掃除',inspect:'点検',camera:'撮影',radio:'無線',massage_work:'施術',absent:'到着前'};
const PHASE_LABEL:Record<string,string>={moving:'移動中',acting:'行動中',paused:'中断',inactive:'行動不能',away:'到着前'};
const timeText=(seconds:number)=>`${Math.floor(seconds/60).toString().padStart(2,'0')}:${Math.floor(seconds%60).toString().padStart(2,'0')}`;
function jumpTime(seconds:number){clock.jump(seconds);m53.seek();syncBlackout();schedule.sync(0);dialogue.seek();missionTime=clock.elapsed;}
$('#time-rate').onchange=()=>{clock.setRate(Number($<HTMLSelectElement>('#time-rate').value));keys.clear();};
$('#time-jump').onclick=()=>{const minutes=Number($<HTMLInputElement>('#time-minute').value);if(Number.isFinite(minutes)&&minutes>=0){jumpTime(minutes*60);toast(`${timeText(clock.time)}へ。人は現在地から予定先へ移動します。`);}};
// Each thing carried, coloured for this outfit: red illegal, yellow suspicious here, white fine.
function updateCombatUi(){const rec=$('#rec-status'),watch=training?[]:detection.watching(playerView());rec.className=detection.recorded?'rec':watch.length?'watch':'';rec.textContent=training?'':detection.recorded?`● 記録あり（${detection.recordReason}）`:watch.length?'◎ カメラに映っている':'';const c=combat,g=c.held,hp=Math.round(c.hp),max=combatRules.player.health,el=$('#combat-status');if(training){el.innerHTML='';return;}
 const bar=c.fight||hp<max?`<div class="hp"><span style="width:${Math.max(0,hp)/max*100}%"></span><b>体力 ${Math.max(0,hp)}</b></div>`:'';
 const gun=g?`<div class="gun">${weaponDefs[g.id].label}　<b>${g.mag}</b> / ${g.reserve}${c.reloadT>0?'　装填中…':''}</div>`:c.guns.length?`<div class="gun dim">銃はしまっている（Q）${c.guns.some(x=>!weaponDefs[x.id].concealable)?' · 短機関銃は背中に見えている':''}</div>`:'';
 const fight=c.fight?'<div class="fight">撃ち合い中 — 視界を切って逃げろ</div>':'',closed=c.closedExits().length?`<div class="closed">封鎖中：出口${c.closedExits().join('・')}は使えない${c.waves?` · 増援 ${c.waves}波`:''}</div>`:'';
 el.innerHTML=fight+bar+gun+closed;}
function updateScheduleUi(){updateCombatUi();
 const chances=m53.chanceSnapshot(),tracked=chances.find(c=>c.tracked),field=$('#field-status');
 field.innerHTML='';
 $('#chance-hud').textContent=training?'':tracked?`${tracked.title} · ${tracked.status==='complete'?'達成':tracked.status==='lost'?'消滅':`${tracked.stage}/3 ${tracked.step}`}${tracked.status==='active'&&tracked.waitSeconds>0?` · 次の機会まで${Math.ceil(tracked.waitSeconds/60)}分`:''}`:'チャンスは準備中';
 if(mapOpen)$('#chance-list').replaceChildren(...chances.map(c=>{const b=document.createElement('button');b.textContent=`${c.tracked?'▶ ':''}${c.title} · ${c.status==='undiscovered'?`未発見（手がかり：${(chancesData as Record<string,{rumor?:string}>)[c.id]?.rumor??'使用人の立ち話'}）`:c.status==='complete'?'達成':c.status==='lost'?'消滅':c.stage+'/3'}`;b.disabled=c.status==='undiscovered';b.onclick=()=>m53.chances.track(c.id);return b;}));

 $('#mission-clock').textContent=training?'練習中':`探索 ${timeText(clock.time)}${clock.rate>1?' · ×4':''}`;
 const sub=!training&&!paused&&!mapOpen&&!helpOpen&&!missionOver&&!creatorOpen?dialogue.subtitle:null;
 $('#dialogue-subtitle').textContent=m53.reactionUntil>clock.elapsed&&!training?m53.reactionText:sub?`${sub.speaker}「${sub.text}」  ${sub.line+1}/${sub.total}`:'';
 $('#dialogue-subtitle').classList.toggle('visible',!!sub||!training&&m53.reactionUntil>clock.elapsed);
 if($('#debug').hasAttribute('open')||mapOpen){const states=schedule.snapshot().filter(s=>director.npcs.find(n=>n.id===s.id)?.target);
 $('#schedule-status').textContent=states.map(s=>`${s.id}: ${map.schedulePlaces[s.place as keyof typeof map.schedulePlaces].label} · ${PHASE_LABEL[s.phase]}${s.timedOut?'（移動制限時間）':''}`).join('\n')+`\n聞いた会話 ${dialogue.heard.size} / ${Object.keys(dialogueData).length}`;
 if(mapOpen)$('#target-schedules').replaceChildren(...states.map(s=>{const card=document.createElement('div'),name=document.createElement('b'),plan=document.createElement('span');name.textContent=director.npcs.find(n=>n.id===s.id)!.label+` · ${PHASE_LABEL[s.phase]}`;plan.textContent=schedule.data.actors[s.id].plan.map(e=>`${timeText(e.from)} ${map.schedulePlaces[e.place as keyof typeof map.schedulePlaces].label}（${ACTION_LABEL[e.do]??e.do}）`).join(' → ');card.append(name,plan);return card;}));
 }
}
function offset(distance:number){return new T.Vector3(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation)).multiplyScalar(distance);}
function distanceForZoom(){return [36,28,20][zoom]*Math.max(1,1.6/camera.aspect);}
function snapCamera(){camReach=THIRD_DISTANCE[zoom];if(viewMode!=='overhead'){placeViewCamera(0);return;}camTarget.set(position.x+(zoom===0?3:0),position.y+.8,position.z-(zoom===0?1:0));camera.position.copy(camTarget).add(offset(distanceForZoom()));camera.lookAt(camTarget);camera.updateMatrixWorld();}
const solids:T.Object3D[]=[];scene.traverse(o=>{const m=o as T.Mesh;if(m.isMesh&&(m.geometry.type==='BoxGeometry'||m.name==='stair-steps')&&!['sea','pool-water','pool-basin'].includes(m.name))solids.push(m);});
const camRay=new T.Raycaster(),pivot=new T.Vector3(),camWanted=new T.Vector3();
// Over-the-shoulder orbit (third) or eye camera (first). The third-person boom shortens instantly when geometry blocks it and eases back out.
let inspectionCamera:{eye:Position;target:Position}|null=null;
function placeViewCamera(dt:number){if(inspectionCamera){camera.position.set(inspectionCamera.eye.x,inspectionCamera.eye.y,inspectionCamera.eye.z);camera.lookAt(inspectionCamera.target.x,inspectionCamera.target.y,inspectionCamera.target.z);camera.updateMatrixWorld();return;}const d=lookDirection(camYaw,camPitch),r=cameraRight(camYaw);
 if(m57.hidden){const direction=m57.ductDirection()!,axis=new T.Vector3(direction.x,direction.y,direction.z).normalize();camera.position.set(avatar.position.x,avatar.position.y+.82,avatar.position.z);camera.lookAt(camera.position.clone().add(axis));camera.updateMatrixWorld();return;}
 if(viewMode==='first'){const bob=lastPose?(lastPose.hip-.795)*.8:0;camera.position.set(avatar.position.x+Math.sin(camYaw)*.2,avatar.position.y+T.MathUtils.lerp(1.64,1.0,crouchBlend)*bodyHeight+bob*bodyHeight,avatar.position.z+Math.cos(camYaw)*.2);}
 else{pivot.set(avatar.position.x,avatar.position.y+T.MathUtils.lerp(1.58,.98,crouchBlend)*bodyHeight,avatar.position.z);const offset=shoulder.offset(aiming());camWanted.set(pivot.x+r.x*offset-d.x*THIRD_DISTANCE[zoom],pivot.y-d.y*THIRD_DISTANCE[zoom],pivot.z+r.z*offset-d.z*THIRD_DISTANCE[zoom]);
  const ray=camWanted.clone().sub(pivot),full=ray.length();ray.normalize();camRay.set(pivot,ray);camRay.far=full+.25;const hit=camRay.intersectObjects(solids,false)[0];const allowed=hit?Math.max(.35,hit.distance-.25):full;
  if(allowed<camReach||dt===0)camReach=allowed;else camReach=T.MathUtils.damp(camReach,allowed,5,dt);if(full-camReach>.6)sawFade=true;
  camera.position.copy(pivot).addScaledVector(ray,camReach);}
 camera.lookAt(camera.position.x+d.x,camera.position.y+d.y,camera.position.z+d.z);camera.updateMatrixWorld();}
setView('third');
const fadeRay=new T.Raycaster();let faded=0,moving=0,currentSpeed=0,lastUi=0,frameCost=0,frameMs=16.7;
function finishGuide(){guideIndex=-1;const result={passed:travelled>5&&sawFade&&visitedUpper&&returned,walkedMetres:Math.round(travelled*10)/10,wallFade:sawFade,upperFloor:visitedUpper,returnedToGround:returned,collisionEnabled:true,modelReady,seconds:+((performance.now()-guideStarted)/1000).toFixed(1),trace:guideTrace};$('#qa-result').textContent=JSON.stringify(result,null,2);toast(result.passed?'案内ルート完了。透過と上下階の切替を確認しました。':'案内ルート完了。動作記録を確認してください。');}
const angleDelta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
function finishDoorUse(door:DoorMotion['door']){
 const action=doors.action(door,detection.held,m4.inventory());
 const occupants=director.npcs.filter(n=>n.bodyMode==='ground'||n.active&&!n.scheduledAway).map(n=>n.pos);
 const result=doors.use(door,detection.held,m4.inventory(),[position,...occupants]);
 if(result.opened&&action==='バールでこじ開ける')events.emit({type:'item.used',time:clock.elapsed,id:'crowbar'});
 toast(result.message);
}
function fixedUpdate(dt:number){if(restartHold.step(dt/(training?1:clock.rate),keys.has('KeyR'),!!combat.hand)){reset();toast('最初からやり直します。');return;}stepThrown(dt);previous={...position};previousHeading=heading;let direction={x:0,z:0};for(const v of npcViews)v.snapshot();
 const killsBefore=m3.stats.kills;
 const actionKeys=new Set([...keys,...actionPresses]);if(padUse)actionKeys.add('KeyE');actionPresses.clear();if(!m4.hasWire&&!isWireVariant(detection.held))actionKeys.delete('KeyX');
 if(doorMotion)actionKeys.delete('KeyE');
 if(!training&&actionKeys.has('KeyP')&&!m3.locked&&!m4.locked&&!m53.locked&&!m57.locked)stepWaterPush(rawMap.water,rawMap.waterPushes??[],director,playerView(),heading);
 const e53=!training&&m53.step(dt,playerView(),actionKeys,m3.locked||m4.locked||!!m3.dragged||m3View.transferBusy||m57.locked),e57=!training&&m57.step(dt,playerView(),actionKeys,m3.locked||m4.locked||!!m3.dragged||m3View.transferBusy||m53.locked||e53),fieldE=e53||e57;
 const m3Keys=fieldE?new Set([...actionKeys].filter(k=>k!=='KeyE')):actionKeys;
 const usedE=m3.step(dt,playerView(),heading,m3Keys,m3View.transferBusy||m4.locked||m53.locked);
 // M06: a missed counter after a fake surrender is the arrest.
 if(m3.failedCounter&&!training){for(const s of m3.notices)toast(s);flow.fail('caught',clock.elapsed);endMission();return;}m4.step(dt,playerView(),heading,keys,!!m3.action||!!m3.dragged||m3View.transferBusy||m53.locked);
 for(const notice of [...m3.notices,...m4.notices,...m53.notices,...m57.notices])toast(notice);
 if(m4.action?.guard)targetHeading=Math.atan2(m4.action.guard.pos.x-position.x,m4.action.guard.pos.z-position.z);if(m3.action){const target=m3.action.container??m3.action.npc.pos;targetHeading=Math.atan2(target.x-position.x,target.z-position.z);}
 if(m3.stats.kills>killsBefore)crowd.violence(playerView(),clock.elapsed,'kill');
 void usedE;tampering=false;let speed=m3.dragged?rulesData.m3.dragSpeed:crouched?CROUCH_SPEED:keys.has('ShiftLeft')||keys.has('ShiftRight')||padFrame?.run?RUN_SPEED:WALK_SPEED;
 if(guideIndex>=0){const point=map.guide[guideIndex],last=guideIndex===map.guide.length-1,dx=point[0]-position.x,dz=point[1]-position.z,len=Math.hypot(dx,dz);
  if(len<(last?.06:.3)){guideIndex++;if(guideIndex>=map.guide.length){finishGuide();velocity={x:0,z:0};}return;}
  // Slow into each corner so the smoothed velocity turns on the route instead of drifting wide.
  direction={x:dx/len,z:dz/len};speed=Math.min(4.8,last?len*3.2:1.5+len*1.6);guideFrames++;if(guideFrames%30===0)guideTrace.push({floor:currentFloor,y:+position.y.toFixed(2),fade:faded});}
 else{const ix=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),iy=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));const stick=padFrame?.move,x=ix||iy?ix:stick?.x??0,y=ix||iy?iy:-(stick?.y??0);const unit=viewMode==='overhead'?screenMovement(x,y):cameraMovement(x,y,camYaw),strength=Math.min(1,Math.hypot(x,y));direction={x:unit.x*strength,z:unit.z*strength};if(tampering||m3.locked||m3View.transferBusy||m4.locked||m53.locked||m57.locked)direction={x:0,z:0};}
 if(crowd.people.length&&currentFloor===0&&crowd.blends(position))speed*=.8;
 if(activeCover&&(direction.x||direction.z))activeCover=undefined;
 const tx=direction.x*speed,tz=direction.z*speed,dvx=tx-velocity.x,dvz=tz-velocity.z,dv=Math.hypot(dvx,dvz),oldSpeed=Math.hypot(velocity.x,velocity.z);
 const rate=(Math.hypot(tx,tz)>oldSpeed+.01?15:22)*dt;if(dv>rate){velocity.x+=dvx/dv*rate;velocity.z+=dvz/dv*rate;}else velocity={x:tx,z:tz};
 const doorTouch=doorMotion?.advance(dt/(training?1:clock.rate));
 const doorStep=doorMotion?.displacement(position);
 const collisionStart=performance.now();
 const stepped=m3.constrainMove(position,world.move(position,(m3.locked||m3View.transferBusy||m4.locked||m53.locked||m57.locked)?0:doorStep?.x??velocity.x*dt,(m3.locked||m3View.transferBusy||m4.locked||m53.locked||m57.locked)?0:doorStep?.z??velocity.z*dt,crouched?1.45:1.8),heading);frameCollisionMs+=performance.now()-collisionStart;const transfer=m57.takeTransfer();const next=transfer??(guideIndex<0?m4.constrain(position,stepped):stepped),mx=next.x-position.x,mz=next.z-position.z;moving=Math.hypot(mx,mz);if(detection.blend&&moving>1e-3){detection.stopBlend();toast('溶け込みをやめた。');}
 // Keep only the velocity the collider allowed, so pushing into a wall does not store speed.
 if(!transfer)for(const gate of map.uniformGates??[]){if(Math.abs(position.y-gate.y)<.3&&position.z<=gate.z&&next.z>gate.z&&Math.abs(next.x-gate.x)<gate.width/2&&permission(rules,m4.disguise,map.zones.find(z=>z.id===gate.zone) as any)!=='allow'){next.x=position.x;next.y=position.y;next.z=position.z;}}velocity=transfer?{x:0,z:0}:{x:mx/dt,z:mz/dt};currentSpeed=transfer?0:moving/dt;travelled+=moving;
 // NPC bodies are solid: the agent is pushed out of them rather than walking through.
 if(guideIndex<0&&!transfer)for(const n of director.npcs){if(!n.active||n.busy)continue;const dx=next.x-n.pos.x,dz=next.z-n.pos.z,d=Math.hypot(dx,dz);if(d>1e-3&&d<.55&&Math.abs(n.pos.y-next.y)<1){const q=world.move(next,dx/d*(.55-d),dz/d*(.55-d),crouched?1.45:1.8);next.x=q.x;next.y=q.y;next.z=q.z;}}
 forwardAccel=T.MathUtils.damp(forwardAccel,(currentSpeed-oldSpeed)/dt,8,dt);slope=T.MathUtils.damp(slope,moving>1e-4?(next.y-position.y)/moving:slope,10,dt);position=transfer?next:m4.constrain(position,next);
 if(doorTouch&&doorMotion?.canCommit(position)&&doors.near(position)===doorMotion.door)finishDoorUse(doorMotion.door);
 if(doorMotion?.done)doorMotion=undefined;
 if(guideIndex>=0){guideStall=moving<.002?guideStall+dt:0;if(guideStall>2.5){guideIndex=-1;toast('案内ルートが進めませんでした。');}}
 const oldFloor=currentFloor;currentFloor=floorAt(position.y,currentFloor);if(currentFloor!==oldFloor)toast(currentFloor===1?'2F 回廊 · 上階の表示を切り替えました。':currentFloor===0?'1F · 上階の表示を切り替えました。':`${floorLabel(currentFloor)} · 表示を切り替えました。`);if(currentFloor===1)visitedUpper=true;if(visitedUpper&&currentFloor===0)returned=true;
 // Face the direction of travel (first person: the view); in overhead the cursor turns the agent only while standing.
 if(doorMotion)targetHeading=doorMotion.heading;
 else if(m3.dragged&&!m3.action)targetHeading=Math.atan2(m3.dragged.pos.x-position.x,m3.dragged.pos.z-position.z);
 else if((viewMode==='first'||viewMode==='third'&&!!combat.hand)&&guideIndex<0)targetHeading=camYaw;
 else if(currentSpeed>.35)targetHeading=Math.atan2(velocity.x,velocity.z);
 else if(viewMode==='overhead'&&guideIndex<0&&performance.now()-lastPointer<=1600&&cursorPoint){const dx=cursorPoint.x-position.x,dz=cursorPoint.z-position.z;if(Math.hypot(dx,dz)>.35)targetHeading=Math.atan2(dx,dz);}
 const turn=angleDelta(heading,targetHeading),step=viewMode==='first'&&guideIndex<0?turn:Math.sign(turn)*Math.min(Math.abs(turn),Math.min(11*dt,Math.abs(turn)*(1-Math.exp(-(currentSpeed>.35?13:9)*dt))+.6*dt));heading=angleDelta(0,heading+step);
 // On a ladder, window or ledge the body faces where the traversal turns it, and keeps that heading when it ends.
 const traversalFrame=playerTraversalFrame();if(traversalFrame){heading=targetHeading=angleDelta(0,traversalFrame.heading);}
 turnRate=T.MathUtils.damp(turnRate,step/dt,12,dt);
 if(m4.stats.frisks&&currentFloor===1)enteredStaff=true;
 if(guideIndex<0)stepAi(dt);
}
function playerView():PlayerView{const traversal=m57.frame();return {hidden:!!m3.hiddenIn||m57.hidden,surrendering:!!m3.surrendering,x:position.x,y:position.y,z:position.z,floor:currentFloor,speed:currentSpeed,running:currentSpeed>2.6,crouched:crouched||!!traversal?.duct,tampering:tampering||m53.tampering||m57.tampering,disguise:m4.disguise,outfitOwner:m4.outfitOwner,carrySight:training?undefined:carriedPoints(position,traversal?.heading??heading,crouched,m4.disguise,combat,detection,true,traversal?.weight===1?traversal.hand?.(-1):undefined),blending:!training&&(!!detection.blend||!combat.hand&&!m3.action&&!m3.dragged&&crowd.blends(position)),illegal:!training&&combat.illegalIn(m4.disguise),weaponDrawn:!training&&!!combat.hand,illegalVisibleCarry:!training&&(combat.shown(m4.disguise)||detection.illegalShown(m4.disguise)),suspiciousItem:!training&&detection.suspiciousHeld(m4.disguise)};}
const EVENT_TEXT:Partial<Record<AiEvent['type'],(n:string)=>string>>={curious:n=>`${n}が振り向いた。`,investigate:n=>`${n}が確かめに来る。`,alert:n=>`${n}に見つかった。逃げろ。`,search:n=>`${n}が見失った。捜索している。`,report:n=>`${n}が警備に知らせに行く。`,warn:n=>`${n}「ここは立入禁止だ。出ていけ」`,arrest:n=>`${n}が取り押さえに来る。逃げろ。`};
// Warned for acting oddly where the outfit is merely out of place (a guest in the parking lot), not for trespassing.
const WARN_ODD=(n:string)=>`${n}「おい、何をしている。ここから離れろ」`;
let lightsOut=false;
function setBlackout(dark:boolean){
 lightsOut=dark;
 deco.blackout?.(dark,{points:pointLights,emitters});
}
function syncBlackout(){
 const dark=!!m53.blackout;
 if(dark!==lightsOut)setBlackout(dark);
 applyDarkZones(director,crowd,m53.darkZones?.()??{});
}
function stepAi(dt:number){if(!training){clock.step(dt);m53.beforeAi();syncBlackout();schedule.sync(dt);schedule.step?.(dt);}const context=traceContext();trace.before(context);crowd.step(clock.elapsed,context.p);const aiStart=performance.now();const aiEvents=director.step(dt,context.p);frameAiMs+=performance.now()-aiStart;if(!training){devices.step(dt);chores.step(dt);bodyRecovery?.step(dt);lostProperty?.step(dt);for(const s of [...devices.notices,...chores.notices])toast(s);}
 // A coin someone walked over to is picked up (HITMAN WoA item research, row 134).
 coinPickups.step(dt,director.boxes);missionTime+=dt;if(!training){schedule.sync(0);if(lastAlert!==m3.hotel.level){lastAlert=m3.hotel.level;events.emit({type:'alert.level',time:clock.elapsed,value:lastAlert});}dialogue.step(dt,position,m3.hotel.level);m53.afterAi(context.p);syncBlackout();for(const notice of m53.notices)toast(notice);}const hot=director.hottest();if(hot)peakSuspicion=Math.max(peakSuspicion,hot.suspicion);
 for(const e of aiEvents){traceAi(e,context.p);if(e.type==='caught'){flow.fail('caught',clock.elapsed);endMission();return;}const text=e.type==='warn'&&e.npc.cause!=='trespass'?WARN_ODD:EVENT_TEXT[e.type];if(text)toast(text(e.npc.label));}
 if(training)return;stepCombat(dt);stepDetection(dt);if(trace.recording){trace.after(traceContext());trace.schedule(clock.elapsed,schedule.states);}if(combat.dead){if(flow.fail('killed',clock.elapsed))endMission();return;}
 // The target got away (the club's config.vip.escape).
 if(m53.escaped&&flow.fail('target_escaped',clock.elapsed)){endMission();return;}
 if(flow.update(clock.elapsed))toast(def.text.targetDown);
 const exit=flow.phase==='escape'?atExit():undefined;if(exit&&flow.exit(exit.id,clock.elapsed))endMission();}
function traceContext(){
 const actions:string[]=[];
 if(trace.recording){
  if(m3.action)actions.push(m3.action.kind);
  if(m3.dragged)actions.push('carry');
  if(m4.action)actions.push(m4.action.kind);
  if(m57.locked)actions.push('ladder');
  if(m53.locked||detection.action)actions.push('tamper');
 }
 return {p:playerView(),time:clock.elapsed,held:detection.held,hand:combat.hand,actions};
}
function bindTrace(){
 director.doors=doors;
 m53.consumeHeld=id=>{if(detection.held!==id)return false;detection.releaseHeld();return true;};
 m53.setDeviceFault=(id,broken)=>devices.setBroken(id,broken);
 m53.isDeviceBroken=id=>devices.isBroken(id);
 director.soundClear=(at,listener)=>doors.soundClear(at,listener);
 director.incidents.onEvent=event=>trace.incident(clock.elapsed,event);
 const record=(n:Director['npcs'][number],reaction:string,reason:string,sense:'sight'|'sound',at:Position)=>
  trace.reaction(clock.elapsed,n.id,n.role,reaction,reason,sense,Math.hypot(n.pos.x-at.x,n.pos.z-at.z),at,n.visibility);
 combat.onReaction=record;
 // A shot near the target may start the VIP lockdown (the script's alarm).
 combat.onGunshot=(at,kind)=>{crowd.gunshot(at,clock.elapsed,kind);m53.alarm?.(at,'gunshot',kind);};
 clubWeapons=new ClubWeapons(combat,m4,combatData.weaponRecoveryScanSeconds);
 bodyRecovery=storage.body&&new BodyRecovery(director,m3,storage.body);
 lostProperty=storage.item&&new LostProperty(director,detection,combat,clubWeapons,itemTable,storage.item);
 detection.canPickUp=clubWeapons.reach;
 clubWeapons.onReaction=(n,drop,action,p)=>{
  const at=p??drop.pos;
  trace.reaction(clock.elapsed,n.id,n.role,action,p?'weapon_pickup':'unattended_weapon','sight',Math.hypot(n.pos.x-at.x,n.pos.z-at.z),at);
 };
 for(const n of director.npcs)n.crowdOcclusion=crowd.occludes;
 // A noise turns the heads of the people who hear and see it (the crowd data's glance).
 director.onNoise=at=>crowd.glance(at,clock.elapsed);
 // The script's conditions choose what people say; its shows turn the crowd's heads.
 dialogue.test=c=>m53.test?.(c)??true;
 m53.onCrowd=(look,seconds,radius)=>crowd.glance(look,clock.elapsed,radius,seconds);
 trace.crowdSight=p=>crowd.sight(p);
 crowd.witnessed=id=>events.emit({type:'player.spotted',time:clock.elapsed,id:'crowd:'+id,reason:'crowd_kill'});
 crowd.reaction=(id,reaction,reason,sense,distance,at)=>{
  trace.reaction(clock.elapsed,id,director.npcs.find(n=>n.id===id)?.role??'crowd',reaction,reason,sense,distance,at);
  if(reaction==='scream'){toast('群衆が悲鳴を上げた。');playCrowdScream();}
 };
 m3.onReaction=(n,reaction,reason,at)=>record(n,reaction,reason,'sight',at);
}
function playCrowdScream(){
 const audio=crowdAudio;
 if(!audio||audio.state!=='running'||audio.currentTime-lastScream<.8)return;
 const t=audio.currentTime;lastScream=t;
 const voice=audio.createOscillator(),volume=audio.createGain();
 voice.type='triangle';voice.frequency.setValueAtTime(440,t);
 voice.frequency.exponentialRampToValueAtTime(690,t+.085);
 voice.frequency.exponentialRampToValueAtTime(320,t+.39);
 volume.gain.setValueAtTime(.001,t);volume.gain.exponentialRampToValueAtTime(.055,t+.06);
 volume.gain.exponentialRampToValueAtTime(.001,t+.4);
 voice.connect(volume).connect(audio.destination);voice.start(t);voice.stop(t+.41);
}
function traceAi(e:AiEvent,p:PlayerView){
 if(!trace.recording||(!e.pursuitReason&&!['curious','investigate','warn','arrest','alert','report','verify','compromised'].includes(e.type)))return;
 const n=e.npc;
 const reason=e.pursuitReason||e.stimuli?.join('+')||'accumulated_suspicion';
 trace.reaction(clock.elapsed,n.id,n.role,e.type,reason,!e.pursuitReason&&n.visibility>0?'sight':'none',n.distance,p,n.visibility);
}
function atExit(){const closed=combat.closedExits(),inventory=m4.inventory();return (rawMap.exits??[]).find(e=>!closed.includes(e.id)&&(!e.key||inventory.includes(e.key))&&e.floor===currentFloor&&Math.hypot(position.x-e.x,position.z-e.z)<e.radius);}
// Shots land where the crosshair (first/third person) or the cursor (overhead) is: the first person or solid on that view ray.
function aimHit(){if(viewMode==='overhead'&&cursorPoint){const r=aimRay.ray;return combat.sightHit(r.origin,r.direction);}
 if(viewMode==='overhead'){const q={x:position.x+Math.sin(heading),y:0,z:position.z+Math.cos(heading)};return combat.sightHit({x:position.x,y:position.y+1.3,z:position.z},{x:q.x-position.x,y:0,z:q.z-position.z});}
 return combat.sightHit(camera.position,camera.getWorldDirection(new T.Vector3()));}
function aimPoint():Position{return aimHit().point;}
function stepDetection(dt:number){const here=zoneAt(mission.zones,position.x,position.z,currentFloor),before=detection.recorded,was=detection.action;
 detection.step(dt,playerView(),{illegal:combat.illegalIn(m4.disguise)||!!m3.action||m53.tampering||m57.tampering,carrying:!!m3.dragged,trespass:!!here&&permission(rules,m4.disguise,here)==='deny'},clock.elapsed,moving>1e-3,keys.has('KeyE')||padUse);
 if(!before&&detection.recorded)toast(`監視カメラに映った（${detection.recordReason}）。警備室の録画機で消せる。`);if(before&&!detection.recorded)toast(was?.kind==='break'?'録画機を壊した。音で人が来る。':'記録を消した。');
 if(detection.blend)targetHeading=detection.blend.heading;}
function stepCombat(dt:number){const g=combat.held,auto=!!g&&weaponDefs[g.id].rate>=6;
 if(g&&(firePressed||auto&&(fireHeld||padFire))&&!m3.locked&&!m4.locked&&!m53.locked){if(g.mag<=0){if(firePressed&&!combat.reload())toast('弾がない。');else if(firePressed)combatView.play('reload',performance.now(),g.id);}else{const r=combat.fire(playerView(),aimPoint(),clock.elapsed);if(r.fired){combatView.play('fire',performance.now(),g.id);const tr=combat.tracers.at(-1);const cam=tr&&detection.shotAt(tr.from,tr.to,clock.elapsed);if(cam)toast(`${cam.label}のカメラを壊した。警備が調べに来る。`);if(r.killed){crowd.violence(playerView(),clock.elapsed,'kill');trace.instant(clock.elapsed,playerView(),'kill',r.hit!.id);toast(`${r.hit!.label}を倒した${r.head?'（頭部）':''}。`);}}}}
 firePressed=false;if(!g)fireHeld=false;const before=m3.hotel.level;combat.step(dt,playerView(),clock.elapsed);clubWeapons.step(clock.elapsed);
 if(before<3&&m3.hotel.level>=3)toast('警戒度3。近くの警備が現場を捜索します。');
 if(!!combat.fight!==wasFighting){wasFighting=!!combat.fight;toast(wasFighting?'撃ち合いになった。視界を切って逃げろ。':'見失わせた。見られずに着替えれば潜入に戻れる。');}
 for(let i=npcViews.length;i<director.npcs.length;i++){const n=director.npcs[i],model=n.reinforcement?combatRules.reinforcements.model??'guard':n.role==='guard'?'guard':crowd.standIns?.models.get(n.id)??'guest_suit',v=new NpcView(npcTemplates.get(model)??playerScene!,n,scene,!!storage.body);v.model=model;v.onPosed=view=>combatView.npc(view,clock.elapsed);primeNpc(v);npcViews.push(v);}}
function endMission(){const o=flow.outcome;if(!o)return;missionOver=o.success?'win':'caught';keys.clear();actionPresses.clear();unlockPointer();
 const r=computeResult(scoringData,ledger.counts,clock.elapsed,o.success);lastResult=r;const t=Math.round(r.seconds),clock2=`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`,exit=o.exit?map.exits.find(e=>e.id===o.exit):undefined;
 $('#result-eyebrow').textContent=o.success?'MISSION COMPLETE':'MISSION FAILED';
 $('#result-title').textContent=o.success?(r.ghost?'ゴースト。誰にも気づかれなかった。':r.rank==='A'?'静かに終わらせた。':r.rank==='B'?'痕跡は残った。':'騒ぎの中を抜けた。'):FAIL_TEXT[o.reason!].title;
 $('#result-rank').textContent=r.rank;$('#result-rank').dataset.rank=r.rank;
 $('#result-text').textContent=o.success?`${exit?`${exit.id} ${exit.label}`:'出口'}から脱出した。ミッション時間 ${clock2}。${r.ghost?'ゴーストの条件をすべて満たした。':`ゴースト不成立：${r.ghostBrokenBy.map(k=>r.lines.find(l=>l.key===k)?.label??k).join('、')}。`}`:`${venueText(FAIL_TEXT[o.reason!].text,def.text.venue)}（${clock2}）`;
 const row=(label:string,count:string,points:number|string,cls='')=>`<tr class="${cls}"><th>${label}</th><td>${count}</td><td>${typeof points==='number'?(points>0&&cls!=='total'?'+':'')+points.toLocaleString():points}</td></tr>`;
 $('#result-lines').innerHTML=row('基本点','',scoringData.base,'base')+r.lines.filter(l=>l.count).map(l=>row(l.label,l.key==='loud_shot_once'?'あり':`${l.count}`,l.points)).join('')+(o.success?row(`時間ボーナス（${Math.round(scoringData.timeBonus.under/60)}分未満）`,'',r.timeBonus?r.timeBonus:'—'):'')+row('合計','',o.success?r.total:'—','total');
 $('#result-stats').innerHTML=[['ターゲット',missionData.targets.map(id=>{const n=director.npcs.find(n=>n.id===id)!;return `${n.label}：${n.life!=='dead'?'生存':n.deathKind==='accident'?'事故死':'排除'}`;}).join(' / ')],['チャンス',m53.chanceSnapshot().filter(c=>c.status!=='undiscovered').map(c=>`${c.title} ${c.status==='complete'?'達成':c.status==='lost'?'消滅':c.stage+'/3'}`).join(' / ')||'発見なし'],['監視カメラ',detection.recorded?`記録が残った（${detection.recordReason}）`:detection.destroyed.size?`記録なし · 壊したカメラ${detection.destroyed.size}台`:'記録なし'],['撃ち合い',combat.fights.length?`${combat.fights.length}回 · 被弾${combat.fights.reduce((s,f)=>s+f.hits,0)}発 · 潜入に戻れた ${combat.fights.filter(f=>f.returned).length}回`:'なし'],['持ち込み',[...loadout.tools.map(id=>missionData.tools.find(x=>x.id===id)?.label??id),...(loadout.pistol?[weaponDefs[loadout.pistol].label+(loadout.pickup===IN_CASE?'（ケースの中）':'')]:[]),...(loadout.case?[cases.find(c=>c.id===loadout.case)?.label??loadout.case]:[])].join('、')||'なし']].map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('');
 $('#result-modal').classList.add('open');$('#retry').focus();}
// The briefing: targets, loadout and start point. Starting from it always begins a fresh mission with that loadout.
function openPrep(){clearCoinProps();prepOpen=true;keys.clear();actionPresses.clear();unlockPointer();paused=false;$('#pause-modal').classList.remove('open');$('#result-modal').classList.remove('open');
 $('#prep-title').textContent=`作戦「${missionData.title}」`;
 $('#prep-targets').innerHTML=missionData.briefing.map(b=>{const on=missionData.targets.includes(b.id);return `<article class="${on?'on':'off'}"><b>${b.label}</b><span>${on?'今回のターゲット':'この版では対象外'}</span><p>${b.text}</p></article>`;}).join('');
 const choice=(name:string,items:{id:string;label:string;note?:string;open?:boolean}[],checked:(id:string)=>boolean,type:'checkbox'|'radio')=>items.map(i=>`<label class="${i.open===false?'locked':''}"><input type="${type}" name="${name}" value="${i.id}" ${checked(i.id)?'checked':''} ${i.open===false?'disabled':''}><span>${i.label}</span>${i.note?`<small>${i.note}</small>`:''}</label>`).join('');
 $('#prep-tools').innerHTML=missionData.fixedTools.map(i=>`<label class="fixed"><input type="checkbox" checked disabled><span>${i.label}</span><small>${i.note}</small></label>`).join('')+choice('tool',missionData.tools,id=>loadout.tools.includes(id),'checkbox')+`<small class="slots">道具の枠 ${missionData.toolSlots}</small>`;
 $('#prep-pistol').innerHTML=choice('pistol',missionData.pistols,id=>loadout.pistol===id,'radio');
 $('#prep-pickup').innerHTML=choice('pickup',[{id:'',label:'身につけて持ち込む',note:'入口の検査で止められる'},...pickups],id=>loadout.pickup===id,'radio');$('#prep-pickup').previousElementSibling!.toggleAttribute('hidden',!pickups.length);$('#prep-pickup').toggleAttribute('hidden',!pickups.length);
 // HD11: the gun may wait in the case (only with a case chosen); the case radio clears it when set to none.
 if(cases.length)$('#prep-pickup').insertAdjacentHTML('beforeend',choice('pickup',[{id:IN_CASE,label:'ケースの中に入れる',note:'ケースを選んだ時だけ。見えないが、入口の検査では見つかる'}],id=>loadout.pickup===id,'radio'));
 $('#prep-case').innerHTML=choice('case',[{id:'',label:'持たない'},...cases],id=>loadout.case===id,'radio');$('#prep-case').previousElementSibling!.toggleAttribute('hidden',!cases.length);$('#prep-case').toggleAttribute('hidden',!cases.length);
 const syncCase=()=>{const none=!document.querySelector<HTMLInputElement>('#prep-case input:checked')?.value,inCase=document.querySelector<HTMLInputElement>(`#prep-pickup input[value="${IN_CASE}"]`);if(inCase){inCase.disabled=none;inCase.closest('label')!.classList.toggle('locked',none);if(none&&inCase.checked)document.querySelector<HTMLInputElement>('#prep-pickup input[value=""]')!.checked=true;}};
 document.querySelectorAll<HTMLInputElement>('#prep-case input').forEach(i=>i.onchange=syncCase);syncCase();
 $('#prep-starts').innerHTML=choice('start',missionData.starts,id=>loadout.start===id,'radio');
 $('#prep-agent').textContent=`エージェント：${agentLook.codename}`;
 $('#prep-modal').classList.add('open');$('#prep-go').focus();}
function startFromPrep(){
 if(crowd.people.length&&typeof AudioContext!=='undefined'){crowdAudio??=new AudioContext();void crowdAudio.resume().catch(()=>{});}const picked=(name:string)=>[...document.querySelectorAll<HTMLInputElement>(`#prep-modal input[name="${name}"]:checked`)].map(i=>i.value);
 loadout=cleanLoadout({tools:picked('tool'),pistol:picked('pistol')[0]??'',start:picked('start')[0]??firstStart,pickup:picked('pickup')[0]??'',case:picked('case')[0]??''},loadoutMission);
 prepOpen=false;$('#prep-modal').classList.remove('open');reset();toast(`${agentLook.codename}、${def.text.brief}`);focusGame();lockPointer();}
// The coin flies along the view (overhead: toward the cursor) and lands where the throw first meets a wall or the edge of the floor.
function throwCoin(){if(m3.locked||m3.dragged){toast('運搬・アクション中は投げられません。');return;}if(coins<=0){toast('コインはもうない。');return;}const land=throwLanding();
 coins--;const mesh=coinMesh();scene.add(mesh);coinsInFlight.push({mesh,from:new T.Vector3(position.x,position.y+1.3,position.z),to:new T.Vector3(land.x,land.y+(waterAt(rawMap.water,land)?0:.01),land.z),t:0});}
// A locker hides the agent only where E means nothing else (an item, a blend spot, a chance, a disguise).
function canHide(){const p=playerView();return !training&&!detection.nearestItem(position)&&!detection.blendSpot(p)&&!m4.prompt(position)&&!m53.prompt(p)&&!m57.prompt(p)&&!combat.nearestDrop(position)&&!devices.near(position)&&!doors.near(position);}
function devicePose(n:Npc){
 const contact=devices.contact(n);
 if(!contact)return;
 const {device,seconds}=contact,obj=deviceViews.get(device.id)?.obj;
 return obj&&device.kind!=='breaker'?deviceControl(obj,device.kind,seconds,visualGround):undefined;
}
// Each device's model on its surface, and, while it plays, rings going out from its front.
const deviceViews=new Map<string,{obj:T.Object3D;ring:T.Mesh;stream?:T.Mesh;spill?:T.Mesh;lever?:T.Object3D}>();
function renderDevices(now:number){for(const d of devices.devices){let v=deviceViews.get(d.id);const y=plateY(map,d.floor)+d.y;
 if(d.kind==='breaker')continue;
 if(!v){const obj=itemModel(DEVICE_KINDS[d.kind].model);if(!obj)continue;obj.name='device-'+d.id;group(d.floor).add(obj);
  const ring=new T.Mesh(new T.RingGeometry(.3,.34,32),new T.MeshBasicMaterial({color:'#f2c14e',transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide}));ring.position.set(d.x+Math.sin(d.heading)*.12,y+.12,d.z+Math.cos(d.heading)*.12);ring.rotation.y=d.heading;group(d.floor).add(ring);v={obj,ring,lever:obj.getObjectByName('FAUCET_LEVER')};deviceViews.set(d.id,v);
  const outlet=obj.getObjectByName('WATER_OUTLET'),drain=obj.getObjectByName('DRAIN');
  if(outlet&&drain){
   const a=obj.worldToLocal(outlet.getWorldPosition(new T.Vector3())),b=obj.worldToLocal(drain.getWorldPosition(new T.Vector3()));
   const stream=new T.Mesh(new T.CylinderGeometry(.013,.02,a.distanceTo(b),7),new T.MeshStandardMaterial({color:'#87cee1',transparent:true,opacity:.75}));
   stream.position.copy(a).lerp(b,.5);stream.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),a.sub(b).normalize());obj.add(stream);v.stream=stream;
   const spill=new T.Mesh(new T.CylinderGeometry(.018,.028,.895,7),stream.material);
   spill.position.set(0,.4475,.30);obj.add(spill);v.spill=spill;
  }
 }
 // Where it is now (a vacuum cleaner is carried about).
 v.obj.position.set(d.x,y,d.z);v.obj.rotation.y=d.heading;v.ring.position.set(d.x+Math.sin(d.heading)*.12,y+.12,d.z+Math.cos(d.heading)*.12);v.ring.rotation.y=d.heading;
 const on=devices.on.has(d.id),k=now/700%1;v.ring.visible=on&&d.kind!=='sink';if(v.lever)v.lever.rotation.y=on?Math.PI/5:0;if(v.stream)v.stream.visible=on;if(v.spill)v.spill.visible=devices.overflowing.has(d.id);if(on){v.ring.scale.setScalar(1+k*1.6);(v.ring.material as T.MeshBasicMaterial).opacity=.8*(1-k);}}
 // Blood and water remain on the floor until they are cleaned.
 const live=new Set(chores.messes.map(m=>m.id));for(const [id,mesh] of messViews)if(!live.has(id)){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as T.Material).dispose();messViews.delete(id);}
 for(const m of chores.messes){let mesh=messViews.get(m.id);if(!mesh){mesh=new T.Mesh(new T.CircleGeometry(.5,20),new T.MeshBasicMaterial({color:m.kind==='water'?'#6ea9c0':'#5a0d0d',transparent:true,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.scale.set(1,m.kind==='water'?1.22:.75,1);mesh.position.set(m.pos.x,m.pos.y+.02,m.pos.z);mesh.renderOrder=1;mesh.name=m.kind+'-'+m.id;scene.add(mesh);messViews.set(m.id,mesh);}
  (mesh.material as T.MeshBasicMaterial).opacity=(m.kind==='water'?.62:.85)*(1-m.cleaned);}}
const messViews=new Map<number,T.Mesh>();
function stepAmbience(now:number,elapsed:number){
 const lamps=devices.devices.map(d=>{const v=deviceViews.get(d.id);if(v&&!lampTop.has(d.id))lampTop.set(d.id,new T.Box3().setFromObject(v.obj).max.y-(plateY(map,d.floor)+d.y)+.08);
  return {id:d.id,x:d.x,y:plateY(map,d.floor)+d.y+(lampTop.get(d.id)??1),z:d.z,on:devices.on.has(d.id),fault:devices.overflowing.has(d.id)};});
 if(lamps.length)ambience.setDevices(lamps);
 const actors=npcViews.map(v=>({x:v.group.position.x,y:v.npc.pos.y,z:v.group.position.z,visible:v.group.visible&&v.npc.bodyMode==='ground',lying:v.npc.life!=='active',heading:v.npc.heading}));
 actors.push({x:avatar.position.x,y:position.y,z:avatar.position.z,visible:avatar.visible&&!m3.hiddenIn,lying:false,heading});
 ambience.step(clock.elapsed,now,actors,lamps,npcViews.map(v=>({id:v.npc.id,face:v.face,state:v.npc.state,life:v.npc.life,suspicion:v.npc.suspicion,visible:v.group.visible&&!v.offscreen})),elapsed);}
// Where a throw along the view (overhead: toward the cursor) first meets a wall or the edge of the floor.
function throwLanding(){let yaw=viewMode==='overhead'?heading:camYaw;if(viewMode==='overhead'&&cursorPoint)yaw=Math.atan2(cursorPoint.x-position.x,cursorPoint.z-position.z);
 const max=viewMode==='overhead'&&cursorPoint?Math.min(rules.noise.throw,Math.hypot(cursorPoint.x-position.x,cursorPoint.z-position.z)):rules.noise.throw;
 const sea=waterThrow(rawMap.water,boxes,position,{x:position.x+Math.sin(yaw)*max,y:position.y,z:position.z+Math.cos(yaw)*max});if(sea)return sea;
 let land={x:position.x,y:position.y,z:position.z};
 for(let d=.3;d<=max;d+=.25){const q={x:position.x+Math.sin(yaw)*d,y:position.y,z:position.z+Math.cos(yaw)*d};const hs=nav.heights(q.x,q.z),y=hs.reduce((m,v)=>Math.abs(v-position.y)<Math.abs(m-position.y)?v:m,hs[0]);if(Math.abs(y-land.y)>.35||!nav.clear(land,{...q,y}))break;land={...q,y};}
 return land;}
// 2026-11-06 (ROADMAP S03 M11/M16): the thing in hand thrown with G. Aimed at someone within THROW_RANGE, a blunt thing
// knocks them out and a blade kills; otherwise it lands like a coin and is heard. It lies where it fell, to be picked up again.
const thrownInFlight:{obj:T.Object3D;from:T.Vector3;to:T.Vector3;t:number;land:()=>void}[]=[];
function throwHeld(){const item=detection.held,m=meleeOf(item);if(!m?.throwable||combat.hand)return false;if(m3.locked||m3.dragged){toast('運搬・アクション中は投げられません。');return true;}
 const h=aimHit(),n=h.npc&&h.npc.active&&!h.npc.busy&&Math.hypot(h.npc.pos.x-position.x,h.npc.pos.z-position.z)<=THROW_RANGE&&Math.abs(h.npc.pos.y-position.y)<1?h.npc:null;
 const at=n?{x:n.pos.x,y:n.pos.y,z:n.pos.z}:throwLanding();const {contents}=detection.releaseHeld();const obj=itemMesh(item);scene.add(obj);
 thrownInFlight.push({obj,from:new T.Vector3(position.x,position.y+1.4,position.z),to:new T.Vector3(at.x,at.y+(n?1.5:.05),at.z),t:0,land:()=>{
  if(waterAt(rawMap.water,at))return;
  if(n&&n.active){m3.thrownHit(n,playerView(),m.kind==='blunt'?'ko':'kill','thrown_'+item);toast(m.kind==='blunt'?`${m.label}が${n.label}に当たった。気絶した。`:`${m.label}が${n.label}に刺さった。`);for(const s of m3.notices)toast(s);}
  else{const near=director.noise({x:at.x,y:at.y,z:at.z},playerView());toast(near?`${m.label}の落ちる音。${near.label}が確かめに行く。`:`${m.label}が落ちた。`);}
  detection.place(item,n?{x:n.pos.x+.4,y:n.pos.y,z:n.pos.z}:at,contents);}});
 trace.instant(clock.elapsed,playerView(),'throw',item);return true;}
function landCoin(mesh:T.Mesh){const at=mesh.position;director.lastThrowSeen=false;const n=director.noise({x:at.x,y:at.y,z:at.z},playerView());coinPickups.watch(mesh,n);toast(n&&director.lastThrowSeen?`${n.label}に投げるところを見られた。`:n&&n.holdsPost&&!n.goal?`コインの音。${n.label}は持ち場から振り向いただけ。`:n?`コインの音。${n.label}が確かめに行く。`:'コインの音。誰にも聞こえなかった。');const ring=new T.Mesh(new T.RingGeometry(.2,.28,32),new T.MeshBasicMaterial({color:'#f2c14e',transparent:true,opacity:.9,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.set(at.x,at.y+.03,at.z);ring.userData.age=0;scene.add(ring);ripples.push(ring);}
// Initialize before LOD or a paused frame can skip the first pose. Simulation time is unchanged.
function primeNpc(v:NpcView){v.terrainFall=new TerrainFall();const time=v.npc.actionTime,off=v.offscreen,culled=v.culled;v.offscreen=false;v.culled=false;for(let i=0;i<8;i++)v.render(1/60,1,visualGround);v.npc.actionTime=time;v.offscreen=off;v.culled=culled;}
let renderPrev:{x:number;z:number}|null=null;
// Visual ground under a foot: the collider is a smooth ramp, but the feet should land on the drawn treads.
function visualGround(x:number,z:number,baseY:number){for(const st of map.stairs){if(!inside(st,x,z))continue;const k=Math.min(STAIR_STEPS-1,Math.floor(stairProgress(st,x,z)*STAIR_STEPS)),y=st.low+(k+1)*(st.high-st.low)/STAIR_STEPS;if(Math.abs(y-baseY)<1.2)return y;}
 // Called for every foot probe of 120 people, so no arrays: the nearest of the ground and the plates over this point.
 let best=0,gap=Math.abs(baseY);for(const f of map.floors){const d=Math.abs(f.y-baseY);if(d<gap&&f.areas.some(a=>x>=a.minX&&x<=a.maxX&&z>=a.minZ&&z<=a.maxZ)){best=f.y;gap=d;}}return best;}
function animateActor(dt:number){crouchBlend=T.MathUtils.damp(crouchBlend,crouched||m57.frame()?.duct?1:0,8,dt);if(!modelReady||dt<=0){if(lastPose)applyPose(lastPose);return;}
 const here={x:avatar.position.x,z:avatar.position.z};let distance=renderPrev?Math.hypot(here.x-renderPrev.x,here.z-renderPrev.z):0;if(distance>1)distance=0;renderPrev=here;
 gaitSpeed=T.MathUtils.damp(gaitSpeed,currentSpeed,10,dt);const baseY=avatar.position.y+.025,h=avatar.rotation.y,ground=(z:number)=>visualGround(here.x+Math.sin(h)*z,here.z+Math.cos(h)*z,baseY)-baseY;
 lastPose=locomotion.update(dt,{speed:(m57.frame()?.duct&&dt>0?distance/dt:gaitSpeed),crouch:m3.dragged?Math.max(.35,crouchBlend):crouchBlend,slope:T.MathUtils.clamp(slope,-.6,.6),turn:turnRate,distance,ground,actual:currentSpeed,reverse:!!m3.dragged});applyPose(lastPose);
 // A tool in hand: the right arm holds it while the legs keep walking (hold-pose.ts).
 if(!detection.blend&&detection.held&&!combat.hand)holdPose(lastPose,holdKind(detection.held));
 // A swing, a stab or a punch (melee.ts): the right arm only, the take-down itself is M3System's.
 {const st=m3.strike;if(st)strikePose(lastPose,st.kind,st.t);}
 // M06: hands up while (fake) surrendering.
 if(m3.surrendering)surrenderPose(lastPose,m3.elapsed-m3.surrendering.at);
 // Blending in: the job's gesture, blended in and out (gestures.ts GesturePlayer, as the staff doing it), then the hands.
 if(rig){playerGestures.pose(lastPose,detection.blend?.action,performance.now()/1000,dt);applyPose(lastPose);playerGestures.apply(rig,leanGroup);}
 
 if(rig&&playerScene&&!training)combatView.player(rig,leanGroup,playerScene,combat,performance.now(),crouchBlend,1-T.MathUtils.smoothstep(gaitSpeed,.15,.9));
 // Whole-body lean pivots at the feet: forward under acceleration, inward through turns.
 leanGroup.rotation.x=T.MathUtils.damp(leanGroup.rotation.x,T.MathUtils.clamp(forwardAccel*.018,-.1,.12),10,dt);leanGroup.rotation.z=T.MathUtils.damp(leanGroup.rotation.z,T.MathUtils.clamp(-turnRate*gaitSpeed*.022,-.16,.16),10,dt);}
const supports=new Map<string,ReturnType<typeof traversalSupport>>();
for(const link of map.traversals)if(link.kind!=='duct')supports.set(link.id,traversalSupport(link,rawMap.doors??[],map.floors));
function playerTraversalFrame(){
 const a=m57.action,support=a&&supports.get(a.link.id);
 return a&&support?sampleContactTraversal(a.link,a.reverse,m57.progress,support):m57.frame();
}
let renderedTraversal:ReturnType<typeof playerTraversalFrame>;
function poseTraversal(){
 renderedTraversal=playerTraversalFrame();
 if(renderedTraversal&&rig)applyTraversalPose(rig,avatar,leanGroup,renderedTraversal);
}

function renderDoors(dt:number){
 for(const v of doorViews){
  const d=v.state.def,target=v.state.closed?0:1;
  v.offset=T.MathUtils.damp(v.offset,target,12,dt);
  v.leaf.visible=v.offset<.995;
  if(d.w<d.d)v.leaf.position.z=d.z-d.d*v.offset;
  else v.leaf.position.x=d.x-d.w*v.offset;
 }
}
function fadeWalls(dt:number){const hit=new Set<T.Mesh>();if(viewMode!=='first'){const target=new T.Vector3(avatar.position.x,avatar.position.y+1.05,avatar.position.z);for(const dx of [-.22,0,.22]){const end=target.clone();end.x+=dx;const dir=end.sub(camera.position);fadeRay.set(camera.position,dir.clone().normalize());fadeRay.far=dir.length()-.15;for(const h of fadeRay.intersectObjects(occluders,false)){const m=h.object as T.Mesh;if(m.userData.fadeFloor<=currentFloor)hit.add(m);}}}
 faded=0;for(const m of occluders){const target=hit.has(m)?.16:1;m.material.opacity=T.MathUtils.damp(m.material.opacity,target,12,dt);m.material.depthWrite=m.material.opacity>.99;if(m.userData.fadeFloor<=currentFloor&&m.material.opacity<.8)faded++;}if(faded)sawFade=true;}
function drawMap(canvas:HTMLCanvasElement,floor:number){const c=canvas.getContext('2d')!,w=canvas.width,h=canvas.height,g=map.ground;c.clearRect(0,0,w,h);c.fillStyle='#0d1316';c.fillRect(0,0,w,h);
 // Whole hotel and grounds fitted to the canvas; one floor at a time (B1, 1F with outdoors, 2F, RF).
 const scale=Math.min((w-30)/(g.maxX-g.minX),(h-30)/(g.maxZ-g.minZ)),ox=w/2-(g.minX+g.maxX)/2*scale,oy=h/2-(g.minZ+g.maxZ)/2*scale;
 const fill=(r:{minX:number;maxX:number;minZ:number;maxZ:number},color:string)=>{c.fillStyle=color;c.fillRect(ox+r.minX*scale,oy+r.minZ*scale,(r.maxX-r.minX)*scale,(r.maxZ-r.minZ)*scale);};
 const ZONE_TINT:Record<string,string>={staff:'rgba(240,180,60,.26)',secure:'rgba(226,54,43,.26)',outer:'rgba(150,150,140,.22)'};
 if(floor===0){for(const s of map.sections)fill(s,s.outdoor?'#1f292c':'#29373c');for(const wt of map.water)fill(wt,'#173c44');if(pool)fill(pool,'#2b6d68');}else for(const f of map.floors.filter(f=>f.floor===floor))for(const a of f.areas)fill(a,'#2c373b');
 for(const r of map.rooms.filter(r=>r.floor===floor&&r.indoor))fill(r,'#33434a');for(const z of map.zones.filter(z=>z.floor===floor&&ZONE_TINT[z.type]))fill(z,ZONE_TINT[z.type]);
 for(const st of map.stairs.filter(st=>(st.floor??0)===floor||st.low<0&&floor===0||plateY(map,floor)===st.high)){c.strokeStyle='#8a9a95';c.setLineDash([3,3]);c.strokeRect(ox+st.minX*scale,oy+st.minZ*scale,(st.maxX-st.minX)*scale,(st.maxZ-st.minZ)*scale);c.setLineDash([]);}
 for(const b of map.walls.filter(b=>(b.floor??0)===floor)){const r=bounds(b);fill({minX:r.minX-.04,maxX:r.maxX+.04,minZ:r.minZ-.04,maxZ:r.maxZ+.04},b.id.includes('rail')?'#718b7c':'#d9d4c7');}
 for(const b of map.blockers.filter(b=>(b.floor??0)===floor&&!seeThrough(b.id)))fill(bounds(b),'#59655f');
 for(const k of map.checkpoints.filter(()=>floor===0)){c.fillStyle='#e2362b';c.fillRect(ox+k.x*scale-5,oy+k.z*scale-5,10,10);}
 for(const cm of map.cameras.filter(cm=>cm.floor===floor)){c.fillStyle='#5b8fd6';c.fillRect(ox+cm.x*scale-3,oy+cm.z*scale-3,6,6);}
 for(const e of map.exits.filter(e=>e.floor===floor)){c.beginPath();c.arc(ox+e.x*scale,oy+e.z*scale,8,0,Math.PI*2);c.strokeStyle=combat.closedExits().includes(e.id)?'#e2362b':flow.phase==='escape'?'#5fc7b0':'#8a9a95';c.lineWidth=3;c.stroke();c.fillStyle='#d9d4c7';c.font='13px system-ui';c.fillText(e.id,ox+e.x*scale+10,oy+e.z*scale+4);}
 for(const n of director.npcs){if(!n.active)continue;if(floorOf(n.pos.y)!==floor)continue;const x=ox+n.pos.x*scale,y=oy+n.pos.z*scale,color=STATE_COLOR[n.state];
  if(n.guard){const a=Math.atan2(Math.cos(n.heading),Math.sin(n.heading)),half=rules.vision.guard.half*Math.PI/180;c.beginPath();c.moveTo(x,y);c.arc(x,y,4.2*scale,a-half,a+half);c.closePath();c.fillStyle=n.state==='patrol'?'#efeadf30':color+'66';c.fill();}
  c.beginPath();c.arc(x,y,n.guard?5:3.2,0,Math.PI*2);c.fillStyle=n.guard?(n.state==='patrol'?'#33508f':color):'#c9c4b8';c.fill();c.strokeStyle='#0b0f12';c.lineWidth=1.2;c.stroke();}
 if(floor===currentFloor){c.save();c.translate(ox+position.x*scale,oy+position.z*scale);c.rotate(Math.PI-heading);c.beginPath();c.moveTo(0,-9);c.lineTo(6,6);c.lineTo(0,3);c.lineTo(-6,6);c.closePath();c.fillStyle='#f3efe6';c.fill();c.strokeStyle='#0b0f12';c.lineWidth=1.5;c.stroke();c.restore();}c.fillStyle='#8a9a95';c.font=`${Math.max(9,w/65)}px system-ui`;c.fillText('N ↑',w-38,18);if(w>500){c.font='12px system-ui';c.textAlign='center';for(const l of [...map.rooms.filter(r=>r.floor===floor).map(r=>({text:r.label,x:(r.minX+r.maxX)/2,z:(r.minZ+r.maxZ)/2})),...map.sections.filter(sc=>floor===0&&sc.outdoor).map(sc=>({text:sc.label,x:(sc.minX+sc.maxX)/2,z:(sc.minZ+sc.maxZ)/2}))]){c.fillStyle='#a9b8b2';c.fillText(l.text,ox+l.x*scale,oy+l.z*scale);}c.textAlign='left';}}
function updateUi(now:number){if(now-lastUi<100)return;lastUi=now;updateScheduleUi();if(mapOpen){drawMap($<HTMLCanvasElement>('#big-map'),mapFloor);document.querySelectorAll<HTMLButtonElement>('[data-map-floor]').forEach(b=>b.classList.toggle('active',Number(b.dataset.mapFloor)===mapFloor));}
 $('#guide').textContent=guideIndex>=0?'案内を中断':'M1 案内ルートを歩く';if(!$('#debug').hasAttribute('open'))return;
 const poseBox=new T.Box3().setFromObject(avatar,true);$('#metrics').textContent=JSON.stringify({poseBounds:{minY:+poseBox.min.y.toFixed(4),maxY:+poseBox.max.y.toFixed(4),height:+(poseBox.max.y-poseBox.min.y).toFixed(4)},position:{x:+position.x.toFixed(2),y:+position.y.toFixed(2),z:+position.z.toFixed(2)},floor:currentFloor+1,mode:crouched?'crouch':currentSpeed>2.6?'run':'walk',speed:+currentSpeed.toFixed(2),heading:+(heading*180/Math.PI).toFixed(1),wallFadeCount:faded,upperVisible:floorGroups.get(1)!.visible,zoom:zoom+1,camera:viewMode==='overhead'?{mode:viewMode,azimuth:45,elevation:50,fov:camera.fov}:{mode:viewMode,yaw:+(camYaw*180/Math.PI).toFixed(1),pitch:+(camPitch*180/Math.PI).toFixed(1),fov:camera.fov,boom:+camReach.toFixed(2),pointerLocked},character:agentLook.character,m4:{disguise:m4.disguise,wire:m4.hasWire,action:m4.action?.kind,progress:m4.progress,stats:m4.stats,passes:[...m4.passes.keys()],compromised:[...director.compromised]},lod:Object.fromEntries((['near','mid','far'] as const).map(t=>[t,director.npcs.filter(n=>n.active&&n.tier===t).length])),sectionsDrawn:sections.filter(s=>s.seen).map(s=>s.id),motion:m3View.metrics,m3:{training,action:m3.action?.kind??null,progress:+m3.progress.toFixed(2),dragged:m3.dragged?.id??null,hotel:m3.hotel.level,stats:m3.stats,bodies:director.npcs.filter(n=>n.life!=='active').map(n=>({id:n.id,life:n.life,mode:n.bodyMode,pos:n.pos})),slots:Object.fromEntries(m3.slots)},npcs:director.npcs.map(n=>`${n.id}:${n.state}:${Math.round(n.suspicion)}`),mission:{panel:+panelProgress.toFixed(2),over:missionOver,alerts:director.alerts,coins},model:modelReady?'GLB / procedural gait':modelError||'loading',gait:lastPose?{phase:+lastPose.phase.toFixed(3),amount:+lastPose.gait.toFixed(2),hip:+lastPose.hip.toFixed(3)}:null,fps:Math.round(1000/frameMs),jsFrameMs:+frameCost.toFixed(2),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,webglError:renderer.getContext().getError()},null,2);
}
function clearCoinProps(){coinPickups.clear();for(const c of thrownInFlight)c.obj.removeFromParent();thrownInFlight.length=0;for(const mesh of [...coinsInFlight.map(c=>c.mesh),...landedCoins,...ripples]){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as T.Material).dispose();}coinsInFlight.length=0;landedCoins.length=0;ripples.length=0;}
// Thrown things fly in simulation time (fixedUpdate), so a hit does not wait for a drawn frame.
function stepThrown(dt:number){for(let i=thrownInFlight.length-1;i>=0;i--){const c=thrownInFlight[i];c.t=Math.min(1,c.t+dt/.35);c.obj.position.lerpVectors(c.from,c.to,c.t);c.obj.position.y+=Math.sin(Math.PI*c.t)*.35;c.obj.rotation.x+=dt*14;if(c.t>=1){c.obj.removeFromParent();thrownInFlight.splice(i,1);c.land();}}}
function animateProps(dt:number){for(let i=coinsInFlight.length-1;i>=0;i--){const c=coinsInFlight[i];c.t=Math.min(1,c.t+dt/.55);c.mesh.position.lerpVectors(c.from,c.to,c.t);c.mesh.position.y+=Math.sin(Math.PI*c.t)*1.1;c.mesh.rotation.x+=dt*18;if(c.t>=1){c.mesh.position.copy(c.to);c.mesh.rotation.set(0,0,0);coinsInFlight.splice(i,1);if(waterAt(rawMap.water,c.to))c.mesh.removeFromParent();else{landedCoins.push(c.mesh);landCoin(c.mesh);}}}
 for(let i=ripples.length-1;i>=0;i--){const r=ripples[i];r.userData.age+=dt;const a=r.userData.age/1.4;r.scale.setScalar(1+a*14);(r.material as T.MeshBasicMaterial).opacity=.9*(1-a);if(a>=1){scene.remove(r);ripples.splice(i,1);}}
 const escaping=flow.phase==='escape',closed=escaping?combat.closedExits():[];
 exitRings.forEach((r,i)=>{r.visible=escaping&&!closed.includes(map.exits[i].id);if(r.visible)r.material.opacity=.55+.25*Math.sin(performance.now()/260);});}
// Over-head meters: a ring that fills with suspicion and a ? or ! for the state; off screen they cling to the edge and point the way.
const markPos=new T.Vector3();
const ZONE_LABEL={public:'公共',staff:'スタッフ',secure:'厳重',outer:'外周'} as const,HINTS:[string,string][]=[['WASD','移動'],['Shift','走る'],['C','しゃがむ'],['F / X','気絶 / 排除'],['E','運ぶ・隠す'],['T','着替え'],['B','検査'],['H','道具を置く'],['G','コイン'],['V','視点'],['Z','ズーム'],['Q','銃を出す・長押しで捨てる'],['クリック','撃つ'],['R','弾込め'],['R長押し','やり直し'],['U','手の物を置く']];
// Everything the canvas HUD shows, gathered once per frame.
function drawHud(now:number){const w=innerWidth,h=innerHeight,s=hudState,t=now/1000;
 const zone=map.zones.find(z=>z.floor===currentFloor&&position.x>=z.minX&&position.x<=z.maxX&&position.z>=z.minZ&&position.z<=z.maxZ),here=zoneAt(mission.zones,position.x,position.z,currentFloor),perm=permission(rules,m4.disguise,here) as Perm;
 $('#m4-status').textContent=`M4 · ${m4.label} · ワイヤー${m4.hasWire?'所持':'なし'}${m4.compromised?' · バレた服（着替えて見られずに30m離れると解除）':''}${director.npcs.some(n=>n.active&&n.knowsFace(m4.disguise,m4.outfitOwner))?' · 白い印はこの服の顔を知っている人':''}`;s.time=t;s.codename=agentLook.codename;s.floor=floorLabel(currentFloor);s.zone=map.stairs.some(st=>inside(st,position.x,position.z)&&position.y>st.low+.08&&position.y<st.high-.08)?'階段':zone?.label||map.sections.find(sc=>inside(sc,position.x,position.z))?.label||'屋外';$('#m3-status').textContent=`M3 · 私邸の警戒度 ${m3.hotel.level}/3${m3.dragged?' · 運搬中':''}`;s.perm=perm;s.disguise=m4.compromised?`${m4.label} ✕バレた`:m4.label;
 // Staff outfits are let into some staff rooms only (the rooms' own lists), so the chip says so instead of 'not allowed'.
 s.perms=(['public','staff','secure','outer'] as const).map(k=>{const isHere=(here?.type??'public')===k,base=rules.disguises[m4.disguise][k] as Perm,some=base!=='allow'&&mission.zones.some(z=>z.type===k&&z.allowedDisguises?.includes(m4.disguise));
  return some?(isHere?{label:ZONE_LABEL[k],perm,here:true}:{label:ZONE_LABEL[k]+'一部',perm:'allow' as Perm,here:false}):{label:ZONE_LABEL[k],perm:base,here:isHere};});
 const hot=director.hottest(),watchers=director.npcs.filter(n=>n.suspicion>1).length;s.suspicion=hot?.suspicion??0;s.suspicionColor=hot?STATE_COLOR[hot.state]:'#f3efe6';s.who=s.suspicion>.5&&hot?`${hot.label}${watchers>1?` ほか${watchers-1}名`:''}`:'誰にも注目されていない';s.alerts=director.alerts;s.coins=coins;
 const states=new Set(director.npcs.filter(n=>n.active).map(n=>n.state));s.alarm={text:states.has('alert')?'警戒 — 追跡されている':states.has('search')?'捜索中 — 視界の外へ':states.has('investigate')||states.has('report')?'確認に来ている':'',level:states.has('alert')?2:1};
 const done={changes:m4.stats.changes>0,frisks:m4.stats.frisks>0,upstairs:enteredStaff,downed:m3.stats.knockouts+m3.stats.kills>0,hidden:m3.stats.hidden>0};
 s.objectives=training?((m4Training?def.training?.m4:def.training?.m3)?.objectives??[]).map(o=>({text:o.text,state:done[o.done]?'done' as const:'todo' as const})):[...missionData.targets.map(id=>{const n=director.npcs.find(n=>n.id===id)!;return {text:`${n.label}を排除する`,state:n.life==='dead'?'done' as const:'todo' as const};}),{text:exitWords+'から脱出する',state:missionOver==='win'?'done':'todo'},{text:'ゴースト（見つからない・死体を見つけられない・ターゲット以外を倒さない）',state:ledger.ghost(scoringData)?(missionOver==='win'?'done':'todo'):'failed',bonus:true}];
 s.hint=guideIndex>=0?(exitList[0]?.label??'')+'の案内':flow.phase==='escape'?exitWords+'へ。走ると目立つ。':(training?(m4Training?def.training?.m4:def.training?.m3)?.hint??'':def.text.hint??'');
 s.mode=`${crouched?'しゃがみ':currentSpeed>2.6?'走行':'歩行'} · ${VIEW_LABEL[viewMode]}`;s.hints=HINTS;s.reticle=viewMode!=='overhead'&&!missionOver;
 const age=(now-toastAt)/1000;s.toast=age<3.4&&toastText?{text:toastText,age}:null;
 const m3Prompt=m3.prompt(position),drop=!training&&!m3Prompt?combat.nearestDrop(position):undefined,detPrompt=training||m3Prompt||drop?null:detectionPrompt();s.prompt=(m3.dragged&&m3Prompt?{text:m3Prompt,progress:m3.progress}:null)??m4.prompt(position)??(m3View.transferKind==='pickup'?{text:'身体をつかんで持ち上げる…',progress:m3View.transferProgress}:m3Prompt?{text:m3Prompt,progress:m3.progress}:drop?{text:`E 拾う：${weaponDefs[drop.gun.id].label}（${drop.gun.mag}発）`,progress:0}:detPrompt);
 s.radar={x:avatar.position.x,z:avatar.position.z,heading,yaw:viewMode==='overhead'?-Math.PI*.75:camYaw,floor:currentFloor,npcs:director.npcs.filter(n=>n.active&&floorOf(n.pos.y)===currentFloor).map(n=>({x:n.pos.x,z:n.pos.z,heading:n.heading,guard:n.guard,color:STATE_COLOR[n.state],active:n.state!=='patrol'})),
  targets:flow.phase==='escape'?map.exits.filter(e=>e.floor===currentFloor).map(e=>({x:e.x,z:e.z,kind:'exit' as const})):[]};
 const marks:HudMark[]=[];if(!missionOver)for(const v of npcViews){const n=v.npc;if(!n.active)continue;if(!(n.knowsFace(m4.disguise,m4.outfitOwner)||n.suspicion>1||!['patrol','distracted'].includes(n.state)))continue;
  markPos.set(v.group.position.x,v.group.position.y+2.15,v.group.position.z).project(camera);let x=markPos.x,y=markPos.y;const behind=markPos.z>1;if(behind){x=-x;y=-y;}
  const edge=behind||Math.abs(x)>.9||Math.abs(y)>.84;if(edge){const k=1/Math.max(Math.abs(x)/.9,Math.abs(y)/.84,1e-6);x*=k;y*=k;}
  marks.push({x:(x*.5+.5)*w,y:(-y*.5+.5)*h,edge,angle:Math.atan2(-y,x),pct:n.suspicion,glyph:n.state==='alert'||n.state==='report'?'!':n.state==='search'?'…':n.state==='patrol'?'':'?',color:STATE_COLOR[n.state]??'#f3efe6',hot:n.state==='alert',face:n.knowsFace(m4.disguise,m4.outfitOwner)&&!director.compromised.has(m4.disguise)?n.face:undefined});}
 s.marks=marks;s.labels=[];for(const l of navLabels){if(l.floor!==currentFloor)continue;const p=new T.Vector3(l.x,l.y,l.z),d=camera.position.distanceTo(p);p.project(camera);if(p.z<1&&(viewMode==='overhead'||d<16)&&Math.abs(p.x)<.9&&Math.abs(p.y)<.85)s.labels.push({x:(p.x*.5+.5)*w,y:(-p.y*.5+.5)*h,text:l.text});}
 for(const v of npcViews){const n=v.npc;if(!n.target||!n.active||floorOf(n.pos.y)!==currentFloor)continue;markPos.set(v.group.position.x,v.group.position.y+2.55,v.group.position.z).project(camera);if(markPos.z<1&&Math.abs(markPos.x)<.9&&Math.abs(markPos.y)<.8)s.labels.push({x:(markPos.x*.5+.5)*w,y:(-markPos.y*.5+.5)*h,text:'TARGET · '+n.label});}
 if(!training){const field=m53.prompt(playerView())??m57.prompt(playerView());if(field&&!m3.dragged&&!m3.body(position)&&!m3.locked)s.prompt=field;}
 if(restartHold.progress>0)s.prompt={text:'R 長押し 最初からやり直す…',progress:restartHold.progress};
 if(exploration){s.objectives=[];s.hint='';s.labels=[];s.radar.targets=[];}s.hints=[['WASD','移動'],['Shift','走る'],['E長押し','操作・はしご'],['B長押し','検査'],['T長押し','着替え'],['V','視点'],['N','探索表示'],['Tab','地図']];hud.draw(s);gunReticle();}
function detectionPrompt():{text:string;progress:number}|null{const p=playerView(),d=detection;if(d.action)return {text:d.action.kind==='erase'?'記録を消している…':'録画機を壊している…',progress:d.action.elapsed/d.action.duration};
 if(d.blend)return {text:`溶け込み中：${d.blend.label} — E か移動でやめる`,progress:0};const f=d.nearestItem(position);if(f){const l=d.legality(f.item,p.disguise),it=d.data.items[f.item];return {text:`E 拾う：${it?.label??f.item}（${l.legality==='suspicious'?(l.ok?'この服なら持っていてよい':'この服では疑われる'):l.legality==='illegal'?'違法':'普通'}）`,progress:0};}
 const door=doors.near(position);if(door){const action=doors.action(door,d.held,m4.inventory());return {text:action?'E '+door.def.label+'を'+action:door.def.label+'（施錠）',progress:0};}
 const dv=devices.prompt(position);if(dv)return {text:dv,progress:0};
 if(d.canHolster())return {text:`K 刀を背中に背負う（${d.back.length}/2）`,progress:0};if(!d.held&&d.back.length&&!combat.hand)return {text:'K 背中の刀を抜く',progress:0};
 if(isCase(d.held)&&(d.caseGun||combat.guns.length))return {text:d.caseGun?`I ケースから${weaponDefs[d.caseGun.id].label}を出す`:'I 銃をケースにしまう',progress:0};
 const b=d.blendSpot(p);if(b)return {text:`E ${b.label}（溶け込む）`,progress:0};const o=d.otherBlend(p);if(o)return {text:`${o.label}：${o.disguises.map(x=>rules.disguises[x]?.label??x).join('・')}の服で溶け込める`,progress:0};
 if(d.nearRecorder(position)){const here=zoneAt(mission.zones,position.x,position.z,currentFloor);return {text:permission(rules,p.disguise,here)==='allow'?'E 長押し 録画の記録を消す（静か）':'E 長押し 録画機を壊す（音が出る）',progress:0};}return null;}
function gunReticle(){const el=$('#gun-reticle'),on=!!combat.hand&&!missionOver&&!paused&&!training;el.classList.toggle('on',on);if(!on)return;const h=aimHit();
 el.classList.toggle('person',!!h.npc);el.classList.toggle('head',!!h.npc&&h.head);el.querySelector('b')!.textContent=h.npc?(h.head?'頭':h.npc.label):'';
 const at=viewMode==='overhead'?{x:(pointer.x*.5+.5)*innerWidth,y:(-pointer.y*.5+.5)*innerHeight}:{x:innerWidth/2,y:innerHeight/2};el.style.left=at.x+'px';el.style.top=at.y+'px';}
function resize(){const w=innerWidth,h=innerHeight;hud.resize();renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
let last=performance.now(),accumulator=0,nextHud=0;const dt=1/60;
const perf={simulationMs:0,aiMs:0,renderSubmitMs:0,playerCollisionMs:0};
let frameAiMs=0,frameCollisionMs=0;
function tick(now:number){lastNow=now;const start=performance.now(),elapsed=Math.min((now-last)/1000,.1);last=now;frameAiMs=frameCollisionMs=0;frameMs=T.MathUtils.lerp(frameMs,elapsed*1000,.05);const frozen=paused||mapOpen||helpOpen||!modelReady||document.hidden||!!missionOver||creatorOpen||prepOpen;padFrame=gamepad.poll(readGamepads(navigator),!frozen,padAction);if(padFrame){const {move,look:stick}=padFrame;if(move.x||move.y)guideIndex=-1;look(stick.x*1000*elapsed,stick.y*850*elapsed);}if(frozen){restartHold.clear();accumulator=0;previous={...position};}else{accumulator+=elapsed*(training?1:clock.rate);while(accumulator>=dt){fixedUpdate(dt);accumulator-=dt;}}
 perf.simulationMs=T.MathUtils.lerp(perf.simulationMs,performance.now()-start,.08);
 perf.aiMs=T.MathUtils.lerp(perf.aiMs,frameAiMs,.08);
 perf.playerCollisionMs=T.MathUtils.lerp(perf.playerCollisionMs,frameCollisionMs,.08);
 const blend=accumulator/dt;avatar.position.set(T.MathUtils.lerp(previous.x,position.x,blend),T.MathUtils.lerp(previous.y,position.y,blend)-.025,T.MathUtils.lerp(previous.z,position.z,blend));avatar.rotation.y=frozen?heading:previousHeading+angleDelta(previousHeading,heading)*blend;animateActor(frozen?0:elapsed);for(const v of npcViews){const n=v.npc,o=n.fallOrigin,t=n.fall;const px=o&&t<1?T.MathUtils.lerp(o.x,n.pos.x,t):n.pos.x,py=o&&t<1?T.MathUtils.lerp(o.y,n.pos.y,t):n.pos.y,pz=o&&t<1?T.MathUtils.lerp(o.z,n.pos.z,t):n.pos.z;npcSphere.center.set(px,py+.9,pz);v.offscreen=!frustum.intersectsSphere(npcSphere);npcShadowSphere.center.copy(npcSphere.center);v.culled=!frustum.intersectsSphere(npcShadowSphere)||viewMode==='overhead'&&!npcLayerVisible(map,o&&t<1?{x:px,y:py,z:pz}:n.pos,currentFloor,camera.position,npcSphere.radius,rulesData.render.npcOcclusionMargin);v.render(frozen?0:elapsed*(training?1:clock.rate),frozen?1:blend,visualGround,training?undefined:devicePose(n),training?undefined:schedule.seats.get(n.id));}m3View.render(m3,rig,avatar,playerScene,npcViews,visualGround);if(!training){combatView.render(combat,clock.elapsed,npcViews);if(!training)detectionView.render(detection,m4.disguise,scene,rig,performance.now(),avatar);renderDevices(performance.now());renderDoors(frozen?0:elapsed);if(m53.locked&&rig){rig.rotate('upperarmr',-.75,0,1.1);rig.rotate('forearmr',0,1.4);}}if(playerScene&&rig){m4View.refresh(playerScene,rig,m4,agentLook,npcTemplates);m4View.bodies(m4,npcViews,npcTemplates);m4View.render(m4,rig,npcViews);}poseTraversal();if(doorMotion&&rig&&!renderedTraversal)doorMotion.pose(rig,avatar);renderHeldCoins(coinPickups.held,npcViews);if(!frozen){animateProps(elapsed);deco.step?.(now/1000,elapsed,lightsOut,clock.elapsed,m53.flags);}
 if(viewMode==='overhead'){for(const [f,g] of floorGroups)g.visible=f<=Math.max(0,currentFloor);const desiredTarget=new T.Vector3(avatar.position.x+(zoom===0?3:0),avatar.position.y+.8,avatar.position.z-(zoom===0?1:0));camTarget.lerp(desiredTarget,1-Math.exp(-9*elapsed));camDesired.copy(camTarget).add(offset(distanceForZoom()));camera.position.lerp(camDesired,1-Math.exp(-9*elapsed));camera.lookAt(camTarget);camera.updateMatrixWorld();}
 else{for(const g of floorGroups.values())g.visible=true;if(guideIndex>=0&&viewMode==='third'&&!frozen)camYaw+=angleDelta(camYaw,heading)*(1-Math.exp(-2.5*elapsed));placeViewCamera(frozen?0:elapsed);}
 // In first person the head collapses so the eye camera can sit inside it while the body stays visible.
 camera.layers.set(m57.hidden&&viewMode!=='overhead'&&!inspectionCamera?DUCT_VIEW_LAYER:0);
 avatar.visible=!m3.hiddenIn&&!m57.hidden&&(viewMode!=='third'||camReach>.7)&&(!inspectionCamera||Math.hypot(inspectionCamera.eye.x-avatar.position.x,inspectionCamera.eye.y-avatar.position.y-1.65,inspectionCamera.eye.z-avatar.position.z)>.7);const head=rig?.joints.get('head');if(head)head.bone.scale.setScalar(viewMode==='first'&&!inspectionCamera?.001:rig!.headScale);
 // Fade rays hit static scenery. The renderer updates moving objects before drawing.
 aimRay.setFromCamera(pointer,camera);cursorPoint=aimRay.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-position.y),new T.Vector3());fadeWalls(elapsed);
 // The game view is not drawn behind the loading screen or the creator.
 if(modelReady&&!creatorOpen){sun.position.set(avatar.position.x-12,avatar.position.y+23,avatar.position.z+10);sun.target.position.set(avatar.position.x,avatar.position.y,avatar.position.z);sun.target.updateMatrixWorld();cullSections();crowdView?.step(clock.elapsed,crowd);stepAmbience(now,elapsed);const renderStart=performance.now();renderer.render(scene,camera);
  perf.renderSubmitMs=T.MathUtils.lerp(perf.renderSubmitMs,performance.now()-renderStart,.08);
  if(now>=nextHud){nextHud=Math.max(now,nextHud+1000/rulesData.render.hudFps);drawHud(now);}}
 frameCost=T.MathUtils.lerp(frameCost,performance.now()-start,.08);updateUi(now);requestAnimationFrame(tick);
}
Object.assign(window,{__cleanHands:{clubTrace:(enabled?:boolean)=>{if(enabled!==undefined)director.captureStimuli=enabled;return trace.drain(enabled);},crowd:()=>({count:crowd.people.length,panic:crowd.clusters.filter(c=>c.origin).map(c=>c.place.id),phases:crowd.phases(),exits:crowd.evacuation?.snapshot()}),inspectionObjects:()=>({staticLockers:staticLockers.map(o=>({name:o.name,box:new T.Box3().setFromObject(o)})),lockers:m3View.lockers.map(l=>({id:l.id,box:new T.Box3().setFromObject(l.root)})),npcs:npcViews.map(v=>({id:v.npc.id,visible:v.group.visible,hand:v.rig.joints.get('handr')?.bone.getWorldPosition(new T.Vector3()),shoulder:v.rig.joints.get('upperarmr')?.bone.getWorldPosition(new T.Vector3()),position:v.group.position.clone(),bodyMode:v.npc.bodyMode})),combat:combatView.root.children.map(o=>({name:o.name,visible:o.visible,position:o.position.clone(),box:new T.Box3().setFromObject(o)})),chandelier:{attached:!!chandelier.parent,position:chandelier.getWorldPosition(new T.Vector3())},player:{position:avatar.position.clone(),hand:rig?.joints.get('handr')?.bone.getWorldPosition(new T.Vector3()),foot:rig?.joints.get('footr')?.bone.getWorldPosition(new T.Vector3())}}),m3System:()=>m3,inspectionView:()=>setView('first'),inspectionCamera:(eye:Position,target:Position)=>{inspectionCamera={eye,target};setView('first');},inspectionRelease:()=>{inspectionCamera=null;setPause(false);},inspectionStep:(held:string[],frames:number)=>{keys=new Set(held);for(let i=0;i<frames;i++)fixedUpdate(1/60);keys.clear();for(const v of npcViews)primeNpc(v);return {...position};},inspectionPause:()=>setPause(true),director:()=>director,teleport:(x:number,z:number,y=0)=>{position={x,y,z};previous={...position};velocity={x:0,z:0};currentSpeed=0;currentFloor=floorAt(y,floorOf(y));snapCamera();},view:(yaw:number,pitch=.3)=>{camYaw=yaw;camPitch=pitch;},faces:()=>npcViews.map(v=>v.face?.morphTargetInfluences?.map(x=>+x.toFixed(2))),state:()=>({exploration,position,panelProgress,panelDone,missionOver,coins,coinProps:{flying:coinsInFlight.filter(c=>c.mesh.parent===scene).length,landed:landedCoins.filter(c=>c.parent===scene).length,ripples:ripples.filter(c=>c.parent===scene).length},currentFloor,paused,mapOpen,helpOpen,creatorOpen,modelReady,clock:clock.snapshot(),schedule:schedule.snapshot(),dialogue:dialogue.snapshot(),alert:m3.hotel.level}),clock:()=>clock.snapshot(),schedule:()=>schedule.snapshot(),dialogue:()=>dialogue.snapshot(),events:()=>events.recent.map(e=>({...e})),eventBus:()=>events,timeScale:(rate:number)=>clock.setRate(rate),jumpTime:(seconds:number)=>jumpTime(seconds),disguise:(id:string)=>{if(!rules.disguises[id])throw new Error('未知の変装');m4.disguise=id;m4.revision++;},performance:()=>({width:canvas.width,height:canvas.height,pixelRatio:renderer.getPixelRatio(),fps:1000/frameMs,jsFrameMs:frameCost,...perf,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,visibleNpcModels:npcViews.filter(v=>v.group.visible).length}),traversalInspection:()=>{const frame=renderedTraversal;return frame&&rig?{phase:frame.phase,weight:frame.weight,contacts:traversalContacts(rig,frame)}:null;},m57:()=>m57.snapshot(),m57System:()=>m57,m53:()=>m53.snapshot(),detectionView:()=>detectionView,doors:()=>doors.doors.map(({def,closed,locked})=>({id:def.id,closed,locked})),devices:()=>devices.snapshot(),chores:()=>chores.snapshot(),choreSystem:()=>chores,deviceSystem:()=>devices,combat:()=>combat.snapshot(),detection:()=>detection.snapshot(playerView()),detectionSystem:()=>detection,combatSystem:()=>combat,aim:()=>{const h=aimHit();return {npc:h.npc?.id??null,head:h.head,point:h.point};},shoot:(x:number,y:number,z:number)=>{const r=combat.fire(playerView(),{x,y,z},clock.elapsed);if(r.fired)combatView.play('fire',performance.now(),combat.hand);return {fired:r.fired,hit:r.hit?.id??null,head:r.head,killed:r.killed};},mission:()=>({phase:flow.phase,outcome:flow.outcome,targets:flow.targets,remaining:flow.remaining(),loadout,prepOpen,counts:Object.fromEntries(ledger.counts),ghost:ledger.ghost(scoringData),result:lastResult}),score:()=>computeResult(scoringData,ledger.counts,clock.elapsed,true),chances:()=>m53.chanceSnapshot(),traps:()=>({flags:[...m53.flags],definitions:killsData}),killLog:()=>m53.snapshot().kills,field:()=>m53,hotel:()=>m3.hotel}});
void loadPlayer();requestAnimationFrame(tick);


for(const id of ['m3-training','m3-discover','m3-normal'])$('#'+id).hidden=!def.training?.m3;$('#m4-training').hidden=!def.training?.m4;$('#guide').hidden=true;

const clubStyle=document.createElement('style');clubStyle.textContent='#mission-clock{top:75px;left:50%;transform:translateX(-50%)}.exploration #chance-hud,.exploration #chance-list,.exploration #target-schedules,.exploration #field-status{display:none!important}';document.head.append(clubStyle);
}
