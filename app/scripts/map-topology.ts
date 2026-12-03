import {readFileSync} from 'node:fs';
import {DoorSystem,type DoorDef} from '../src/doors.ts';
import {buildGameMap,type MapLayout} from '../src/map-layout.ts';
import {NavGrid} from '../src/nav.ts';
import {sightBoxes} from '../src/sight.ts';
import {CollisionWorld,floorOf,inside,plateY,type Position} from '../src/world.ts';

type Room=MapLayout['rooms'][number]&{social?:string};
type Stair=MapLayout['stairs'][number]&{a?:string;b?:string;style?:string};
type Opening={a:string;b:string;kind:string;at:Position};
type TopologyRules={critical:string[];routeFamilies:Record<string,string[]>;service:string[]};
type Layout=MapLayout&{
 rooms:Room[];stairs:Stair[];doors?:DoorDef[];spawn:{x:number;y?:number;z:number};openings?:Opening[];
 hides?:{id:string;capacity:number}[];playerCover?:{id:string;at:Position}[];topology?:TopologyRules
};
const pair=(a:string,b:string)=>[a,b].sort().join('|');
const distance=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export function navigation(layout:Layout){
 const map=buildGameMap(layout),world=new CollisionWorld(map),nav=new NavGrid(world);
 const doors=new DoorSystem(world,sightBoxes(map),layout.doors??[]);
 // Count doors that can be opened with their authored permissions. Windows keep their sills and use their traversal.
 for(const d of doors.doors)if(d.closed&&d.def.kind!=='window')doors.use(d,'',d.def.key?[d.def.key]:[],[]);
 const walkable=(p:Position)=>{
  const i=nav.nearest(p);
  return i>=0&&Math.abs(nav.nodes[i].y-p.y)<.3&&!world.blocked(p.x,p.y,p.z)&&nav.clear(nav.nodes[i],p);
 };
 const reachable=(a:Position,b:Position)=>{
  if(!walkable(a)||!walkable(b))return false;
  const path=nav.find(a,b);
  return !!path?.length&&nav.clear(path.at(-1)!,b);
 };
 return {map,world,nav,doors,walkable,reachable};
}

export function readLayout(name:string):Layout{
 return JSON.parse(readFileSync(new URL('../src/data/'+name+'-layout.json',import.meta.url),'utf8')) as Layout;
}

export function measureTopology(layout:Layout){
 const {map,nav,walkable,reachable}=navigation(layout);
 const names=[...new Set(layout.rooms.map(r=>r.id))];
 const roomAt=(p:Position)=>layout.rooms.find(r=>r.floor===floorOf(p.y)&&inside(r,p.x,p.z));
 const areas=nav.nodes.map(roomAt);
 const neighbours=nav.neighbours.bind(nav);
 // Gather adjoining cells only if the actual nav graph has an edge between them. Group nearby cells into one opening.
 const borders=new Map<string,{a:string;b:string;points:Position[]}>();
 for(const [index,n] of nav.nodes.entries()){
  const a=areas[index];
  if(!a||Math.abs(n.y-plateY(map,a.floor))>.05)continue;
  for(const j of neighbours(index)){
   const b=areas[j],m=nav.nodes[j];
   if(j<=index||!b||a.id===b.id||Math.abs(n.y-m.y)>.05)continue;
   const id=pair(a.id,b.id);
   const edge=borders.get(id)??{a:a.id,b:b.id,points:[]};
   edge.points.push({x:(n.x+m.x)/2,y:n.y,z:(n.z+m.z)/2});
   borders.set(id,edge);
  }
 }
 const openings:Opening[]=[];
 for(const {a,b,points} of borders.values()){
  const remaining=new Set(points);
  for(const at of remaining){
   remaining.delete(at);
   const opening=[at];
   for(const p of opening)for(const q of remaining)if(distance(p,q)<1.5){remaining.delete(q);opening.push(q);}
   const declared=layout.openings?.find(o=>pair(o.a,o.b)===pair(a,b)&&opening.some(p=>distance(p,o.at)<1.2));
   openings.push({a,b,kind:declared?.kind??'walk',at:declared?.at??at});
  }
 }
 const vertical=layout.stairs.map(s=>{
  const x=(s.minX+s.maxX)/2,z=(s.minZ+s.maxZ)/2,positive=s.rise.startsWith('+'),alongZ=s.rise.endsWith('z');
  const lo=alongZ?{x,y:s.low,z:positive?s.minZ-.55:s.maxZ+.55}:{x:positive?s.minX-.55:s.maxX+.55,y:s.low,z};
  const hi=alongZ?{x,y:s.high,z:positive?s.maxZ+.55:s.minZ-.55}:{x:positive?s.maxX+.55:s.minX-.55,y:s.high,z};
  return {id:s.id,a:s.a??roomAt(lo)?.id,b:s.b??roomAt(hi)?.id,at:lo,to:hi,kind:s.style??'stairs',
   valid:walkable(lo)&&walkable(hi)&&nav.clear(lo,hi)};
 });
 const shortcuts=layout.traversals.map(t=>({
  id:t.id,a:t.a,b:t.b,at:t.start,to:t.end,kind:t.kind,
  valid:[t.start,t.end].every(walkable)&&roomAt(t.start)?.id===t.a&&roomAt(t.end)?.id===t.b,
 }));
 for(const e of [...vertical,...shortcuts])if(e.valid&&e.a&&e.b&&e.a!==e.b)openings.push({a:e.a,b:e.b,kind:e.kind,at:e.at});
 const rows=names.map(id=>{
  const rooms=layout.rooms.filter(r=>r.id===id),ways=openings.filter(e=>e.a===id||e.b===id);
  return {id,label:rooms[0].label,floor:rooms[0].floor,social:rooms[0].social,ways,
   area:rooms.reduce((sum,r)=>sum+(r.maxX-r.minX)*(r.maxZ-r.minZ),0),
   screens:layout.furniture.filter(b=>b.h>=1.45&&rooms.some(r=>r.floor===(b.floor??0)&&inside(r,b.x,b.z))).map(b=>b.id)};
 });
 const connected=(a:string,b:string)=>openings.some(e=>pair(e.a,e.b)===pair(a,b));
 const errors:string[]=[];
 const settings=layout.topology;
 if(settings){
  const spawn={...layout.spawn,y:layout.spawn.y??0};
  const special=new Set(['key','checkpoint','ladder','duct','ledge','window','drainpipe','outdoor','staff','restricted']);
  for(const row of rows){
   if(row.ways.length<2&&row.area>20)errors.push('dead end: '+row.id);
   if(row.area>150&&row.screens.length<2)errors.push('missing sight breaks: '+row.id);
   if(settings.critical.includes(row.id)&&(row.ways.length<2||!row.ways.some(e=>special.has(e.kind))))errors.push('alternate entrance: '+row.id);
  }
  const route=(name:string,ids:string[])=>{
   for(let i=1;i<ids.length;i++)if(!connected(ids[i-1],ids[i]))errors.push(name+': '+ids[i-1]+' → '+ids[i]);
  };
  for(const [name,ids] of Object.entries(settings.routeFamilies))route(name,ids);
  route('service',settings.service);
  for(const id of settings.service)if(rows.find(r=>r.id===id)?.social!=='work')errors.push('public on service route: '+id);
  for(let f=0;f<3;f++){
   const links=[...vertical,...shortcuts].filter(e=>e.valid&&Math.min(floorOf(e.at.y),floorOf(e.to.y))===f&&Math.max(floorOf(e.at.y),floorOf(e.to.y))===f+1);
   if(links.length<2||new Set(links.map(e=>e.kind)).size<2)errors.push('deck connections: D'+f);
  }
  for(const s of ['public','purpose','regulated','private','work','personal'])if(!rows.some(r=>r.social===s))errors.push('missing social category: '+s);
  for(const e of [...vertical,...shortcuts])if(!e.valid||!reachable(spawn,e.at)||!reachable(spawn,e.to))errors.push('unreachable connection: '+e.id);
  if((layout.hides??[]).filter(h=>h.capacity>=2).length<12)errors.push('body hides');
  if((layout.playerCover??[]).filter(c=>reachable(spawn,c.at)).length<4)errors.push('player cover');
 }
 return {areas:rows,openings,vertical,shortcuts,errors};
}

if(process.argv[1]?.replace(/\\/g,'/').endsWith('/scripts/map-topology.ts')){
 const stages=process.argv.slice(2);
 for(const stage of stages.length?stages:['ferry','club','test-stage']){
  const {areas,openings,vertical,shortcuts,errors}=measureTopology(readLayout(stage));
  console.log(JSON.stringify({stage,areas:areas.length,openings:openings.length,stairs:vertical.filter(v=>v.valid).length,
   shortcuts:shortcuts.filter(v=>v.valid).length,errors}));
  if(errors.length)process.exitCode=1;
 }
}
