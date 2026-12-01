// 2026-12-01 (round 2, crowd: HD21): an outfit's work as stage data. Blend-in spots per outfit and the hold-E acts an
// outfit may do in view come from the stage's script data (`duties`); no blending while security searches.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Director,baseRate,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {DataScript,type ScriptData} from '../src/engine/data-script.ts';
import {TraversalSchedule,type NpcTraversal} from '../src/engine/schedule.ts';
import {searching,withDutyBlend} from '../src/engine/duties.ts';
import {DetectionSystem,type DetectionData} from '../src/detection.ts';
import {MissionEvents} from '../src/events.ts';
import {M3System} from '../src/m3.ts';
import {M4System,type Checkpoint} from '../src/m4.ts';
import {NavGrid} from '../src/nav.ts';
import {MissionClock} from '../src/schedule.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld,floorOf,type Position} from '../src/world.ts';
import {buildGameMap,type MapLayout} from '../src/map-layout.ts';
import layout from '../src/data/test-stage-layout.json' with {type:'json'};
import plans from '../src/data/test-stage-schedule.json' with {type:'json'};
import stage from '../src/data/test-stage-mission.json' with {type:'json'};
import club from '../src/data/club-stage3.json' with {type:'json'};
import clubMap from '../src/data/club-map.json' with {type:'json'};
import detectionData from '../src/data/club-detection.json' with {type:'json'};
import rules from '../src/data/club-rules.json' with {type:'json'};

const step=1/30,holdE=new Set(['KeyE']);
function testStage(){
 const map=buildGameMap(layout as unknown as MapLayout&Record<string,unknown>,{section:{id:'test',label:'検証ステージ',surface:'carpet'}});
 const mission=map as unknown as Mission,world=new CollisionWorld(mission),nav=new NavGrid(world);
 const director=new Director(mission,world,nav,sightBoxes(mission),rules as Rules);
 const events=new MissionEvents(),clock=new MissionClock(rules.schedule,events);
 const m3=new M3System(director,map.hides as never,rules.m3 as never),m4=new M4System(director,(map.checkpoints??[]) as Checkpoint[],rules.m4 as never,map.hides as never);
 const schedule=new TraversalSchedule(plans as never,map.schedulePlaces as never,director,clock,events,map.traversals as NpcTraversal[]);
 const field=new DataScript({director,m3,m4,clock,events,schedule},{},stage as unknown as ScriptData);
 // The engine builds the detection system from the shared detection data plus the stage's duty spots (engine/game.ts).
 const detection=new DetectionSystem(director,events,m3.hotel,[],withDutyBlend({...detectionData,worldItems:[],blend:[]} as unknown as DetectionData,field.blendSpots),map as never);
 detection.blendBlocked=()=>field.blendBlocked();
 return {director,field,detection,clock,world,map};
}
const view=(at:Position,disguise:string):PlayerView=>({...at,floor:floorOf(at.y),disguise,speed:0,running:false,crouched:false,tampering:false});

test('HD21: blend-in spots and the acts each outfit may do in view come from the stage data (club and test stage)',()=>{
 for(const [name,data] of [['club',club],['test stage',stage]] as const){
  const d=(data as unknown as ScriptData).duties;
  assert.ok(d?.blend?.length,name+' has blend spots');
  for(const b of d!.blend!){
   assert.match(b.id,/^BLEND_/);
   assert.ok(b.disguises.length&&b.disguises.every(o=>o in rules.disguises),`${name} ${b.id}: outfits of the game`);
  }
  for(const [act,outfits] of Object.entries(d!.acts??{})){
   assert.ok(data.acts.some(a=>a.id===act),`${name}: ${act} is a hold-E spot`);
   assert.ok(data.tampering.includes(act),`${name}: ${act} is tampering for the other outfits`);
   assert.ok(outfits.every(o=>o in rules.disguises));
  }
 }
 // Each club spot is somewhere to stand, reachable from the entrance.
 const world=new CollisionWorld(clubMap as never),nav=new NavGrid(world);
 for(const b of club.duties.blend){
  const at={x:b.x,y:b.floor*3.5,z:b.z};
  assert.ok(!world.blocked(at.x,at.y,at.z),b.id+' is free');
  assert.ok(nav.find({x:clubMap.spawn.x,y:0,z:clubMap.spawn.z},at),b.id+' is reachable');
 }
 // The technician's rigging is legal in the technician's clothes only.
 assert.deepEqual(club.duties.acts.drop_lights,['technician']);
});

test('HD21: the breaker is tampering in a suit and the technician\'s work in overalls',()=>{
 for(const [disguise,tampering] of [['suit',true],['technician',false]] as const){
  const g=testStage(),spot=stage.acts.find(a=>a.id==='breaker')!.at,p=view(spot,disguise);
  g.field.step(step,p,holdE);
  assert.equal(g.field.action?.id,'breaker','holding E at the breaker');
  assert.equal(g.field.tampering,tampering,disguise);
  assert.equal(baseRate(rules as Rules,{...p,tampering:g.field.tampering},'allow')>0,tampering,'what a watcher makes of it');
 }
});

test('HD21: blending works at the outfit\'s spot only, and not while security searches',()=>{
 const g=testStage(),b=stage.duties.blend[0],at={x:b.x,y:0,z:b.z};
 assert.ok(g.detection.data.blend.some(x=>x.id===b.id),'the duty spot is in the detection data');
 assert.equal(g.detection.blendSpot(view(at,'suit')),undefined,'not in a suit');
 assert.equal(g.detection.otherBlend(view(at,'suit'))?.id,b.id,'(the prompt can say whose spot it is)');
 assert.equal(g.detection.startBlend(view(at,'technician'))?.id,b.id);
 const act={illegal:false,trespass:false,carrying:false};
 g.detection.step(step,view(at,'technician'),act,0,false,false);
 assert.equal(g.detection.blend?.id,b.id,'blending');
 // A guard starts searching: the agent stops blending and cannot start again until it is over.
 const warden=g.director.npcs.find(n=>n.id==='warden')!;
 warden.state='search';
 assert.ok(searching(g.director));
 assert.ok(g.field.blendBlocked());
 g.detection.step(step,view(at,'technician'),act,0,false,false);
 assert.equal(g.detection.blend,null,'stopped by the search');
 assert.equal(g.detection.startBlend(view(at,'technician')),null);
 warden.state='patrol';
 assert.equal(g.detection.startBlend(view(at,'technician'))?.id,b.id,'after the search');
 // A guard who is out cold searches nothing.
 warden.state='search';warden.life='unconscious';
 assert.equal(g.field.blendBlocked(),false);
});
