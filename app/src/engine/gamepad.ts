import {GAMEPAD} from '../controls.ts';

type Pad=Pick<Gamepad,'index'|'mapping'|'connected'|'axes'|'buttons'>;
export type PadAction='crouch'|'use'|'view'|'aim'|'fire'|'shoulder';
const actions:PadAction[]=['crouch','use','view','aim','fire','shoulder'];
const DEAD_ZONE=.18;

function stick(pad:Pad,{x,y}:{x:number;y:number}){
 const right=pad.axes[x]??0,down=pad.axes[y]??0,length=Math.hypot(right,down);
 if(length<=DEAD_ZONE)return {x:0,y:0};
 const scale=(Math.min(length,1)-DEAD_ZONE)/((1-DEAD_ZONE)*length);
 return {x:right*scale,y:down*scale};
}

export function readGamepads(source:Pick<Navigator,'getGamepads'>){
 try{return source.getGamepads?.()??[];}
 catch(error){if(error instanceof DOMException&&error.name==='SecurityError')return [];throw error;}
}

export class GamepadInput {
 private index:number|undefined;
 private enabled=false;
 private held=new Set<PadAction>();

 poll(pads:Iterable<Pad|null>,enabled:boolean,send:(action:PadAction,down:boolean)=>void){
  const standard=[...pads].filter(p=>p?.connected&&p.mapping==='standard');
  const pad=standard.find(p=>p?.index===this.index)??standard[0];
  const down=(index:number)=>!!pad?.buttons[index]&&(pad.buttons[index].pressed||pad.buttons[index].value>.5);
  const next=new Set(actions.filter(action=>down(GAMEPAD[action])));
  const samePad=pad?.index===this.index;
  if(this.enabled&&(!enabled||!samePad)){
   for(const action of this.held)send(action,false);
  }
  if(enabled&&samePad){
   for(const action of actions)if(next.has(action)!==this.held.has(action))send(action,next.has(action));
  }
  this.enabled=enabled;
  this.index=pad?.index;
  this.held=next;
  return enabled&&pad?{move:stick(pad,GAMEPAD.move),look:stick(pad,GAMEPAD.look),run:down(GAMEPAD.run)}:null;
 }
}
