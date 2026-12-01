// 2026-12-01 (backlog, crowd: F06 F07 F09 05-16 05-17 12-21 01-07): the crowd as people, not only clusters.
// engine/crowd.ts keeps the clusters (who blends, who blocks a view, who screams); this file gives each extra a little
// life of their own, all from the crowd data and a seed per person so every run is the same:
//  - a temperament (05-17): how long they take to react, how fast they move, whether they freeze where they are;
//  - a glance (F06): they turn their head to a noise they can hear and see, each a moment after the other;
//  - a conversation (F09): two people of the same small group who talk take turns (one speaks, the other listens,
//    both laugh, a pause), facing each other; anything that makes them look elsewhere interrupts it;
//  - a walk (01-07): now and then someone leaves their group for the bar or another spot and comes back;
//  - a trip: any walk along a route (to an exit, to a guard, home again), with the pace of their temperament.
import {seeded,seedOf} from './routines.ts';
import type {Position} from '../world.ts';

export type Mood={delay:number;pace:number;freeze:boolean;brave:boolean};
/** What an extra is doing besides standing at home. 'npc': a real NPC stands in for them (engine/crowd-stand-in.ts). */
export type Phase='home'|'flee'|'cower'|'evac'|'out'|'back'|'report'|'wander'|'visit'|'npc';
// gone: a real NPC stands in for them (HD32), so no figure is drawn.
export function crowdPoseMode(n:{crouch:boolean;run:boolean;life:{phase:Phase}}){
 return n.life.phase==='npc'?'gone':n.crouch?'crouch':n.run?'run':n.life.phase==='home'?'calm':'stand';
}
export type Trip={path:Position[];i:number;stuck:number};
export type Life={
 mood:Mood;phase:Phase;trip:Trip|null;
 /** Where they look and from when to when (null: their usual heading). */
 gaze:{x:number;z:number;from:number;until:number}|null;
 /** Seconds they stay where they are (a wander stop, the exit) before the next thing; and the exit they are counted at. */
 until:number;exit:string;
};
export type Wander={share:number;every:number[];stay:number[];places:string[]};

/** A temperament from the cluster and the person's place in it. */
export function moodOf(place:string,index:number):Mood{
 const r=seeded(seedOf(place+':'+index));
 return {delay:r()*.6,pace:.85+r()*.3,freeze:r()<.12,brave:r()<.25};
}
export function newLife(place:string,index:number):Life{
 return {mood:moodOf(place,index),phase:'home',trip:null,gaze:null,until:0,exit:''};
}
export const facing=(from:{x:number;z:number},to:{x:number;z:number})=>Math.atan2(to.x-from.x,to.z-from.z);

type Walker={x:number;y:number;z:number;heading:number;life:Life};
type World={move(p:Position,dx:number,dz:number,height?:number):Position;surface(x:number,z:number,y:number):number|null};
/** One step (`pace` metres) along the person's trip; true when they reached its end. */
export function walkTrip(n:Walker,pace:number,world:World):boolean{
 const t=n.life.trip;if(!t)return true;
 let left=pace;
 while(left>1e-4&&t.i<t.path.length){
  const q=t.path[t.i],dx=q.x-n.x,dz=q.z-n.z,d=Math.hypot(dx,dz);
  if(d<=left){
   // Reached the point (a stair landing changes their height there).
   n.x=q.x;n.z=q.z;n.y=q.y;t.i++;left-=d;t.stuck=0;continue;
  }
  const p=world.move({x:n.x,y:n.y,z:n.z},dx/d*left,dz/d*left,1.1);
  n.heading=Math.atan2(dx,dz);
  if(Math.hypot(p.x-n.x,p.z-n.z)<left*.2){
   // Something solid in the way (another route's corner): after a second they take the next point anyway.
   if(++t.stuck>10){n.x=q.x;n.z=q.z;n.y=q.y;t.i++;t.stuck=0;}
   break;
  }
  n.x=p.x;n.z=p.z;n.y=p.y;left=0;
 }
 return t.i>=t.path.length;
}

/** Two people talking in turns (F09). */
export type Talk={a:number;b:number;state:'a'|'b'|'laugh'|'pause';next:number;random:()=>number};
const TALK_SECONDS:Record<Talk['state'],number[]>={a:[2.5,6],b:[2,5],laugh:[1,2.2],pause:[2,5]};
/** The next turn of a conversation: mostly back and forth, now and then a laugh or a pause. */
export function nextTurn(t:Talk,time:number){
 const r=t.random();
 t.state=t.state==='a'?(r<.7?'b':r<.85?'laugh':'pause'):t.state==='b'?(r<.7?'a':r<.85?'laugh':'pause'):r<.5?'a':'b';
 const [min,max]=TALK_SECONDS[t.state];
 t.next=time+min+t.random()*(max-min);
}
/** How much someone moves while talking: the speaker gestures, the listener is still, both laugh. */
export function talkEnergy(t:Talk,who:'a'|'b'){return t.state==='laugh'?2.2:t.state==='pause'?.8:t.state===who?1.8:.55;}
