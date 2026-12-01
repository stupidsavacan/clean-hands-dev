// 2026-12-01 round 2: the timings of incident handling, read from the stage's rules data ("incidents" in club-rules.json).
// Neither HITMAN source gives these numbers (investigation/hitman-research-20261201.md), so they keep the values the
// first round chose; they are named here so a stage can tune them without code.
// - resumeSeconds: a job let go for a short interruption (a glance at a coin, a look round) waits this long for the one
//   who held it (incident-board.ts, E10).
// - checkedSeconds: a spot looked at for an incident is not looked at again for the same incident within this time
//   (testimony.ts, B13 / E05).
// - toldDelaySeconds / toldForgetSeconds (HD22): what is passed on by radio about an incident reaches the listener this
//   much later, and what was only told is forgotten after this long (incident-priority.ts). Left out, nothing is delayed
//   or forgotten (the frozen hotel and party have no such block).
// - bagSeconds / dragSpeed (HD17): how long a guard takes to bag a body and how fast it is dragged (body-recovery.ts).
// - pickupSeconds (HD18): how long a guard takes to pick up a thing left on the floor (lost-property.ts).
import {RESUME_SECONDS} from './incident-board.ts';
import {CHECKED_SECONDS} from './testimony.ts';

export type IncidentRules={resumeSeconds?:number;checkedSeconds?:number;toldDelaySeconds?:number;toldForgetSeconds?:number;
 bagSeconds?:number;dragSpeed?:number;pickupSeconds?:number};

export const BAG_SECONDS=4,DRAG_SPEED=.9,PICKUP_SECONDS=1.2;

export function incidentRules(r?:IncidentRules){
 return {resumeSeconds:r?.resumeSeconds??RESUME_SECONDS,checkedSeconds:r?.checkedSeconds??CHECKED_SECONDS,
  toldDelaySeconds:r?.toldDelaySeconds??0,toldForgetSeconds:r?.toldForgetSeconds??Infinity,
  bagSeconds:r?.bagSeconds??BAG_SECONDS,dragSpeed:r?.dragSpeed??DRAG_SPEED,pickupSeconds:r?.pickupSeconds??PICKUP_SECONDS};
}
