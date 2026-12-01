import test from 'node:test';
import assert from 'node:assert/strict';
import {AimShoulder,SHOULDER} from '../src/camera.ts';
import {GAMEPAD} from '../src/controls.ts';
import {GamepadInput,readGamepads,type PadAction} from '../src/engine/gamepad.ts';

test('HD26: shoulder switches during aim and the normal view uses the right shoulder',()=>{
 const shoulder=new AimShoulder();
 shoulder.swap(false);
 assert.equal(shoulder.offset(true),SHOULDER);
 shoulder.swap(true);
 assert.equal(shoulder.offset(true),-SHOULDER);
 assert.equal(shoulder.offset(false),SHOULDER);
 shoulder.swap(false);
 assert.equal(shoulder.offset(true),-SHOULDER);
 shoulder.reset();
 assert.equal(shoulder.offset(true),SHOULDER);
});

test('HD27: a standard pad supplies movement, run, look and action edges, and releases on pause',()=>{
 assert.deepEqual(readGamepads({getGamepads:()=>{throw new DOMException('Blocked by permissions policy','SecurityError');}}),[]);
 const input=new GamepadInput();
 const events:[PadAction,boolean][]=[];
 const send=(action:PadAction,down:boolean)=>events.push([action,down]);
 const pad={mapping:'standard',connected:true,index:0,axes:[.08,0,0,0],
  buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
 assert.equal(input.poll([{...pad,mapping:''}],true,send),null);
 assert.deepEqual(input.poll([pad],true,send)?.move,{x:0,y:0});
 const actions=['crouch','use','view','aim','fire','shoulder'] as const;
 for(const action of [...actions,'run'] as const)pad.buttons[GAMEPAD[action]].value=1;
 pad.axes=[0,-1,1,0];
 assert.deepEqual(input.poll([pad],true,send),{move:{x:0,y:-1},look:{x:1,y:0},run:true});
 assert.deepEqual(events.splice(0),actions.map(a=>[a,true]));
 input.poll([pad],true,send);
 assert.deepEqual(events,[]);
 assert.equal(input.poll([pad],false,send),null);
 assert.deepEqual(events.splice(0),actions.map(a=>[a,false]));
 input.poll([pad],false,send);
 input.poll([pad],true,send);
 assert.deepEqual(events,[]);
 pad.buttons[GAMEPAD.fire].value=0;
 input.poll([pad],true,send);
 pad.buttons[GAMEPAD.fire].value=1;
 input.poll([pad],true,send);
 assert.deepEqual(events.at(-1),['fire',true]);
 input.poll([],true,send);
 assert.deepEqual(events.at(-2),['fire',false]);
});
