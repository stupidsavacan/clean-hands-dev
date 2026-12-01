import type {Npc} from '../ai.ts';
import type {SchedulePlace} from '../schedule.ts';

export type Seat={furniture:string;height:number;back:number};
export type SeatFrame={seat:Seat;seconds:number};
export const SEAT_ARRIVAL=.1;
const SEATED=1.8;
const STANDING=2.7;

/** The same phases as the lab clip, with a hold until the schedule asks the actor to leave. */
export class ScheduledSeats{
 private readonly frames=new Map<string,SeatFrame>();
 get(id:string){return this.frames.get(id);}
 step(n:Npc,place:SchedulePlace|undefined,dt:number){
  const old=this.get(n.id);
  if(!n.active||n.scheduledAway||n.busy||n.state!=='patrol'){this.frames.delete(n.id);return false;}
  if(place?.seat&&(!old||old.seat===place.seat&&old.seconds<=SEATED)){
   const delta=place.heading-n.heading;
   if(!old&&(n.speed>=.3||Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))>.12))return false;
   this.frames.set(n.id,{seat:place.seat,seconds:Math.min(SEATED,(old?.seconds??0)+dt)});
   return false;
  }
  if(!old)return false;
  // If an early schedule change interrupts the descent, stand up from the equivalent point in the rise.
  const seconds=(old.seconds<SEATED?STANDING-.9*Math.max(0,Math.min(1,(old.seconds-.1)/.85)):old.seconds)+dt;
  if(seconds>=STANDING){this.frames.delete(n.id);return false;}
  this.frames.set(n.id,{seat:old.seat,seconds});
  return true;
 }
}
