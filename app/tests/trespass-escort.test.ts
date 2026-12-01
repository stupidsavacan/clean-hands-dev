// 2026-12-01 round 2 (HD20): after the warning a trespasser is walked out; following ends it without suspicion, breaking
// away is the arrest it would have been.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import clubMap from '../src/data/club-map.json' with {type:'json'};
import clubRules from '../src/data/club-rules.json' with {type:'json'};
import layout from '../src/data/test-stage-layout.json' with {type:'json'};
import {Director,permission,zoneAt,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {escortExit,type EscortPoint} from '../src/trespass-escort.ts';
import {buildGameMap,type MapLayout} from '../src/map-layout.ts';
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld} from '../src/world.ts';
import {sightBoxes} from '../src/sight.ts';

function club(){
 const mission=clubMap as unknown as Mission,world=new CollisionWorld(mission);
 const director=new Director(mission,world,new NavGrid(world),sightBoxes(mission),structuredClone(clubRules) as Rules);
 const guard=director.npcs.find(n=>n.id==='back_patrol')!;
 for(const n of director.npcs)if(n!==guard)n.busy=true;
 guard.route.splice(1);guard.route[0]=[17,35];guard.pos={x:17,y:0,z:35};guard.heading=Math.PI/2;
 // The agent in a guest's suit in the back corridor (staff only), in front of the guard.
 const p:PlayerView={x:19.5,y:0,z:35,floor:0,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
 const trail:{x:number;z:number}[]=[];
 const step=(follow:boolean)=>{
  if(follow&&guard.escort){trail.push({x:guard.pos.x,z:guard.pos.z});if(trail.length>60){const q=trail.shift()!;p.speed=Math.hypot(q.x-p.x,q.z-p.z)*60;p.x=q.x;p.z=q.z;}}
  director.step(1/60,p);
 };
 return {director,guard,p,step};
}

test('HD20: the club and the test stage name escort points the outfit may stand at',()=>{
 const stage=buildGameMap(layout as unknown as MapLayout&Record<string,unknown>,{section:{id:'test',label:'t',surface:'carpet'}}) as unknown as Mission&{escortPoints:EscortPoint[]};
 for(const m of [clubMap as unknown as Mission&{escortPoints:EscortPoint[]},stage]){
  assert.ok(m.escortPoints.length>0);
  const nav=new NavGrid(new CollisionWorld(m));
  for(const e of m.escortPoints){
   assert.ok(nav.clear({x:e.x,y:0,z:e.z},{x:e.x,y:0,z:e.z}),`${e.label} on open floor`);
   assert.equal(permission(clubRules as unknown as Rules,'suit',zoneAt(m.zones,e.x,e.z,e.floor)),'allow',`${e.label} is open to guests`);
  }
 }
});

test('HD20: a trespasser who stays after the warning is walked out; following ends it, and the next time is the same',()=>{
 const {director,guard,p,step}=club();
 for(let round=1;round<=2;round++){
  p.x=19.5;p.z=35;p.speed=0;
  let warned=false;
  for(let i=0;i<60*10&&!guard.escort;i++){step(false);warned||=guard.state==='alert'&&!guard.arrest;}
  assert.ok(warned,'warned first');
  assert.ok(guard.escort,`round ${round}: staying on is an escort, not an arrest`);
  assert.equal(guard.arrest,false);
  assert.deepEqual(guard.escort.to,escortExit(director,p));
  for(let i=0;i<60*40&&guard.escort;i++)step(true);
  assert.equal(guard.escort,null);
  assert.equal(guard.state,'patrol',`round ${round}: walked out, back to normal`);
  assert.equal(guard.arrest,false);assert.equal(guard.cause,'');
  assert.ok(guard.suspicion<director.rules.thresholds.curious);
  assert.equal(director.caught,false);
  assert.ok(!director.compromised.has('suit'),'the outfit is not blown');
  // Back to the post for the next round.
  guard.pos={x:17,y:0,z:35};guard.heading=Math.PI/2;guard.suspicion=0;
 }
});

test('HD20: running off during the escort turns it into an arrest',()=>{
 const {guard,p,step}=club();
 for(let i=0;i<60*10&&!guard.escort;i++)step(false);
 assert.ok(guard.escort);
 p.running=true;p.speed=5;
 for(let i=0;i<60*5&&!guard.arrest;i++)step(false);
 assert.equal(guard.arrest,true);assert.equal(guard.escort,null);assert.equal(guard.state,'alert');
});
