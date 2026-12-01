// 2026-12-01 round 2 (HD18): things left lying about are illegal, suspicious or harmless; a bystander fetches a guard for
// an illegal one, a guard picks up what he should not leave and takes it to the stage's itemStorage (HD19).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import clubMap from '../src/data/club-map.json' with {type:'json'};
import clubRules from '../src/data/club-rules.json' with {type:'json'};
import clubCombat from '../src/data/club-combat.json' with {type:'json'};
import clubDetection from '../src/data/club-detection.json' with {type:'json'};
import weaponDefs from '../src/data/weapons.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {HotelAlert} from '../src/m3.ts';
import {M4System,type Checkpoint} from '../src/m4.ts';
import {MissionEvents} from '../src/events.ts';
import {CombatSystem,type CombatRules,type WeaponDef} from '../src/combat.ts';
import {DetectionSystem,type DetectionData} from '../src/detection.ts';
import {ClubWeapons} from '../src/engine/weapons.ts';
import {itemMaster} from '../src/items.ts';
import {LostProperty,lostClass} from '../src/lost-property.ts';
import {stageStorage,type StageStorage} from '../src/stage-storage.ts';
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld} from '../src/world.ts';
import {sightBoxes} from '../src/sight.ts';

const items=itemMaster(weaponDefs,clubRules.m4.items,clubDetection.items);

function club(){
 const mission=clubMap as unknown as Mission&StageStorage,world=new CollisionWorld(mission);
 const director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),structuredClone(clubRules) as Rules);
 const events=new MissionEvents(),hotel=new HotelAlert();
 const combat=new CombatSystem(director,events,hotel,clubCombat as CombatRules,weaponDefs as Record<string,WeaponDef>,[]);
 const m4=new M4System(director,clubMap.checkpoints as Checkpoint[],clubRules.m4);
 const weapons=new ClubWeapons(combat,m4,clubCombat.weaponRecoveryScanSeconds);
 const detection=new DetectionSystem(director,events,hotel,[],clubDetection as unknown as DetectionData,mission);detection.items=items;
 const lost=new LostProperty(director,detection,combat,weapons,items,stageStorage(mission).item!);
 const npc=(id:string)=>director.npcs.find(n=>n.id===id)!;
 const guard=npc('back_patrol'),guest=npc('guest_01');
 for(const n of director.npcs)if(n!==guard&&n!==guest)n.busy=true;
 // The guard stands in the back corridor looking away (west); the guest stands further east looking west at the floor.
 guard.route.splice(1);guard.route[0]=[17,35];guard.pos={x:17,y:0,z:35};guard.heading=-Math.PI/2;
 guest.route.splice(1);guest.route[0]=[25,35];guest.pos={x:25,y:0,z:35};guest.heading=-Math.PI/2;
 const player:PlayerView={x:28,y:0,z:26,floor:0,hidden:true,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
 let t=0;
 const tick=()=>{t+=1/60;director.step(1/60,player);combat.step(1/60,player,t);weapons.step(t);lost.step(1/60);};
 const until=(done:()=>boolean,seconds=60)=>{for(let i=0;i<seconds*60&&!done();i++)tick();assert.ok(done());};
 return {director,combat,detection,lost,guard,guest,tick,until,storage:lost.storage};
}
const atStorage=(p:{x:number;z:number},s:{x:number;z:number})=>Math.hypot(p.x-s.x,p.z-s.z)<.05;

test('HD18: a thing on the floor is illegal, suspicious or harmless by its item table',()=>{
 assert.equal(lostClass(items,'kitchen_knife'),'illegal');
 assert.equal(lostClass(items,'pistol_silenced'),'illegal');
 assert.equal(lostClass(items,'crowbar'),'suspicious');
 assert.equal(lostClass(items,'keycard'),'harmless');
 assert.equal(lostClass(items,'unknown_thing'),'harmless');
});

test('HD18: a bystander who sees a knife left on the floor fetches the guard, who takes it to the itemStorage',()=>{
 const {director,detection,lost,guard,guest,until,storage}=club();
 detection.place('kitchen_knife',{x:21,y:0,z:35});
 const knife=detection.floor.at(-1)!;
 assert.ok(!lost.sees(guard,knife.pos),'the guard does not see it');
 until(()=>lost.snapshot().errands.some(e=>e.by===guest.id),2);
 assert.equal(guest.state,'distracted','the guest walks over to the guard');
 until(()=>lost.snapshot().carrying.some(c=>c.guard===guard.id),20);
 const ref=director.incidents.peek(knife)!;
 assert.deepEqual(director.board.get(ref.id)!.requesters,[guest.id],'asked by the guest');
 until(()=>!detection.floor.includes(knife),20);
 until(()=>detection.floor.some(f=>f.item==='kitchen_knife'&&atStorage(f.pos,storage)),60);
 assert.equal(director.board.get(ref.id)!.status,'closed');
 // Left there: nobody fetches it again.
 for(let i=0;i<120;i++)lost.step(1/60);
 assert.equal(lost.snapshot().carrying.length,0);
});

test('HD18: a suspicious thing is left alone by bystanders; a guard who sees it takes it away; harmless things and the stage’s own stay',()=>{
 const {detection,lost,guard,guest,until,storage}=club();
 guard.heading=Math.PI/2;
 detection.place('crowbar',{x:21,y:0,z:35});detection.place('keycard',{x:20,y:0,z:35.4});
 const crowbar=detection.floor.at(-2)!,keycard=detection.floor.at(-1)!,placed=detection.floor.filter(f=>f!==crowbar&&f!==keycard);
 assert.ok(lost.sees(guard,crowbar.pos));
 until(()=>lost.snapshot().carrying.some(c=>c.guard===guard.id&&c.thing==='crowbar'),2);
 assert.equal(lost.snapshot().errands.length,0,'the guest does not go to tell anyone');void guest;
 until(()=>detection.floor.some(f=>f.item==='crowbar'&&atStorage(f.pos,storage)),60);
 assert.ok(detection.floor.includes(keycard),'the keycard stays');
 for(const f of placed)assert.ok(detection.floor.includes(f),`${f.item} placed by the stage stays`);
});

test('HD18: a gun left on the floor: the bystander tells the guard, the guard picks it up and leaves it in the itemStorage',()=>{
 const {combat,lost,guard,guest,until,storage}=club();
 combat.dropped.push({key:999,gun:{id:'pistol_silenced',mag:8,reserve:0},pos:{x:21,y:0,z:35}});
 until(()=>lost.snapshot().errands.some(e=>e.by===guest.id&&e.thing==='pistol_silenced'),2);
 until(()=>lost.snapshot().carrying.some(c=>c.guard===guard.id&&c.phase==='carry'),40);
 until(()=>combat.dropped.some(d=>d.gun.id==='pistol_silenced'&&atStorage(d.pos,storage)),60);
 const stored=combat.dropped.find(d=>atStorage(d.pos,storage))!;
 assert.equal(stored.stocked,true,'kept there, not fetched again');
});
