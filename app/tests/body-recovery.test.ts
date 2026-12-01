// 2026-12-01 round 2 (HD17, HD19): the stages name where security takes things and bodies, and a body found is bagged
// by a guard and dragged there.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import clubMap from '../src/data/club-map.json' with {type:'json'};
import clubRules from '../src/data/club-rules.json' with {type:'json'};
import layout from '../src/data/test-stage-layout.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {M3System} from '../src/m3.ts';
import {M4System,type Checkpoint} from '../src/m4.ts';
import {BodyRecovery} from '../src/body-recovery.ts';
import {stageStorage,type StageStorage} from '../src/stage-storage.ts';
import {buildGameMap,type MapLayout} from '../src/map-layout.ts';
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld} from '../src/world.ts';
import {sightBoxes} from '../src/sight.ts';

const testStage=()=>buildGameMap(layout as unknown as MapLayout&Record<string,unknown>,{section:{id:'test',label:'検証ステージ',surface:'carpet'}}) as unknown as Mission&StageStorage;

test('HD19: the club and the test stage name an itemStorage and a bodyStorage a guard can walk to',()=>{
 for(const [name,mission] of [['club',clubMap as unknown as Mission&StageStorage],['test stage',testStage()]] as const){
  const s=stageStorage(mission);
  assert.ok(s.item&&s.body,`${name}: both places`);
  const world=new CollisionWorld(mission),nav=new NavGrid(world);
  for(const place of [s.item!,s.body!]){
   assert.ok(nav.clear(place,place),`${name}: ${place.id} is on open floor`);
   for(const g of mission.npcs.filter(n=>n.role==='guard'&&n.floor===0)){
    const from={x:g.route[0][0],y:0,z:g.route[0][1]};
    assert.ok(nav.find(from,place),`${name}: ${g.id} can walk to ${place.id}`);
   }
  }
 }
});

function clubScene(){
 const mission=clubMap as unknown as Mission&StageStorage,world=new CollisionWorld(mission);
 const director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),structuredClone(clubRules) as Rules);
 const m3=new M3System(director,[],clubRules.m3),m4=new M4System(director,clubMap.checkpoints as Checkpoint[],clubRules.m4);
 const recovery=new BodyRecovery(director,m3,stageStorage(mission).body!);
 const npc=(id:string)=>director.npcs.find(n=>n.id===id)!;
 const body=npc('guest_01'),finder=npc('back_patrol'),other=npc('patrol');
 for(const n of director.npcs)if(![body,finder,other].includes(n))n.busy=true;
 body.pos={x:20,y:0,z:35};m3.down(body,'kill');body.fall=1;
 finder.pos={x:17,y:0,z:35};finder.heading=Math.atan2(3,0);
 const player:PlayerView={x:28,y:0,z:26,floor:0,hidden:true,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
 const tick=()=>{m3.step(1/60,player,0,new Set());director.step(1/60,player);recovery.step(1/60);};
 const until=(done:()=>boolean,seconds=60)=>{for(let i=0;i<seconds*60&&!done();i++)tick();assert.ok(done());};
 return {director,m3,m4,recovery,body,finder,other,tick,until,storage:recovery.storage};
}

test('HD17: a guard who finds a body bags it and drags it to the bodyStorage; then the agent cannot carry it, its clothes can still be taken',()=>{
 const {director,m3,m4,recovery,body,finder,tick,until,storage}=clubScene();
 m3.discover();
 const ref=director.incidents.peek(body)!;
 assert.ok(director.board.known(ref.id,id=>id===finder.id),'security knows');
 until(()=>recovery.guardOf(body)===finder,2);
 assert.equal(director.board.jobOf(finder.id)?.id,ref.id);
 assert.ok(m3.body({...body.pos,x:body.pos.x-.8}),'before the bag the agent could still carry it');
 until(()=>body.bagged,20);
 assert.equal(recovery.phaseOf(body),'drag');
 assert.equal(m3.body({...body.pos,x:body.pos.x-.8}),undefined,'bagged: the agent cannot carry it');
 // Dragged no faster than dragSpeed (rules.incidents, default 0.9 m/s).
 let fastest=0;
 for(let i=0;i<60*60&&!recovery.stored.includes(body.id);i++){const last={...finder.pos};tick();if(recovery.phaseOf(body)==='drag')fastest=Math.max(fastest,Math.hypot(finder.pos.x-last.x,finder.pos.z-last.z)*60);}
 assert.ok(recovery.stored.includes(body.id),'stored');
 assert.ok(fastest>.3&&fastest<=.9+1e-6,`drag speed ${fastest}`);
 assert.ok(Math.hypot(body.pos.x-storage.x,body.pos.z-storage.z)<.1,'laid in the storage place');
 const record=director.board.get(ref.id)!;
 assert.equal(record.status,'closed');assert.equal(record.outcome,'completed');assert.equal(director.board.jobOf(finder.id),undefined);
 assert.equal(body.bagged,true);assert.equal(body.bodyMode,'ground');
 // Not found again in the storage place, and its clothes can still be taken there.
 const before=director.board.all().length;m3.discover();assert.equal(director.board.all().length,before);
 m4.disguise='waiter';assert.equal(m4.source({...storage,x:storage.x-.6})?.id,body.id);
});

test('HD17: a guard put down while dragging lets go; the body stays bagged and the next guard takes it on',()=>{
 const {director,m3,recovery,body,finder,other,until,storage}=clubScene();
 m3.discover();
 until(()=>recovery.phaseOf(body)==='drag',30);
 for(let i=0;i<60;i++)recovery.step(1/60);
 m3.down(finder,'ko');
 until(()=>recovery.guardOf(body)===other,5);
 assert.equal(recovery.phaseOf(body),'drag','already bagged: straight to dragging');
 until(()=>recovery.stored.includes(body.id),90);
 const record=director.board.get(director.incidents.peek(body)?.id??-1)??director.board.all().find(r=>r.kind==='body')!;
 assert.equal(record.handoffs,1);
 assert.equal(record.history.filter(h=>h.phase==='completed')[0]?.actor,other.id,'the second guard finishes it');
 // HD22: seeing the first guard lying there (a person out cold) did not draw the second off the heavier body.
 assert.deepEqual(record.history.filter(h=>h.phase==='released').map(h=>h.actor),[finder.id]);
 assert.ok(Math.hypot(body.pos.x-storage.x,body.pos.z-storage.z)<.1);
});
