// The club's mission script: the DJ drop and the dock meeting.
// 2026-11-10 (Issue #1): what any map can use moved to the engine (errands, VIP protection, hold-E spots, the target
// watch). 2026-12-01: the two chances themselves are data now (club-stage3.json: points, scenes, holds, display),
// run by engine/data-script.ts. This file only hands the club's data to it; change the chances in the JSON.
import type {Director} from '../ai.ts';
import type {M3System} from '../m3.ts';
import type {M4System} from '../m4.ts';
import type {MissionClock,ScheduleSystem} from '../schedule.ts';
import type {MissionEvents} from '../events.ts';
import type {ChancesData} from '../chances.ts';
import {DataScript,type ScriptData} from '../engine/data-script.ts';
import actions from '../data/club-actions.json' with {type:'json'};
import config from '../data/club-stage3.json' with {type:'json'};

export class ClubChances extends DataScript {
 constructor(d:Director,m3:M3System,m4:M4System,c:MissionClock,e:MissionEvents,data:ChancesData,schedule:ScheduleSystem){
  super({director:d,m3,m4,clock:c,events:e,schedule},data,config as unknown as ScriptData,{clothes:actions.clothes});
 }
}
