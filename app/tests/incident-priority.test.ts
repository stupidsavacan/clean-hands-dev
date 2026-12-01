// 2026-12-01 round 2 (HD22, HD29, HD30): which incident a guard takes, how what is told travels and fades, where a
// guard walks for a noise heard through a wall, and one report per incident however many saw it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import hotel from '../src/data/hotel.json' with {type:'json'};
import rules from '../src/data/rules.json' with {type:'json'};
import {Director,type Mission,type PlayerView,type Rules} from '../src/ai.ts';
import {NavGrid} from '../src/nav.ts';
import {CollisionWorld} from '../src/world.ts';
import {sightBoxes} from '../src/sight.ts';

const hidden:PlayerView={x:-49,y:0,z:-33,floor:0,hidden:true,speed:0,running:false,crouched:false,tampering:false,disguise:'suit'};
function scene(npcs:Mission['npcs'],r:Rules=structuredClone(rules) as Rules){
 const level={...hotel,npcs} as Mission,world=new CollisionWorld(level);
 return new Director(level,world,new NavGrid(world),sightBoxes(level),r);
}

test('HD29: a guard walks to the true place of a noise heard through a wall; only the memory holds the estimate',()=>{
 const director=scene([{id:'guard',role:'guard',label:'guard',floor:0,route:[[-43,-30]],look:[-43,-20]}]),[guard]=director.npcs;
 // A thin wall between the guard and the coin (sight and hearing only; the floor stays walkable).
 director.boxes.push({minX:-40.1,maxX:-39.9,minY:0,maxY:3,minZ:-34,maxZ:-26});
 const coin={x:-36,y:0,z:-30};
 assert.equal(director.noise(coin,hidden),guard);
 const k=guard.knowledge.at(-1)!;
 assert.equal(k.sense,'sound');assert.ok(k.error!>0,'heard through the wall');
 assert.notDeepEqual(k.estimatedOrigin,coin,'the remembered place is off');
 assert.deepEqual(guard.goal,coin,'but the guard heads for where it really fell');
 const estimate=k.estimatedOrigin!;assert.ok(Math.hypot(estimate.x-coin.x,estimate.z-coin.z)>1,'more than a metre off');
 for(let i=0;i<60*12&&!guard.arrived;i++){director.step(1/60,hidden);assert.deepEqual(guard.goal,coin);}
 assert.ok(guard.arrived&&Math.hypot(guard.pos.x-coin.x,guard.pos.z-coin.z)<1,'and gets there (not to the estimate)');
});
