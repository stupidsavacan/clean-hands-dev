import * as T from 'three';
import {DUCT_VIEW_LAYER} from '../engine/traversal';
import type {Decor,DecorContext} from '../engine/types';
import {traversalPoints} from '../party/traversal';
import layout from '../data/ferry-layout.json';

export function decorate({scene,box,group}:DecorContext):Decor{
 const hull=box('ferry-hull',48,-4.8,12,96,4.65,24,'#d3dbe1');
 hull.castShadow=false;
 box('ferry-waterline',48,-3.9,12,96.15,.7,24.15,'#334965').castShadow=false;
 box('ferry-bridge-roof',75,13.6,12,15,.35,16,'#e9e7dc',group(3));
 box('ferry-funnel',35,13.5,11.5,6,3.8,6,'#9a4a34',group(3));
 box('ferry-funnel-cap',35,16.95,11.5,6.2,.5,6.2,'#273341',group(3));
 const amber=new T.MeshBasicMaterial({color:'#ffdca2'}),blue=new T.MeshBasicMaterial({color:'#6a8894'});
 for(let x=4;x<95;x+=3.2)for(const side of [-.11,24.11]){
  const pane=box('ferry-porthole',x,-1.3,side,.82,.38,.05,'#f9d29b');
  pane.material=x%3<1?blue:amber;pane.castShadow=false;
 }
 for(const [x,z] of [[79,-1],[83,25]]){
  const boat=new T.Mesh(new T.CapsuleGeometry(1.06,4.7,4,10),new T.MeshStandardMaterial({color:'#ed783b',roughness:.65}));
  boat.rotation.z=Math.PI/2;boat.scale.z=.73;boat.position.set(x,10.75,z);group(3).add(boat);
  box('lifeboat-davit',x-2,10.5,z,.18,2,.18,'#d9e0e3',group(3));
  box('lifeboat-davit',x+2,10.5,z,.18,2,.18,'#d9e0e3',group(3));
 }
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
 for(const [id,x,y,z,w,h,d,color] of [
  ['toast-tray',65,3.5,6.45,1,.9,.5,'#a2a79c'],
  ['steam-valve',25,0,6.5,.65,1.15,.24,'#aa6855'],
  ['clinic-cabinet',37,3.5,14.45,.9,1.4,.45,'#a6b9b9'],
  ['shore-launch',92,-1,-1,3,1.1,1.8,'#ad633d'],
 ] as const)box(id,x,y,z,w,h,d,color,group(Math.round(Math.max(0,y)/3.5)));
 const lantern=new T.Group();lantern.position.set(91,6.8,15.5);group(1).add(lantern);
 box('lantern-wire',0,-1,0,.025,1,.025,'#687077',lantern).castShadow=false;
 const shade=box('lantern-shade',0,-1.12,0,.45,.12,.45,'#ffdca2',lantern);shade.material=amber;shade.castShadow=false;
 const sea=new T.Mesh(new T.PlaneGeometry(450,450),new T.ShaderMaterial({
  uniforms:{time:{value:0}},
  vertexShader:'varying vec2 plane; void main(){plane=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'varying vec2 plane; uniform float time; void main(){float a=sin(plane.x*.46+plane.y*.83+time*1.3)+.65*sin(plane.y*1.23-plane.x*.18-time); float crest=smoothstep(1.0,1.62,a); gl_FragColor=vec4(vec3(.023,.060,.10)+crest*vec3(.027,.054,.078),1.0);}',
 }));
 sea.name='sea';sea.rotation.x=-Math.PI/2;sea.position.set(48,-3,12);scene.add(sea);
 const sky=new Float32Array(180*3);
 for(let i=0;i<180;i++){const a=i*2.39996,r=170,h=13+(i*67%113);sky.set([48+Math.cos(a)*r,h,12+Math.sin(a)*r],i*3);}
 const stars=new T.BufferGeometry();stars.setAttribute('position',new T.BufferAttribute(sky,3));
 scene.add(new T.Points(stars,new T.PointsMaterial({color:'#aabbce',size:.7,fog:false,sizeAttenuation:true})));
 const shore=new T.BufferGeometry(),lights=new Float32Array(45*3);
 for(let i=0;i<45;i++)lights.set([i*4-44,.15+(i*13%11)*.23,-110-(i%7)*1.1],i*3);
 shore.setAttribute('position',new T.BufferAttribute(lights,3));
 scene.add(new T.Points(shore,new T.PointsMaterial({color:'#f1bd7e',size:.95,fog:false})));
 if(scene.fog instanceof T.Fog){scene.fog.near=55;scene.fog.far=180;}
 const steamGeometry=new T.BufferGeometry(),steamPositions=new Float32Array(42*3);
 steamGeometry.setAttribute('position',new T.BufferAttribute(steamPositions,3));
 const steam=new T.Points(steamGeometry,new T.PointsMaterial({color:'#d6e3e8',size:.28,transparent:true,opacity:.55,depthWrite:false}));
 steam.frustumCulled=false;steam.visible=false;steam.position.set(25.25,1.05,6.84);group(0).add(steam);
 let steamAt=-Infinity,wasSteaming=false;
 const aftLights=new Map<T.PointLight,number>();
 return {animated:[lantern,steam],step(seconds,_dt,_dark,_missionSeconds,flags){
   sea.material.uniforms.time.value=seconds;lantern.rotation.z=Math.sin(seconds*.9)*.055;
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
   for(const light of points){
    if(light.position.y<12||light.position.x>28)continue;
    if(!aftLights.has(light))aftLights.set(light,light.intensity);
    light.intensity=aftLights.get(light)!*(dark?.12:1);
   }
  }};
}
