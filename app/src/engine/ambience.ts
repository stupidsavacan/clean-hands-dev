// 2026-12-01 (ROADMAP2 13-02 13-15 13-13 01-12 13-03 13-14 13-05 05-18): looks that every map on the shared engine
// gets from its look data (club-look.json "ambience"), with no per-map code. Hotel and party (frozen) do not use it.
//   contactShadows  a soft dark disc under everyone standing (the club draws no dynamic shadows: rules render)
//   skyline         low blocks with lit windows around the map, past the street, fading into the fog
//   timeOfDay       [[mission seconds, sky, ground, ambient ×, sun ×, background], ...]: light eases between the keys
//   deviceLamps     a small lamp over each device: dim when off, pulsing amber when on, blinking blue when overflowing
//   faces           people's brows follow their state (expressions.ts)
// Cost: one instanced draw for the shadows, one merged mesh for the skyline, one instanced draw for the lamps.
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {EXPRESSION,expressionFor,easeExpression,applyExpression,type Expression} from '../expressions.ts';

export type TimeKey=[number,string,string,number,number,string];
export type AmbienceData={
 contactShadows?:{radius:number;opacity:number};
 skyline?:{seed:number;count:number;near:number;far:number;minH:number;maxH:number;color:string;window:string;ground?:string};
 timeOfDay?:TimeKey[];
 deviceLamps?:boolean;
 faces?:boolean;
};
export type Actor={x:number;y:number;z:number;visible:boolean;lying?:boolean;heading?:number};
export type LampDevice={id:string;x:number;y:number;z:number;on:boolean;fault:boolean};
export type FaceActor={id:string;face?:{morphTargetDictionary?:Record<string,number>;morphTargetInfluences?:number[]};state:string;life:string;suspicion:number;visible:boolean};

/** The light at a mission time: linear between the keys, held before the first and after the last. */
export function lightAt(keys:TimeKey[],seconds:number){
 const k=[...keys].sort((a,b)=>a[0]-b[0]);let i=k.findIndex(x=>x[0]>seconds);
 if(i<0)i=k.length;const a=k[Math.max(0,i-1)],b=k[Math.min(k.length-1,i)],t=b[0]===a[0]?0:(seconds-a[0])/(b[0]-a[0]);
 const c=(x:string,y:string)=>'#'+new T.Color(x).lerp(new T.Color(y),t).getHexString();
 return {sky:c(a[1],b[1]),ground:c(a[2],b[2]),ambient:a[3]+(b[3]-a[3])*t,sun:a[4]+(b[4]-a[4])*t,background:c(a[5],b[5])};
}

/** Blocks around the map (x/z bounds), none inside `near` metres of it. Same seed, same skyline. */
export function skylineBlocks(bounds:{minX:number;maxX:number;minZ:number;maxZ:number},s:NonNullable<AmbienceData['skyline']>){
 let seed=s.seed|0||1;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const cx=(bounds.minX+bounds.maxX)/2,cz=(bounds.minZ+bounds.maxZ)/2,hx=(bounds.maxX-bounds.minX)/2+s.near,hz=(bounds.maxZ-bounds.minZ)/2+s.near;
 const out:{x:number;z:number;w:number;d:number;h:number}[]=[];
 for(let i=0;i<s.count;i++){const a=i/s.count*Math.PI*2+rnd()*.2,r=1+rnd()*(s.far/s.near-1);
  // On the ellipse just outside the map, pushed out by r.
  const x=cx+Math.cos(a)*hx*r,z=cz+Math.sin(a)*hz*r,w=6+rnd()*10,d=6+rnd()*10,h=s.minH+rnd()*(s.maxH-s.minH);
  out.push({x,z,w,d,h});}
 return out;
}

function windowsTexture(base:string,lit:string){const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d')!;g.fillStyle=base;g.fillRect(0,0,64,128);
 let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let y=6;y<124;y+=10)for(let x=5;x<60;x+=9){g.fillStyle=rnd()<.35?lit:'rgba(0,0,0,.25)';g.fillRect(x,y,5,6);}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;return t;}

function discTexture(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d')!,r=g.createRadialGradient(32,32,0,32,32,32);
 r.addColorStop(0,'rgba(0,0,0,1)');r.addColorStop(.55,'rgba(0,0,0,.55)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new T.CanvasTexture(c);}

export class Ambience{
 private shadows?:T.InstancedMesh;private lamps?:T.InstancedMesh;private readonly lampIds:string[]=[];
 private readonly faces=new Map<string,{now:Expression;rest:number}>();
 readonly skyline?:T.Mesh;
 private readonly m=new T.Matrix4();private readonly q=new T.Quaternion();private readonly v=new T.Vector3();private readonly s=new T.Vector3();private readonly col=new T.Color();
 private readonly o:{scene:T.Scene;hemi:T.HemisphereLight;sun:T.DirectionalLight;data:AmbienceData;bounds:{minX:number;maxX:number;minZ:number;maxZ:number};maxActors:number};
 constructor(o:Ambience['o']){
  this.o=o;const d=o.data;
  if(d.contactShadows){const geo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
   const mat=new T.MeshBasicMaterial({map:discTexture(),transparent:true,opacity:d.contactShadows.opacity,depthWrite:false,color:'#000',polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
   this.shadows=new T.InstancedMesh(geo,mat,o.maxActors);this.shadows.name='contact-shadows';this.shadows.renderOrder=1;this.shadows.frustumCulled=false;this.shadows.count=0;o.scene.add(this.shadows);}
  if(d.skyline){const blocks=skylineBlocks(o.bounds,d.skyline);
   const geo=mergeGeometries(blocks.map(b=>{const g=new T.BoxGeometry(b.w,b.h,b.d).translate(b.x,b.h/2-.5,b.z);
    // UVs in metres so the window grid keeps its size on every block.
    const uv=g.attributes.uv,pos=g.attributes.position,nor=g.attributes.normal;for(let i=0;i<uv.count;i++){const nx=Math.abs(nor.getX(i)),u=nx>.5?pos.getZ(i):pos.getX(i);uv.setXY(i,u/6,pos.getY(i)/12);}
    return g;}));
   const tex=windowsTexture(d.skyline.color,d.skyline.window);
   this.skyline=new T.Mesh(geo,new T.MeshStandardMaterial({color:'#ffffff',map:tex,emissive:'#ffffff',emissiveMap:tex,emissiveIntensity:.18,roughness:1}));this.skyline.name='skyline';o.scene.add(this.skyline);
   // The ground the blocks stand on: from just outside the map to past the farthest block (below the map's own ground).
   const b=o.bounds,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,r=Math.max(b.maxX-b.minX,b.maxZ-b.minZ)/2+d.skyline.far+20;
   const apron=new T.Mesh(new T.CircleGeometry(r,48).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:d.skyline.ground??d.skyline.color,roughness:1}));
   apron.name='skyline-ground';apron.position.set(cx,-.06,cz);o.scene.add(apron);}
 }
 /** Device lamps are made once the devices are known (they come with the mission). */
 setDevices(list:LampDevice[]){if(!this.o.data.deviceLamps||this.lamps)return;
  this.lamps=new T.InstancedMesh(new T.SphereGeometry(.045,8,6),new T.MeshBasicMaterial({color:'#ffffff'}),Math.max(1,list.length));this.lamps.name='device-lamps';this.lamps.frustumCulled=false;
  this.lampIds.push(...list.map(x=>x.id));this.o.scene.add(this.lamps);}
 step(seconds:number,now:number,actors:Actor[],devices:LampDevice[],people:FaceActor[],dt:number){
  const d=this.o.data;
  if(d.timeOfDay?.length){const l=lightAt(d.timeOfDay,seconds);this.o.hemi.color.set(l.sky);this.o.hemi.groundColor.set(l.ground);this.o.hemi.intensity=l.ambient;this.o.sun.intensity=l.sun;
   const bg=this.o.scene.background;if(bg instanceof T.Color)bg.set(l.background);if(this.o.scene.fog)(this.o.scene.fog as T.Fog).color.set(l.background);}
  if(this.shadows){let n=0;const r=d.contactShadows!.radius;
   for(const a of actors){if(!a.visible||n>=this.shadows.instanceMatrix.count)continue;
    this.q.setFromAxisAngle(this.v.set(0,1,0),a.heading??0);this.s.set(a.lying?r*1.3:r*2,1,a.lying?r*3.6:r*2);
    this.m.compose(this.v.set(a.x,a.y+.035,a.z),this.q,this.s);this.shadows.setMatrixAt(n++,this.m);}
   this.shadows.count=n;this.shadows.instanceMatrix.needsUpdate=true;}
  if(this.lamps){for(const dv of devices){const i=this.lampIds.indexOf(dv.id);if(i<0)continue;
    this.m.makeTranslation(dv.x,dv.y,dv.z);this.lamps.setMatrixAt(i,this.m);
    const blink=Math.floor(now/250)%2===0,pulse=.55+.45*Math.sin(now/180);
    this.lamps.setColorAt(i,dv.fault?this.col.set(blink?'#5fc4ff':'#1c3a4a'):dv.on?this.col.set('#f2c14e').multiplyScalar(pulse):this.col.set('#3a3d40'));}
   this.lamps.instanceMatrix.needsUpdate=true;if(this.lamps.instanceColor)this.lamps.instanceColor.needsUpdate=true;}
  if(d.faces)for(const p of people){if(!p.face||!p.visible)continue;const w=p.face.morphTargetInfluences,dict=p.face.morphTargetDictionary;if(!w||!dict)continue;
   let f=this.faces.get(p.id);if(!f){f={now:{...EXPRESSION.calm},rest:(w[dict.brow_sharp]??0)-(w[dict.brow_soft]??0)};this.faces.set(p.id,f);}
   f.now=easeExpression(f.now,EXPRESSION[expressionFor(p.state,p.life,p.suspicion)],dt);applyExpression(p.face,f.now,f.rest);}
 }
}
