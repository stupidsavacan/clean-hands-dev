// 2026-12-01 (ROADMAP2 05-18): faces follow what a person is doing. The character models' Face mesh has three
// morphs (appearance.ts): calm, brow_sharp and brow_soft. A person's look sets the resting brow; here the state of
// mind moves it — wary while checking something, hard when alarmed or fighting, worried when fleeing — and eases back.
// No mouth morphs exist, so speech is not lip-synced (that needs new face assets, ROADMAP2 "ボイスと表情").
export type Expression={calm:number;sharp:number;soft:number};
export const EXPRESSION:Record<string,Expression>={
 calm:{calm:1,sharp:0,soft:0},
 wary:{calm:.6,sharp:.55,soft:0},
 hard:{calm:.2,sharp:1,soft:0},
 worried:{calm:.3,sharp:0,soft:1},
 out:{calm:1,sharp:0,soft:.25},
};
/** The face for a state (ai.ts State), life (ai.ts Npc.life) and suspicion (0..1). */
export function expressionFor(state:string,life:string,suspicion=0):keyof typeof EXPRESSION{
 if(life!=='active')return 'out';
 if(state==='flee')return 'worried';
 if(['alert','combat','search','report'].includes(state))return 'hard';
 if(['curious','investigate','verify'].includes(state)||suspicion>.3)return 'wary';
 return 'calm';
}
/** Moves a face's weights toward a target (seconds to get most of the way: about 0.4). */
export function easeExpression(now:Expression,target:Expression,dt:number):Expression{
 const k=1-Math.exp(-dt*6);
 return {calm:now.calm+(target.calm-now.calm)*k,sharp:now.sharp+(target.sharp-now.sharp)*k,soft:now.soft+(target.soft-now.soft)*k};
}
/** Writes an expression on a Face mesh, on top of the person's own resting brow (look.brow, -1..1). */
export function applyExpression(face:{morphTargetDictionary?:Record<string,number>;morphTargetInfluences?:number[]},e:Expression,restBrow=0){
 const d=face.morphTargetDictionary,w=face.morphTargetInfluences;if(!d||!w)return;
 if(d.calm!==undefined)w[d.calm]=e.calm;
 if(d.brow_sharp!==undefined)w[d.brow_sharp]=Math.min(1,Math.max(0,restBrow)+e.sharp);
 if(d.brow_soft!==undefined)w[d.brow_soft]=Math.min(1,Math.max(0,-restBrow)+e.soft);
}
