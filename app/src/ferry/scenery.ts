import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {DUCT_VIEW_LAYER} from '../engine/traversal';
import type {Decor,DecorContext} from '../engine/types';
import {traversalPoints} from '../party/traversal';
import layout from '../data/ferry-layout.json';
import mission from '../data/ferry-mission.json';

// The ship's outside (2026-12-03). The decks inside are the layout; this file draws what the layout does not: the hull
// below the vehicle deck and its sides, the bow ahead of the last rooms, the deck edges between the rooms and the
// hull, windows on the outer walls, the funnel, lifeboats in davits, the bridge front, mast and navigation lights,
// and the sea. Nothing here collides. x runs stern (0) to stem (186), z port (0) to starboard (27).
const L=186,B=27,MID=B/2,PARALLEL=150,DECK=[0,3.5,7,10.5];
const SEA=-6,NAVY='#1e2d47',WHITE='#e6e9ea',STRIPE='#d4762c',GLASS='#22343f';
type Room=(typeof layout.rooms)[number];
const rooms=layout.rooms as Room[];

/** Half the beam at x: a flat transom, the parallel body, then an elliptical bow to the stem. */
export function halfBeam(x:number){
 if(x<=0)return MID-.5;
 if(x<1.5)return MID-.5+x/3;
 if(x<=PARALLEL)return MID;
 const t=Math.min(1,(x-PARALLEL)/(L-PARALLEL));
 return MID*Math.sqrt(Math.max(0,1-t*t));
}
const stations=(from:number,to:number)=>{
 const xs=[from];
 if(from<PARALLEL&&to>PARALLEL)xs.push(PARALLEL);
 for(let x=Math.ceil(Math.max(from,PARALLEL)+.01);x<to;x++)xs.push(x);
 xs.push(to);return xs;
};
/** A solid slice of the hull between two stations, from y0 to y1. */
function hullSlice(from:number,to:number,y0:number,y1:number,grow=0){
 const xs=stations(from,to),shape=new T.Shape();
 shape.moveTo(xs[0],MID-halfBeam(xs[0])-grow);
 for(const x of xs.slice(1))shape.lineTo(x,MID-halfBeam(x)-grow);
 for(const x of [...xs].reverse())shape.lineTo(x,MID+halfBeam(x)+grow);
 shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth:y1-y0,bevelEnabled:false,curveSegments:1});
 g.rotateX(Math.PI/2);g.translate(0,y1,0);return g;
}
const inRoom=(floor:number,x:number,z:number)=>rooms.find(r=>r.floor===floor&&x>r.minX&&x<r.maxX&&z>r.minZ&&z<r.maxZ);

export function decorate({scene,box,group,material}:DecorContext):Decor{
 const solid=(color:string,extra:Partial<T.MeshStandardMaterialParameters>={})=>
  new T.MeshStandardMaterial({color,roughness:.72,metalness:.08,side:T.DoubleSide,...extra});
 const add=(g:T.BufferGeometry,m:T.Material,parent:T.Object3D,name:string)=>{
  const mesh=new T.Mesh(g,m);mesh.name=name;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 };
 // The engine's ground slab is a rectangle; the hull below replaces it as what you see (it still serves picking).
 scene.traverse(o=>{if(o instanceof T.Mesh&&o.name==='NAV_ground'){o.material=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});o.castShadow=false;}});

 // Hull: navy topsides above a red boot-top at the waterline (the sea is 6 m below the vehicle deck, a big ferry's
 // freeboard), the vehicle deck's floor on top.
 add(hullSlice(0,L,SEA-1.4,-.02),solid(NAVY),group(0),'ferry-hull');
 add(hullSlice(0,L,SEA-.12,SEA+.42,.04),solid('#7a2a26'),group(0),'ferry-boot-top');
 // Hull sides of the vehicle deck, in pieces so the walls nearest the camera fade like the rooms' walls.
 const plate=(x1:number,x2:number,y0:number,h:number,color:string,floor:number,inset=.15,thick=.3,fade=true)=>{
  for(const side of [-1,1]){
   const z1=MID+side*Math.max(0,halfBeam(x1)-inset),z2=MID+side*Math.max(0,halfBeam(x2)-inset);
   const len=Math.hypot(x2-x1,z2-z1);
   const m=box('ferry-side',(x1+x2)/2,y0,(z1+z2)/2,len+.02,h,thick,color,group(floor),fade);
   m.rotation.y=-Math.atan2(z2-z1,x2-x1);m.castShadow=false;
  }
 };
 const run=(from:number,to:number,step:number,fn:(a:number,b:number)=>void)=>{for(let x=from;x<to-1e-6;x+=step)fn(x,Math.min(to,x+step));};
 run(0,PARALLEL,10,(a,b)=>plate(a,b,-.02,3.62,WHITE,0));
 run(PARALLEL,L,2,(a,b)=>plate(a,b,-.02,3.62,WHITE,0));
 // the bow flares up to the forecastle deck
 run(PARALLEL,168,2,(a,b)=>plate(a,b,3.5,3.46,WHITE,1));
 // livery: a navy band and an orange stripe sweeping forward and up toward the bow
 run(4,PARALLEL,12,(a,b)=>{plate(a,b,.25,.75,NAVY,0,-.02,.04,false);plate(a,b,1.25,.28,STRIPE,0,-.02,.04,false);});
 run(PARALLEL,180,2,(a,b)=>{const lift=(a-PARALLEL)/30*2.2;plate(a,b,.25+lift,.75,NAVY,0,-.02,.04,false);plate(a,b,1.25+lift,.28,STRIPE,0,-.02,.04,false);});
 // transom and the closed stern ramp
 box('ferry-transom',.15,-.02,MID,.3,3.62,B-1,WHITE,group(0),true).castShadow=false;
 box('ferry-stern-ramp',-.03,.2,MID,.06,3.1,12,'#58616a',group(0)).castShadow=false;
 // bow: solid below the forecastle deck ahead of the last rooms, with a bulwark round the deck
 add(hullSlice(174,L,-.02,3.5),solid(WHITE),group(0),'ferry-bow-lower');
 add(hullSlice(168,L,3.5,6.94),solid(WHITE),group(1),'ferry-bow-upper');
 run(166,L,2,(a,b)=>plate(a,b,6.94,1.05,WHITE,2,.12,.18,false));
 // the stem and the anchors
 for(const side of [-1,1]){
  const x=176,z=MID+side*(halfBeam(x)+.02);
  box('ferry-hawse',x,1.6,z,1.1,1.1,.08,'#2a3036',group(0)).castShadow=false;
 }

 // Deck edges: wherever the hull is wider than the rooms of a deck (and below it is an indoor room or the hull),
 // a plate closes the gap so no hole shows between the rooms and the side.
 const fill:T.BufferGeometry[]=[];
 for(const f of [1,2,3]){
  const cells:boolean[][]=[];
  for(let i=0;i<L*2;i++){cells.push([]);
   for(let k=0;k<B*2;k++){
    const x=i/2+.25,z=k/2+.25,inside=Math.abs(z-MID)<halfBeam(x)-.05;
    const below=f===1?x<168:(inRoom(f-1,x,z)?.indoor??false)||f===2&&x>=PARALLEL&&x<168;
    cells[i].push(inside&&below&&!inRoom(f,x,z));
   }}
  // merge runs along z, then equal runs along x
  const runs=new Map<string,{i0:number;i1:number;k0:number;k1:number}>();
  const open:Record<string,{i0:number;i1:number;k0:number;k1:number}>={};
  for(let i=0;i<cells.length;i++){
   const here:string[]=[];
   for(let k=0;k<B*2;k++){if(!cells[i][k])continue;let e=k;while(e+1<B*2&&cells[i][e+1])e++;here.push(k+':'+e);k=e;}
   for(const key of Object.keys(open))if(!here.includes(key)){runs.set(key+'@'+open[key].i0,open[key]);delete open[key];}
   for(const key of here){if(open[key])open[key].i1=i;else{const [k0,k1]=key.split(':').map(Number);open[key]={i0:i,i1:i,k0,k1};}}
  }
  for(const [key,r] of Object.entries(open))runs.set(key+'@'+r.i0,r);
  for(const r of runs.values()){
   const w=(r.i1-r.i0+1)/2,d=(r.k1-r.k0+1)/2,g=new T.BoxGeometry(w,.14,d);
   g.translate(r.i0/2+w/2,DECK[f]-.08,r.k0/2+d/2);fill.push(g);
  }
  if(fill.length)add(mergeGeometries(fill.splice(0)),solid(f===1?'#c9ced0':'#8d978f'),group(f),'ferry-deck-edge-'+f);
 }

 // Windows on the outer walls: warm where passengers are, cooler for the crew, none on the vehicle deck.
 const panes=new Map<string,T.Matrix4[]>();
 const q=new T.Quaternion();
 for(const w of layout.walls){
  if(!w.id.startsWith('hull-')||w.floor<1)continue;
  const alongX=w.w>=w.d,len=alongX?w.w:w.d;if(len<2.2)continue;
  for(const side of [-1,1]){
   const probe=alongX?{x:w.x,z:w.z+side*(w.d/2+.4)}:{x:w.x+side*(w.w/2+.4),z:w.z};
   const r=inRoom(w.floor,probe.x,probe.z);
   if(r&&!r.indoor)continue;            // the outside is a deck: windows face it from the other side
   const back=alongX?{x:w.x,z:w.z-side*(w.d/2+.4)}:{x:w.x-side*(w.w/2+.4),z:w.z};
   const room=inRoom(w.floor,back.x,back.z);if(!room||!room.indoor)continue;
   const big=w.floor===3,kind=room.social==='work'?(room.id==='bridge'||room.id==='watch'?'dark':'cool'):'warm';
   const pw=big?1.9:1.35,ph=big?1.35:1.05,step=big?2.6:2.3,n=Math.floor((len-.8)/step);
   for(let i=0;i<n;i++){
    const t=-((n-1)*step)/2+i*step;
    const pos=new T.Vector3(alongX?w.x+t:w.x+side*(w.w/2+.03),DECK[w.floor]+1.05+ph/2,alongX?w.z+side*(w.d/2+.03):w.z+t);
    q.setFromAxisAngle(new T.Vector3(0,1,0),alongX?0:Math.PI/2);
    const key=kind+':'+w.floor;if(!panes.has(key))panes.set(key,[]);panes.get(key)!.push(new T.Matrix4().compose(pos,q,new T.Vector3(pw,ph,1)));
   }
  }
 }
 const paneGeometry=new T.PlaneGeometry(1,1);
 for(const [key,list] of panes){
  const [kind,floor]=key.split(':');
  const color=kind==='warm'?'#ffd59c':kind==='cool'?'#b9d0d8':'#4f7480';
  const mesh=new T.InstancedMesh(paneGeometry,new T.MeshBasicMaterial({color,side:T.DoubleSide}),list.length);
  list.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.name='ferry-windows-'+key;mesh.frustumCulled=false;group(Number(floor)).add(mesh);
 }
 // The bridge looks forward through one long band of glass, with the wings to each side.
 box('ferry-bridge-glass',162.06,11.55,MID,.06,1.6,B-1,GLASS,group(3)).castShadow=false;
 for(const side of [0,B])box('ferry-bridge-wing-glass',156,11.55,side+(side?.06:-.06),10,1.6,.06,GLASS,group(3)).castShadow=false;

 // Funnel over the engine casing, in the line's colours, with two exhausts.
 const funnel=new T.Group();funnel.name='ferry-funnel';group(3).add(funnel);
 box('ferry-casing-roof',52,13.8,13.5,12,.2,11,'#8d978f',funnel).castShadow=false;
 box('ferry-funnel',52.4,14,13.5,7.2,7.6,8.6,WHITE,funnel,true);
 box('ferry-funnel-band',52.4,17.2,13.5,7.26,1.3,8.66,NAVY,funnel,true);
 box('ferry-funnel-stripe',52.4,18.7,13.5,7.26,.45,8.66,STRIPE,funnel,true);
 box('ferry-funnel-top',52.4,21.6,13.5,7.3,.7,8.7,'#262b31',funnel,true);
 for(const dz of [-1.6,1.6]){
  const pipe=new T.Mesh(new T.CylinderGeometry(.55,.55,2.2,12),material('#3a3f45'));
  pipe.position.set(53.2,23.2,13.5+dz);funnel.add(pipe);
 }

 // Lifeboats hang outboard of the boat decks in their davits (E1 / E3 are the two at x 111).
 const boatHull=new T.CapsuleGeometry(1.35,6.4,4,12),orange=new T.MeshStandardMaterial({color:'#e8742e',roughness:.6});
 for(const x of [75,93,111,129])for(const side of [-1,1]){
  const z=MID+side*(MID+1.5);
  const boat=new T.Mesh(boatHull,orange);boat.rotation.z=Math.PI/2;boat.scale.set(1,1,.82);boat.position.set(x,11.4,z);boat.name='lifeboat';group(3).add(boat);
  box('lifeboat-canopy',x,11.9,z,5.6,.9,1.9,'#f2f0ea',group(3));
  for(const dx of [-3.4,3.4]){
   box('lifeboat-davit',x+dx,10.5,MID+side*(MID-.35),.22,3.9,.22,'#d9e0e3',group(3));
   box('lifeboat-davit-arm',x+dx,14.2,MID+side*(MID+.6),.2,.2,2.1,'#d9e0e3',group(3));
   box('lifeboat-fall',x+dx,12.1,z,.03,2.1,.03,'#38414a',group(3)).castShadow=false;
  }
 }

 // Mast ahead of the bridge with its radar, masthead light, and the side lights on the bridge wings.
 const mast=new T.Group();mast.position.set(164.5,10.5,MID);group(3).add(mast);
 box('ferry-mast',0,0,0,.35,11.5,.35,WHITE,mast);
 box('ferry-mast-yard',0,8.2,0,.2,.2,6,WHITE,mast);
 const radar=new T.Group();radar.position.set(0,9.6,0);mast.add(radar);
 box('ferry-radar',0,0,0,.25,.22,4.2,'#2b3138',radar);
 const lamp=(color:string)=>new T.MeshBasicMaterial({color});
 box('ferry-masthead-light',0,11.5,0,.3,.3,.3,'#ffffff',mast).material=lamp('#fffbe8');
 box('ferry-port-light',158,12.6,-.3,.35,.35,.35,'#ff3a2c',group(3)).material=lamp('#ff3a2c');
 box('ferry-starboard-light',158,12.6,B+.3,.35,.35,.35,'#3cff7a',group(3)).material=lamp('#3cff7a');
 box('ferry-stern-light',-.2,5.2,MID,.3,.3,.3,'#ffffff',group(1)).material=lamp('#fff4dc');
 // ensign on the stern
 const flag=new T.Group();flag.position.set(1.3,3.5,MID);group(1).add(flag);
 box('ferry-flagstaff',0,0,0,.1,5.4,.1,'#d9e0e3',flag);
 const cloth=box('ferry-flag',-.75,4.3,0,1.5,.95,.03,'#f4f1ea',flag);cloth.castShadow=false;

 // Ducts: a tube you crawl through, with grilles at both openings.
 for(const link of layout.traversals.filter(t=>t.kind==='duct')){
  const points=traversalPoints(link);
  for(let i=1;i<points.length;i++){
   const a=new T.Vector3(points[i-1].x,points[i-1].y+.66,points[i-1].z);
   const b=new T.Vector3(points[i].x,points[i].y+.66,points[i].z);
   const geometry=new T.BoxGeometry(1.34,1.32,a.distanceTo(b));
   // Keep the four side faces so the view can see into the adjoining segment.
   geometry.setDrawRange(0,24);
   const tube=new T.Mesh(geometry,new T.MeshStandardMaterial({color:'#536570',emissive:'#35424b',emissiveIntensity:.75,metalness:.3,roughness:.72,side:T.BackSide}));
   tube.position.copy(a).lerp(b,.5);tube.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),b.sub(a).normalize());tube.name='duct-interior';tube.layers.enable(DUCT_VIEW_LAYER);scene.add(tube);
   for(let j=1;j<=3;j++){
    const rib=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.27,1.25,.035)),new T.LineBasicMaterial({color:'#819098'}));
    rib.position.copy(tube.position).addScaledVector(b,(j-2)*.24);rib.quaternion.copy(tube.quaternion);rib.layers.set(DUCT_VIEW_LAYER);scene.add(rib);
   }
  }
  for(const at of [link.start,link.end]){
   const grate=new T.Group();
   grate.position.set(at.x,at.y,at.z);
   grate.rotation.y=Math.atan2(link.end.x-link.start.x,link.end.z-link.start.z);
   for(let n=-3;n<=3;n++)box('duct-grille',n*.13,.33,0,.044,.65,.055,'#7c929a',grate).castShadow=false;
   group(Math.round(at.y/3.5)).add(grate);
  }
 }

 // Story props sit on the furniture next to their hold-action point.
 const act=(id:string)=>mission.acts.find(a=>a.id===id)!.at;
 const onFurniture=(at:{x:number;y:number;z:number})=>{
  const floor=Math.round(at.y/3.5);let best:{x:number;z:number;top:number}|null=null,dist=1.6;
  for(const b of layout.furniture){
   if((b.floor??0)!==floor)continue;
   const x=Math.max(b.x-b.w/2+.2,Math.min(b.x+b.w/2-.2,at.x)),z=Math.max(b.z-b.d/2+.2,Math.min(b.z+b.d/2-.2,at.z));
   const d=Math.hypot(x-at.x,z-at.z);if(d<dist){dist=d;best={x,z,top:(b.y??DECK[floor])+b.h};}
  }
  return best??{x:at.x+.4,z:at.z,top:at.y};
 };
 for(const [id,actId,w,h,d,color] of [
  ['toast-tray','prepare_toast',.7,.08,.45,'#c9ccc4'],
  ['steam-valve','arm_valve',.5,.5,.24,'#aa6855'],
  ['clinic-cabinet','medical_shelf',.8,.5,.4,'#a6b9b9'],
 ] as const){const at=act(actId),p=onFurniture(at);box(id,p.x,p.top,p.z,w,h,d,color,group(Math.round(at.y/3.5)));}
 const exit=layout.exits.find(e=>e.id==='E2')!;
 box('shore-launch',exit.x,SEA-.2,-2.4,5.2,1.3,2.1,'#ad633d');
 box('shore-door',exit.x,.3,-.03,2.4,2.6,.06,'#46505a',group(0)).castShadow=false;

 // A chandelier hangs in the atrium's well.
 const lantern=new T.Group();lantern.position.set(84,13.9,13.5);group(3).add(lantern);
 box('lantern-wire',0,-2.4,0,.03,2.4,.03,'#687077',lantern).castShadow=false;
 const warm=new T.MeshBasicMaterial({color:'#ffdca2'});
 for(const [r,y] of [[1.6,-2.6],[1.1,-3.1],[.6,-3.5]] as const){
  const ring=new T.Mesh(new T.TorusGeometry(r,.06,6,24),warm);ring.rotation.x=Math.PI/2;ring.position.y=y;lantern.add(ring);
 }

 // Sea, wake and bow wave; stars and a distant coast.
 const sea=new T.Mesh(new T.PlaneGeometry(900,900),new T.ShaderMaterial({
  uniforms:{time:{value:0}},
  vertexShader:'varying vec2 plane; void main(){plane=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'varying vec2 plane; uniform float time; void main(){float a=sin(plane.x*.21+plane.y*.37+time*.9)+.6*sin(plane.y*.53-plane.x*.11-time*.7)+.3*sin(plane.x*.9-time*1.7); float crest=smoothstep(1.1,1.7,a); gl_FragColor=vec4(vec3(.020,.052,.090)+crest*vec3(.030,.058,.082),1.0);}',
 }));
 sea.name='sea';sea.rotation.x=-Math.PI/2;sea.position.set(L/2,SEA,MID);scene.add(sea);
 const foam=(name:string,w:number,d:number,x:number,shader:string)=>{
  const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.ShaderMaterial({uniforms:{time:{value:0}},transparent:true,depthWrite:false,
   vertexShader:'varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:shader}));
  m.name=name;m.rotation.x=-Math.PI/2;m.position.set(x,SEA+.03,MID);scene.add(m);return m;
 };
 // uv.x runs aft (0) to the stern (1); the wake spreads and fades behind the ship
 const wake=foam('ferry-wake',140,60,-70,'varying vec2 uv0; uniform float time; void main(){float along=uv0.x; float spread=.07+.4*(1.0-along); float across=abs(uv0.y-.5); float body=1.0-smoothstep(spread*.6,spread,across); float streak=.5+.5*sin(across*80.0-along*30.0+time*2.0); float a=body*along*along*(.25+.35*streak); gl_FragColor=vec4(vec3(.62,.72,.78),a*.55);}');
 // the plane spans x 174..196; the stem (x 186) is at uv.x .545 and the two wave lines run aft from it
 const bow=foam('ferry-bow-wave',22,40,L-1,'varying vec2 uv0; uniform float time; void main(){float s=.545-uv0.x; float v=abs(uv0.y-.5)-s*.5; float a=(1.0-smoothstep(0.0,.025,abs(v)))*step(0.0,s)*smoothstep(0.0,.3,uv0.x)*(.6+.4*sin(time*3.0+uv0.x*20.0)); gl_FragColor=vec4(vec3(.7,.78,.82),a*.55);}');
 const sky=new Float32Array(220*3);
 for(let i=0;i<220;i++){const a=i*2.39996,e=.08+(i*37%100)/100*.9,r=120;sky.set([Math.cos(a)*r*Math.cos(e),Math.sin(e)*r,Math.sin(a)*r*Math.cos(e)],i*3);}
 const starGeometry=new T.BufferGeometry();starGeometry.setAttribute('position',new T.BufferAttribute(sky,3));
 const stars=new T.Points(starGeometry,new T.PointsMaterial({color:'#aabbce',size:.6,fog:false,sizeAttenuation:true}));
 // the sky moves with the camera so the stars never come closer or fall past the far plane
 stars.frustumCulled=false;stars.matrixAutoUpdate=false;
 stars.onBeforeRender=(_r,_s,camera)=>{stars.position.copy(camera.position);stars.updateMatrix();stars.matrixWorld.copy(stars.matrix);};
 scene.add(stars);
 const shore=new T.BufferGeometry(),lights=new Float32Array(70*3);
 for(let i=0;i<70;i++)lights.set([-50+i*4.4+(i*7%5),SEA+.2+(i*13%11)*.22,-112-(i%7)*1.3],i*3);
 shore.setAttribute('position',new T.BufferAttribute(lights,3));
 scene.add(new T.Points(shore,new T.PointsMaterial({color:'#f1bd7e',size:.9,fog:false})));
 if(scene.fog instanceof T.Fog){scene.fog.near=70;scene.fog.far=148;}

 // Steam bursts from the valve when the C3 accident happens.
 const valve=act('arm_valve');
 const steamGeometry=new T.BufferGeometry(),steamPositions=new Float32Array(42*3);
 steamGeometry.setAttribute('position',new T.BufferAttribute(steamPositions,3));
 const steam=new T.Points(steamGeometry,new T.PointsMaterial({color:'#d6e3e8',size:.28,transparent:true,opacity:.55,depthWrite:false}));
 const valveAt=onFurniture(valve);
 steam.frustumCulled=false;steam.visible=false;steam.position.set(valveAt.x,valveAt.top,valveAt.z);group(0).add(steam);
 let steamAt=-Infinity,wasSteaming=false;
 const aftLights=new Map<T.PointLight,number>();
 return {animated:[lantern,steam,radar,flag,wake,bow,stars],step(seconds,_dt,_dark,_missionSeconds,flags){
   sea.material.uniforms.time.value=seconds;
   (wake.material as T.ShaderMaterial).uniforms.time.value=seconds;(bow.material as T.ShaderMaterial).uniforms.time.value=seconds;
   // the ship rolls a little: the chandelier swings, the radar turns, the ensign flutters
   lantern.rotation.z=Math.sin(seconds*.55)*.05;lantern.rotation.x=Math.sin(seconds*.37)*.03;
   radar.rotation.y=seconds*2.1;
   cloth.rotation.y=Math.sin(seconds*3.1)*.25;
   const steaming=flags?.has('steam_released')===true;
   if(steaming&&!wasSteaming)steamAt=seconds;
   wasSteaming=steaming;
   const age=seconds-steamAt;steam.visible=steaming&&age<6;
   if(steam.visible){
    steam.material.opacity=.55*Math.min(1,(6-age)/2);
    for(let i=0;i<42;i++){
     const t=(age*1.27+i/42)%1,angle=i*2.4;
     steamPositions.set([t*(1.55+.35*Math.cos(angle)),t*(.82+.6*Math.sin(angle)),t*(.75+.35*Math.sin(angle))],i*3);
    }
    steamGeometry.attributes.position.needsUpdate=true;
   }
  },
  blackout(dark,{points}){
   // C6: the breaker darkens the lamps of the aft deck (the top deck between the terrace and the funnel)
   for(const light of points){
    if(light.position.y<12||light.position.x<34||light.position.x>62)continue;
    if(!aftLights.has(light))aftLights.set(light,light.intensity);
    light.intensity=aftLights.get(light)!*(dark?.12:1);
   }
  }};
}
