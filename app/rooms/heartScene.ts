import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {CameraRig, type Insets} from '../camera-rig';
import {beatAt, soundTimes, type BeatState} from './beat';
import type {OrganScene, SceneEvents, SceneOptions} from './stage';
import {buildCells, buildWall, type Micro} from './heartMicro';

// The heart room's 3D view (no React). One mesh per part in heart space (scripts/build-heart.mjs: decimetres, y up,
// z front). Everything that belongs to the heart moves through one smooth deformation field (`beat` below), so walls,
// valves, vessels and blood stay together while it beats. Going deeper never loads anything: it changes how each
// part is drawn (solid, glassy, gone) and where the cut is.

export type PartId='right-ventricle'|'left-ventricle'|'right-atrium'|'left-atrium'|'tricuspid-valve'|'mitral-valve'|'pulmonary-valve'|'aortic-valve'|'papillary-muscles'|'coronary-arteries'|'cardiac-veins'|'aorta'|'pulmonary-artery'|'pulmonary-veins'|'superior-vena-cava'|'inferior-vena-cava';
export type WireId='sinus-node'|'av-node'|'his-bundle'|'purkinje';
export type LayerId='epicardium'|'myocardium'|'endocardium'|'muscle-cell'|'cell-junction'|'capillary';
export type Tappable=PartId|WireId|LayerId;

/** The levels you dig through, outside to in. */
export const DEPTHS=['surface','vessels','chambers','valves','wiring','wall','cells'] as const;
export type Depth=typeof DEPTHS[number];

interface HeartData {apex:number[];annulus:{tricuspid:number[];mitral:number[]};
 cavities:Record<'lv'|'rv'|'ra'|'la',{center:number[];box:number[][]}>;groups:Record<string,{center:number[];box:number[][]}>;
 wiring:{sa:number[];av:number[];atria:number[][][];his:number[][];bundles:number[][][];purkinje:number[][][]}}

const v3=(a:number[])=>new T.Vector3(a[0],a[1],a[2]);
const OXY='#d8402f',DEOXY='#4a6fc4';
export const PART_COLOR:Record<PartId,string>={
 'right-ventricle':'#a63d33','left-ventricle':'#a8342c','right-atrium':'#954544','left-atrium':'#9a403e',
 'tricuspid-valve':'#efe0c2','mitral-valve':'#efe0c2','pulmonary-valve':'#efe0c2','aortic-valve':'#efe0c2','papillary-muscles':'#bd5f49',
 'coronary-arteries':'#e0372a','cardiac-veins':'#5b7fc7','aorta':'#c8463b','pulmonary-artery':'#5f7fc0','pulmonary-veins':'#cc5a4c',
 'superior-vena-cava':'#5674b5','inferior-vena-cava':'#5674b5',
};
const WALLS:PartId[]=['right-ventricle','left-ventricle','right-atrium','left-atrium'];
const VALVES:PartId[]=['tricuspid-valve','mitral-valve','pulmonary-valve','aortic-valve'];
const GREAT:PartId[]=['aorta','pulmonary-artery','pulmonary-veins','superior-vena-cava','inferior-vena-cava'];
const ALL:PartId[]=[...WALLS,...VALVES,'papillary-muscles','coronary-arteries','cardiac-veins',...GREAT];

/** How a part is drawn: 1 = solid, 0 = gone, between = glass. */
type Look=Partial<Record<PartId,number>>;
const look=(def:number,over:Look={}):Record<PartId,number>=>Object.fromEntries(ALL.map(p=>[p,over[p]??def])) as Record<PartId,number>;
const walls=(v:number)=>Object.fromEntries(WALLS.map(p=>[p,v])) as Look;
const great=(v:number)=>Object.fromEntries(GREAT.map(p=>[p,v])) as Look;
/** `cut` = how far the four-chamber cut has come through (0 = whole, 1 = through the middle of the heart). */
const VIEWS:Record<Depth,{look:Record<PartId,number>;cut:number}>={
 surface:{look:look(1),cut:0},
 vessels:{look:look(1,{...walls(.16),...great(.16),...Object.fromEntries([...VALVES,'papillary-muscles'].map(p=>[p,0]))}),cut:0},
 chambers:{look:look(1),cut:1},
 valves:{look:look(1,{...walls(.1),...great(.1),'coronary-arteries':0,'cardiac-veins':0}),cut:0},
 wiring:{look:look(.06,{...Object.fromEntries(VALVES.map(p=>[p,.0])),'coronary-arteries':0,'cardiac-veins':0,'papillary-muscles':0}),cut:0},
 wall:{look:look(0),cut:1},cells:{look:look(0),cut:1},
};

// ---------- the beat: one deformation field, in GLSL and (for blood, labels and camera) in TypeScript ----------
const BEAT_GLSL=`
uniform vec3 hBase,hAxis,hRa,hLa;uniform float hLen,uV,uA;
vec3 beat(vec3 p){
 vec3 q=p;float t=dot(p-hBase,hAxis)/hLen;
 float w=smoothstep(-.12,.38,t)*(1.-smoothstep(1.25,1.9,t));
 vec3 on=hBase+hAxis*t*hLen,r=p-on;
 float a=.1*uV*w*clamp(t,0.,1.);
 r=r*cos(a)+cross(hAxis,r)*sin(a);
 q=on+r*(1.-.17*uV*w);
 q+=hAxis*hLen*.11*uV*(1.-smoothstep(.1,.95,t))*smoothstep(-1.1,-.05,t);
 float ra=exp(-dot(p-hRa,p-hRa)/.10)*(1.-w),la=exp(-dot(p-hLa,p-hLa)/.10)*(1.-w);
 q+=(hRa-p)*.17*(uA-.35*uV)*ra+(hLa-p)*.17*(uA-.35*uV)*la;
 return q;
}
`;
/** Valve leaflets, moved before the beat is applied. The two inflow valves (kind 1) hang into the ventricle: their free
 *  edges swing together when closed and apart when open, while the cords stay tied to the muscle. The two outflow valves
 *  (kind 2) are three pockets whose free edges fold back against the vessel wall when open. */
const VALVE_GLSL=`
uniform vec3 vC,vAx;uniform float vR,vKind,uIn,uOut;
vec3 valve(vec3 p){
 float h=dot(p-vC,vAx);vec3 on=vC+vAx*h,r=p-on;float l=max(length(r),1e-4);
 if(vKind<1.5){float w=smoothstep(.0,.13,h)*(1.-smoothstep(.2,.42,h));return on+r*(1.+w*mix(-.42,.12,uIn));}
 float w=smoothstep(-.05,.05,h);return on+r/l*mix(l,max(l,vR*.86),uOut*w);
}
`;
interface Field {base:T.Vector3;axis:T.Vector3;len:number;ra:T.Vector3;la:T.Vector3}
const ss=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const _r=new T.Vector3(),_on=new T.Vector3(),_c=new T.Vector3();
function beatPoint(p:T.Vector3,f:Field,uV:number,uA:number,out:T.Vector3){
 const t=_r.copy(p).sub(f.base).dot(f.axis)/f.len,w=ss(-.12,.38,t)*(1-ss(1.25,1.9,t));
 _on.copy(f.base).addScaledVector(f.axis,t*f.len);_r.copy(p).sub(_on);
 const a=.1*uV*w*Math.min(1,Math.max(0,t));_c.copy(f.axis).cross(_r);
 _r.multiplyScalar(Math.cos(a)).addScaledVector(_c,Math.sin(a));
 out.copy(_on).addScaledVector(_r,1-.17*uV*w).addScaledVector(f.axis,f.len*.11*uV*(1-ss(.1,.95,t))*ss(-1.1,-.05,t));
 for(const c of [f.ra,f.la]){_c.copy(c).sub(p);out.addScaledVector(_c,.17*(uA-.35*uV)*Math.exp(-_c.lengthSq()/.1)*(1-w));}
 return out;
}

interface PartMesh {id:PartId;solid:T.Mesh;glass:T.Mesh;alpha:number;target:number;glow:number;glowTarget:number;center:T.Vector3}



/** Blood path: points through the heart and the share of the way where each valve sits. */
interface Stream {curve:T.CatmullRomCurve3;inflow:number;outflow:number;oxy:boolean}
const CELLS=260;

const HEART_BOUNDS=new T.Box3(new T.Vector3(-.6,-.6,-.6),new T.Vector3(.6,.8,.6));
export class HeartScene implements OrganScene {
 private renderer:T.WebGLRenderer;private scene=new T.Scene();private heart=new T.Group();private camera=new T.PerspectiveCamera(32,1,.01,40);
 private rig:CameraRig;private parts=new Map<PartId,PartMesh>();private observer:ResizeObserver;private raf=0;private last=0;private disposed=false;
 private data!:HeartData;private field!:Field;private cutNormal=new T.Vector3(0,0,1);private cutRange:[number,number]=[1,0];
 private uniforms={hBase:{value:new T.Vector3()},hAxis:{value:new T.Vector3(0,-1,0)},hRa:{value:new T.Vector3()},hLa:{value:new T.Vector3()},hLen:{value:1},uV:{value:0},uA:{value:0},uIn:{value:1},uOut:{value:0},uCutN:{value:new T.Vector3(0,0,1)},uCut:{value:10}};
 private clock=0;private beatDone:[boolean,boolean]=[false,false];private rate=68;private rateTarget=68;private playing=true;private reduced=false;
 private depth:Depth='surface';private cut=0;private cutTarget=0;private cutManual:number|null=null;
 private streams:Stream[]=[];private cells:{s:number;k:number;ang:number;rad:number;spin:number;speed:number}[]=[];private blood!:T.InstancedMesh;private bloodAlpha=0;private bloodTarget=0;
 private wires!:{group:T.Group;mats:T.ShaderMaterial[];hits:T.Mesh[];alpha:number};
 private micro=new Map<'wall'|'cells',Micro>();private stage:'heart'|'wall'|'cells'='heart';private fade=0;private next:Depth|null=null;private veil:HTMLElement;
 private focusId:Tappable|null=null;private insets:Insets={left:0,right:0,bottom:0};private ready=false;private readonly dpr:number;

 constructor(private host:HTMLElement,private events:SceneEvents,opts:SceneOptions){
  this.reduced=opts.reduced;this.dpr=Math.min(window.devicePixelRatio||1,opts.dpr);
  const r=this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  r.setPixelRatio(this.dpr);r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=.92;
  host.appendChild(r.domElement);r.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none';
  this.veil=document.createElement('div');this.veil.className='hr-veil';host.appendChild(this.veil);
  r.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!this.disposed)events.onError('context');});
  const pmrem=new T.PMREMGenerator(r),room=new RoomEnvironment();this.scene.environment=pmrem.fromScene(room,.04).texture;room.dispose();pmrem.dispose();
  this.scene.add(new T.HemisphereLight(0xffffff,0x3a2426,.75));
  const key=new T.DirectionalLight(0xfff1e6,2.5);key.position.set(-2,3,3.4);this.scene.add(key);
  const rim=new T.DirectionalLight(0xffb9a8,1.5);rim.position.set(2.4,1.2,-3);this.scene.add(rim);
  this.scene.add(this.heart);
  this.rig=new CameraRig(this.camera,r.domElement,{onTap:(x,y)=>this.tap(x,y),onDoubleTap:()=>this.frame(),onTwoFingerDoubleTap:()=>this.frame()});
  this.rig.setBounds(HEART_BOUNDS);this.rig.momentum=!this.reduced;
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
  document.addEventListener('visibilitychange',this.visibility);
  void this.load();
 }

 // ---------- loading ----------
 private async load(){
  try{
   const [gltf,data]=await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('atlas/male/rooms/heart.glb'),
    fetch('atlas/male/rooms/heart.json').then(r=>{if(!r.ok)throw new Error('heart.json');return r.json() as Promise<HeartData>;}),
   ]);
   if(this.disposed)return;
   this.data=data;this.setupField();
   gltf.scene.updateMatrixWorld(true);
   gltf.scene.traverse(o=>{
    const m=o as T.Mesh;if(!m.isMesh)return;
    const id=(m.name in PART_COLOR?m.name:m.parent?.name) as PartId;if(!(id in PART_COLOR))return;
    this.addPart(id,plain(m.geometry,m.matrixWorld));
   });
   this.buildBlood();this.buildWires();
   this.micro.set('wall',buildWall());this.micro.set('cells',buildCells());
   for(const m of this.micro.values()){m.group.visible=false;this.scene.add(m.group);}
   this.apply(true);this.frame(0,true);this.ready=true;this.last=performance.now();
   this.raf=requestAnimationFrame(this.loop);this.events.onReady();
   if(!this.reduced)this.frame(1400);
  }catch(e){if(!this.disposed)this.events.onError(String((e as Error)?.message??e));}
 }
 private setupField(){
  const d=this.data,base=v3(d.annulus.tricuspid).lerp(v3(d.annulus.mitral),.5),apex=v3(d.apex),axis=apex.clone().sub(base);
  this.field={base,axis:axis.clone().normalize(),len:axis.length(),ra:v3(d.cavities.ra.center),la:v3(d.cavities.la.center)};
  const u=this.uniforms;u.hBase.value.copy(base);u.hAxis.value.copy(this.field.axis);u.hLen.value=this.field.len;u.hRa.value.copy(this.field.ra);u.hLa.value.copy(this.field.la);
  // The classic four-chamber plane: it holds the heart's long axis and runs through both ventricles.
  const across=v3(d.cavities.lv.center).sub(v3(d.cavities.rv.center)).add(v3(d.cavities.la.center).sub(v3(d.cavities.ra.center)));
  const n=this.field.axis.clone().cross(across).normalize();if(n.z<0)n.negate();this.cutNormal.copy(n);u.uCutN.value.copy(n);
  const mid=['lv','rv','ra','la'].reduce((s,k)=>s+v3(d.cavities[k as 'lv'].center).dot(n),0)/4;
  let front=-9;for(const id of WALLS){const b=d.groups[id].box;for(let i=0;i<8;i++)front=Math.max(front,new T.Vector3(b[i&1][0],b[i>>1&1][1],b[i>>2&1][2]).dot(n));}
  this.cutRange=[front,mid-.02];
 }

 private patch(m:T.Material,frag:(s:string)=>string,extra:Record<string,T.IUniform>={},valve=false){
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,this.uniforms,extra);
   s.vertexShader='varying vec3 vRest;\n'+BEAT_GLSL+(valve?VALVE_GLSL:'')+s.vertexShader.replace('#include <begin_vertex>',`vRest=position;vec3 transformed=beat(${valve?'valve(position)':'position'});`);
   s.fragmentShader='varying vec3 vRest;uniform vec3 uCutN;uniform float uCut;\n'+frag(s.fragmentShader);
  };
 }
 private addPart(id:PartId,geometry:T.BufferGeometry){
  const color=new T.Color(PART_COLOR[id]),glow={value:0},alpha={value:1};
  const vessel=GREAT.includes(id),thin=VALVES.includes(id),motion=thin?this.valveUniforms(id):{};
  const solidMat=new T.MeshStandardMaterial({color,roughness:thin?.42:.46,metalness:.02,side:T.DoubleSide,envMapIntensity:.8});
  // Looking through the cut into a closed wall shows its back faces: painting them flat makes the wall look solid.
  const cutColor=new T.Color(color).lerp(new T.Color('#ffb9a0'),.38);
  this.patch(solidMat,f=>'uniform float uGlow;uniform vec3 uFlesh;\n'+f
   .replace('#include <clipping_planes_fragment>','if(dot(vRest,uCutN)>uCut'+(thin||id==='papillary-muscles'?'+.16':'')+')discard;'+(id==='inferior-vena-cava'?'if(vRest.y<-.72)discard;':''))
   .replace('#include <opaque_fragment>',(thin||vessel?'':'if(!gl_FrontFacing)outgoingLight=uFlesh*(.82+.18*smoothstep(-.6,.6,vRest.y));\n')
    +'float rimG=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.5);outgoingLight+=vec3(.30,.13,.10)*rimG*.45;outgoingLight=mix(outgoingLight,outgoingLight*vec3(.25,.75,.8)+vec3(.0,.20,.24)+vec3(.2,.7,.75)*rimG,uGlow*.62);\n#include <opaque_fragment>'),
   {uGlow:glow,uFlesh:{value:cutColor},...motion},thin);
  const glassMat=new T.MeshBasicMaterial({color:color.clone().lerp(new T.Color('#ffd2c4'),.35),transparent:true,depthWrite:false,side:T.FrontSide});
  this.patch(glassMat,f=>'uniform float uGlass,uGlow;varying vec3 vN2,vV2;\n'+f
   .replace('#include <clipping_planes_fragment>',(vessel?'':'if(dot(vRest,uCutN)>uCut)discard;')+(id==='inferior-vena-cava'?'if(vRest.y<-.72)discard;':''))
   .replace('#include <opaque_fragment>','float fr=pow(1.-clamp(abs(dot(normalize(vN2),normalize(vV2))),0.,1.),2.2);diffuseColor.a=clamp(uGlass*(.35+3.2*fr)+uGlow*(.12+.5*fr),0.,.85);outgoingLight=mix(outgoingLight,vec3(.45,.92,.98),uGlow*.7);\n#include <opaque_fragment>'),{uGlass:alpha,uGlow:glow,...motion},thin);
  const wrap=glassMat.onBeforeCompile;glassMat.onBeforeCompile=(s,r)=>{wrap(s,r);
   s.vertexShader='varying vec3 vN2,vV2;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvN2=normalMatrix*normal;vV2=-mvPosition.xyz;');};
  solidMat.customProgramCacheKey=()=>`hs-${thin?'t':vessel?'v':'w'}-${id==='inferior-vena-cava'}-${id==='papillary-muscles'}`;
  glassMat.customProgramCacheKey=()=>`hg-${id==='inferior-vena-cava'}-${thin}-${vessel}`;
  const solid=new T.Mesh(geometry,solidMat),glass=new T.Mesh(geometry,glassMat);
  solid.frustumCulled=glass.frustumCulled=false;glass.renderOrder=4;solid.userData.id=id;
  this.heart.add(solid,glass);
  const pm:PartMesh={id,solid,glass,alpha:1,target:1,glow:0,glowTarget:0,center:v3(this.data.groups[id].center)};
  solid.userData.sync=()=>{glow.value=pm.glow;alpha.value=pm.alpha;solid.visible=pm.alpha>.97;glass.visible=pm.alpha>.004&&!solid.visible;};
  this.parts.set(id,pm);
 }

 private valveUniforms(id:PartId):Record<string,T.IUniform>{
  const d=this.data,box=d.groups[id].box,c=v3(d.groups[id].center),av=id==='mitral-valve'||id==='tricuspid-valve';
  if(av){const a=v3(id==='mitral-valve'?d.annulus.mitral:d.annulus.tricuspid);return {vC:{value:a},vAx:{value:c.sub(a).normalize()},vR:{value:.18},vKind:{value:1}};}
  // Outflow: from the ventricle towards the vessel it feeds.
  const up=id==='aortic-valve'?new T.Vector3(-.35,.9,.05):new T.Vector3(.12,.93,-.35);
  const size=new T.Vector3(...box[1] as [number,number,number]).sub(v3(box[0]));
  return {vC:{value:c},vAx:{value:up.normalize()},vR:{value:(size.x+size.z)/4},vKind:{value:2}};
 }

 // ---------- blood ----------
 private buildBlood(){
  const d=this.data,c=(k:'lv'|'rv'|'ra'|'la')=>v3(d.cavities[k].center),g=(id:PartId)=>v3(d.groups[id].center),bx=(id:PartId)=>d.groups[id].box;
  const apex=v3(d.apex),tri=v3(d.annulus.tricuspid),mit=v3(d.annulus.mitral),aov=g('aortic-valve'),pv=g('pulmonary-valve');
  const lowR=c('rv').lerp(apex,.55),lowL=c('lv').lerp(apex,.6);
  const svc=bx('superior-vena-cava'),ivc=bx('inferior-vena-cava'),pa=bx('pulmonary-artery'),ao=bx('aorta'),mid=(b:number[][],i:number)=>(b[0][i]+b[1][i])/2;
  const stream=(pts:T.Vector3[],inn:T.Vector3,out:T.Vector3,oxy:boolean):Stream=>{
   const curve=new T.CatmullRomCurve3(pts,false,'centripetal');curve.arcLengthDivisions=240;
   const at=(q:T.Vector3,from=0)=>{let best=from,dd=9;for(let i=Math.round(from*200);i<=200;i++){const e=curve.getPointAt(i/200).distanceTo(q);if(e<dd){dd=e;best=i/200;}}return best;};
   const inflow=at(inn);return {curve,inflow,outflow:at(out,inflow+.05),oxy};
  };
  const trunkTop=new T.Vector3(.05,.56,.12);
  const right=[...[new T.Vector3(mid(svc,0),svc[1][1],mid(svc,2)),new T.Vector3(mid(ivc,0),-.7,mid(ivc,2))].flatMap(start=>[-1,1].map(side=>
   stream([start,start.clone().lerp(c('ra'),.6),c('ra'),tri,lowR,c('rv').lerp(pv,.45).add(new T.Vector3(.06,.02,.08)),pv,trunkTop,new T.Vector3(side<0?-.3:.3,.5,-.2),new T.Vector3(side<0?pa[0][0]:pa[1][0],.32,-.4)],tri,pv,false)))];
  const left=[[-.56,.12,-.42],[-.5,-.12,-.5],[.56,.28,-.32],[.52,-.05,-.45]].map(p=>
   stream([v3(p),v3(p).lerp(c('la'),.6),c('la'),mit,lowL,c('lv').lerp(aov,.5),aov,new T.Vector3(-.1,.42,-.02),new T.Vector3(-.06,.72,-.1),new T.Vector3(.02,.78,-.32),new T.Vector3(.05,.56,-.6)],mit,aov,true));
  this.streams=[...right,...left];
  // A red cell: a disc, thinner in the middle.
  const geo=new T.SphereGeometry(.0155,14,10),p=geo.getAttribute('position');
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(x,z)/.0155;p.setY(i,y*(.3+.22*Math.min(1,r*1.2)));}geo.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({roughness:.35,transparent:true,envMapIntensity:.7});
  this.blood=new T.InstancedMesh(geo,mat,CELLS);this.blood.frustumCulled=false;this.blood.renderOrder=2;this.blood.visible=false;
  // A fixed pseudo-random spread, so every visit looks the same.
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  this.cells=Array.from({length:CELLS},(_,i)=>({s:rnd(),k:i%this.streams.length,ang:rnd()*6.28,rad:Math.sqrt(rnd()),spin:rnd()*6.28,speed:.85+rnd()*.3}));
  const col=new T.Color();this.cells.forEach((q,i)=>this.blood.setColorAt(i,col.set(this.streams[q.k].oxy?OXY:DEOXY)));
  this.heart.add(this.blood);
 }
 private flow(dt:number,b:BeatState){
  const m=new T.Matrix4(),pos=new T.Vector3(),tan=new T.Vector3(),n=new T.Vector3(),bi=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),sc=new T.Vector3(),beatK=this.rate/68;
  this.cells.forEach((c,i)=>{
   const st=this.streams[c.k];
   // Veins fill steadily; blood waits behind each valve until it opens, then goes through in a rush.
   const s=c.s,nearIn=s>st.inflow-.09&&s<=st.inflow,nearOut=s>st.outflow-.12&&s<=st.outflow;
   let v=.085;
   if(nearIn)v=.42*b.inflow*(.55+.9*b.atria);else if(s>st.inflow&&s<=st.outflow-.12)v=.1*b.inflow+.34*b.ventricles;else if(nearOut)v=.75*b.outflow;else if(s>st.outflow)v=.09+.34*b.outflow;
   if(this.playing)c.s=(s+v*c.speed*dt*beatK)%1;
   st.curve.getPointAt(Math.min(.999,c.s),pos);st.curve.getTangentAt(Math.min(.999,c.s),tan);
   n.set(0,1,0).cross(tan).normalize();bi.copy(tan).cross(n);
   // Wide in the chambers, narrow through valves and vessels.
   const near=Math.min(Math.abs(c.s-st.inflow),Math.abs(c.s-st.outflow)),chamber=c.s<st.outflow&&c.s>st.inflow*.45,w=(chamber?.045+.085*ss(.02,.1,near):.05)*c.rad;
   pos.addScaledVector(n,Math.cos(c.ang)*w).addScaledVector(bi,Math.sin(c.ang)*w);
   beatPoint(pos,this.field,this.uniforms.uV.value,this.uniforms.uA.value,pos);
   const life=ss(0,.05,c.s)*(1-ss(.94,1,c.s));
   q.setFromEuler(e.set(c.spin+c.s*9,c.spin*2+c.s*6,c.ang));
   this.blood.setMatrixAt(i,m.compose(pos,q,sc.setScalar(Math.max(.001,life))));
  });
  this.blood.instanceMatrix.needsUpdate=true;
 }

 // ---------- electrical system ----------
 private buildWires(){
  const w=this.data.wiring,group=new T.Group(),mats:T.ShaderMaterial[]=[],hits:T.Mesh[]=[];
  const mat=(t0:number,t1:number)=>{
   const m=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
    uniforms:{...this.uniforms,uT:{value:0},uSpan:{value:new T.Vector2(t0,t1)},uAlpha:{value:0},uPick:{value:0}},
    vertexShader:BEAT_GLSL+'varying float vU;void main(){vU=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(beat(position),1.);}',
    // A bright head runs along the fibre, leaving a glow that fades.
    fragmentShader:'uniform float uT,uAlpha,uPick;uniform vec2 uSpan;varying float vU;void main(){float at=mix(uSpan.x,uSpan.y,vU),d=uT-at;float on=d<0.?0.:exp(-d*9.);vec3 c=mix(vec3(.95,.72,.25),vec3(1.,.97,.8),on);gl_FragColor=vec4(mix(c,vec3(.35,.92,1.),uPick*.8),uAlpha*(.42+1.1*on+.45*uPick));}'});
   mats.push(m);return m;
  };
  const tube=(pts:number[][],t0:number,t1:number,r:number,id:WireId)=>{
   const curve=new T.CatmullRomCurve3(pts.map(v3),false,'centripetal'),m=new T.Mesh(new T.TubeGeometry(curve,36,r*1.35,8),mat(t0,t1));
   m.userData.id=id;m.renderOrder=8;m.frustumCulled=false;group.add(m);
   const hit=new T.Mesh(new T.TubeGeometry(curve,14,.035,5));hit.visible=false;hit.userData.id=id;group.add(hit);hits.push(hit);
  };
  const node=(p:number[],t0:number,r:number,id:WireId)=>{
   const g=new T.SphereGeometry(r,20,14);const uv=g.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setX(i,0);g.translate(p[0],p[1],p[2]);
   const m=new T.Mesh(g,mat(t0,t0+.01));m.userData.id=id;m.renderOrder=9;m.frustumCulled=false;group.add(m);
   const hit=new T.Mesh(new T.SphereGeometry(.075,10,8));hit.position.set(p[0],p[1],p[2]);hit.visible=false;hit.userData.id=id;group.add(hit);hits.push(hit);
  };
  node(w.sa,0,.026,'sinus-node');node(w.av,.3,.021,'av-node');
  for(const l of w.atria)tube(l,.02,.3,.0045,'sinus-node');
  tube(w.his,.55,.62,.0085,'his-bundle');for(const l of w.bundles)tube(l,.62,.78,.0075,'his-bundle');
  for(const l of w.purkinje)tube(l,.78,1,.0042,'purkinje');
  group.visible=false;this.heart.add(group);this.wires={group,mats,hits,alpha:0};
 }

 // ---------- public controls ----------
 setLevel(id:string,instant=false){this.setDepth(id as Depth,instant);}
 setFlow(on:boolean){this.setBlood(on);}
 setStep(){/* the heart shows its steps by lighting parts */}
 setControl(name:string,v:number){if(name==='rate')this.setRate(v);}
 setDepth(d:Depth,instant=false){
  if(d===this.depth&&!this.next)return;
  const stage=d==='wall'||d==='cells'?d:'heart';
  this.cutManual=null;
  if(!this.ready){this.depth=d;return;}
  // Crossing into (or out of) the microscope: a short dip to dark hides the change of world.
  if(stage!==this.stage&&!instant&&!this.reduced){this.next=d;this.fade=Math.max(this.fade,.001);return;}
  this.enter(d);
 }
 private enter(d:Depth){
  this.depth=d;const stage=d==='wall'||d==='cells'?d:'heart',changed=stage!==this.stage;this.stage=stage;this.focusId=null;
  this.heart.visible=stage==='heart';for(const [k,m] of this.micro)m.group.visible=k===stage;
  this.apply(changed);if(changed)this.frame(0,true);this.frame(this.reduced?0:900);
 }
 /** 0 = whole heart, 1 = cut through the middle; null = the depth's own cut. */
 setCut(v:number|null){this.cutManual=v;this.apply(false);}
 setBlood(on:boolean){this.bloodTarget=on?1:0;this.apply(false);}
 setRate(bpm:number){this.rateTarget=bpm;}
 setPlaying(on:boolean){this.playing=on;}
 setReduced(on:boolean){this.reduced=on;this.rig.momentum=!on;}
 /** The panel often changes height just after a level or part is opened: the framing then in progress is redone for the
  *  space that is really free. Later changes leave the player's own view alone. */
 setInsets(i:Insets){
  const moved=Math.abs(i.bottom-this.insets.bottom)>3||i.left!==this.insets.left||i.right!==this.insets.right;this.insets=i;this.rig.setInsets(i);
  if(moved&&this.ready&&performance.now()-this.framedAt<900)this.reframe?.();
 }
 private framedAt=0;private reframe:(()=>void)|null=null;
 /** Lights a part and, unless told not to, turns to it. */
 focus(part:string|null,move=true){
  const id=part as Tappable|null;this.focusId=id;if(move){this.framedAt=performance.now();this.reframe=id&&this.stage==='heart'&&this.parts.has(id as PartId)?()=>this.lookAt(id as PartId):()=>this.frame(500);}
  for(const p of this.parts.values())p.glowTarget=p.id===id?1:0;
  for(const m of this.wires?.group.children??[]){const u=((m as T.Mesh).material as T.ShaderMaterial).uniforms;if(u?.uPick)u.uPick.value=m.userData.id===id?1:0;}
  for(const m of this.micro.values())m.focus(id);
  if(id&&move){
   if(this.parts.has(id as PartId))this.lookAt(id as PartId);
  }
 }
 private lookAt(id:PartId){
  const b=new T.Box3(v3(this.data.groups[id].box[0]),v3(this.data.groups[id].box[1])).expandByScalar(.16);const f=this.rig.fit(b,this.rig.pose.yaw,this.rig.pose.pitch,1.25);f.target.lerp(new T.Vector3(),.25);this.rig.flyTo(f,this.reduced?0:600);
 }
 /** Home framing for the current depth. `far` starts from further away, for the entrance. */
 frame(ms=700,far=false){
  if(!far){this.framedAt=performance.now();this.reframe=()=>this.frame(500);}
  // Pan and zoom limits follow what is on stage: the wall block and the cells are larger than the heart.
  this.rig.setBounds(this.stage==='heart'?HEART_BOUNDS:this.micro.get(this.stage)!.box);
  if(this.stage!=='heart'){const m=this.micro.get(this.stage)!,f=this.rig.fit(m.box,m.yaw,m.pitch,m.margin);if(far)f.distance*=1.5;this.rig.flyTo(f,this.reduced?0:ms);return;}
  const box=new T.Box3(new T.Vector3(-.58,-.56,-.55),new T.Vector3(.6,.66,.55));
  // Cut open, the camera faces the cut; otherwise the heart's own front, a little from its left.
  const n=this.cutNormal,open=this.cutTarget>.3,yaw=open?Math.atan2(n.x,n.z):.22,pitch=open?Math.asin(T.MathUtils.clamp(n.y,-1,1))*.85:.08;
  const f=this.rig.fit(box,yaw,pitch,.93);if(far)f.distance*=1.9;this.rig.flyTo(f,this.reduced?0:ms);
 }
 private apply(instant:boolean){
  const v=VIEWS[this.depth],blood=this.bloodTarget>0;
  this.cutTarget=this.cutManual??v.cut;
  for(const p of this.parts.values()){p.target=v.look[p.id];if(this.cutTarget>.12&&p.target>.5&&GREAT.includes(p.id))p.target=.2;if(blood&&(p.id==='coronary-arteries'||p.id==='cardiac-veins'))p.target=0;if(instant)p.alpha=p.target;}
  if(instant)this.cut=this.cutTarget;
 }

 // ---------- input ----------
 private tap(x:number,y:number){
  const w=this.host.clientWidth,h=this.host.clientHeight,ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(x/w*2-1,1-y/h*2),this.camera);
  if(this.stage!=='heart'){this.events.onTap(this.micro.get(this.stage)!.pick(ray));return;}
  if(this.depth==='wiring'){for(const m of this.wires.hits)m.visible=true;const hit=ray.intersectObjects(this.wires.hits,false)[0];for(const m of this.wires.hits)m.visible=false;if(hit){this.events.onTap(hit.object.userData.id);return;}this.events.onTap(null);return;}
  // Solid parts only, skipping what the cut has taken away. (The beat moves things a few millimetres; taps are forgiving.)
  const list=[...this.parts.values()].filter(p=>p.target>.9).map(p=>p.solid),n=this.cutNormal,limit=this.uniforms.uCut.value;
  const hits=ray.intersectObjects(list,false).filter(i=>{const id=i.object.userData.id as PartId;return i.point.dot(n)<=limit+(VALVES.includes(id)||id==='papillary-muscles'?.16:0);});
  const first=hits[0];
  // Thin vessels lie on the wall: prefer one just behind the first hit.
  const thin=first&&hits.find(i=>i.distance-first.distance<.03&&(i.object.userData.id==='coronary-arteries'||i.object.userData.id==='cardiac-veins'));
  this.events.onTap(((thin??first)?.object.userData.id as PartId)??null);
 }

 // ---------- loop ----------
 private visibility=()=>{if(document.hidden)cancelAnimationFrame(this.raf);else if(this.ready&&!this.disposed){this.last=performance.now();cancelAnimationFrame(this.raf);this.raf=requestAnimationFrame(this.loop);}};
 private loop=(now:number)=>{
  if(this.disposed)return;this.raf=requestAnimationFrame(this.loop);
  const dt=Math.min(.05,Math.max(0,(now-this.last)/1000));this.last=now;
  this.rate+=(this.rateTarget-this.rate)*(1-Math.exp(-dt*2.5));
  if(this.playing){
   this.clock+=dt;const period=60/this.rate;
   const [a,b]=soundTimes(this.rate);
   if(!this.beatDone[0]&&this.clock>=a){this.beatDone[0]=true;this.events.onPulse?.(false);}
   if(!this.beatDone[1]&&this.clock>=b){this.beatDone[1]=true;this.events.onPulse?.(true);}
   if(this.clock>=period){this.clock%=period;this.beatDone=[false,false];}
  }
  const beat=beatAt(this.clock,this.rate),amp=this.reduced?.4:1;
  this.uniforms.uV.value=beat.ventricles*amp;this.uniforms.uA.value=beat.atria*amp;this.uniforms.uIn.value=beat.inflow;this.uniforms.uOut.value=beat.outflow;
  this.events.onClock?.(this.clock,this.rate);
  const k=this.reduced?1:1-Math.exp(-dt*6);
  for(const p of this.parts.values()){
   p.alpha+=(p.target-p.alpha)*k;if(Math.abs(p.target-p.alpha)<.012)p.alpha=p.target;
   p.glow+=(p.glowTarget-p.glow)*(1-Math.exp(-dt*9));(p.solid.userData.sync as ()=>void)();
  }
  this.cut+=(this.cutTarget-this.cut)*(this.cutManual!==null?1-Math.exp(-dt*18):1-Math.exp(-dt*4));
  this.uniforms.uCut.value=this.cut<.004?10:this.cutRange[0]+(this.cutRange[1]-this.cutRange[0])*this.cut;
  if(this.stage==='heart'){
   this.bloodAlpha+=(this.bloodTarget-this.bloodAlpha)*k;this.blood.visible=this.bloodAlpha>.02;
   if(this.blood.visible){(this.blood.material as T.MeshStandardMaterial).opacity=this.bloodAlpha;this.flow(dt,beat);}
   const wa=this.depth==='wiring'?1:0,wi=this.wires;wi.alpha+=(wa-wi.alpha)*k;wi.group.visible=wi.alpha>.01;
   if(wi.group.visible)for(const m of wi.mats){m.uniforms.uAlpha.value=wi.alpha;m.uniforms.uT.value=beat.signal<1?beat.signal:1+(this.clock-.3)*3;}
  }else this.micro.get(this.stage)!.update(this.clock,beat,dt,this.playing);
  // Dip to dark between worlds.
  if(this.next){this.fade=Math.min(1,this.fade+dt*4.5);if(this.fade>=1){const d=this.next;this.next=null;this.enter(d);}}
  else if(this.fade>0)this.fade=Math.max(0,this.fade-dt*3);
  this.veil.style.opacity=String(this.fade);
  this.rig.update(dt);this.renderer.render(this.scene,this.camera);
 };
 private resize(){const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.rig.setSize(w,h);this.rig.setInsets(this.insets);if(this.ready)this.frame(0);}

 dispose(){
  this.disposed=true;cancelAnimationFrame(this.raf);this.observer.disconnect();document.removeEventListener('visibilitychange',this.visibility);this.rig.dispose();
  this.scene.traverse(o=>{const m=o as T.Mesh;if(m.isMesh){m.geometry.dispose();for(const x of Array.isArray(m.material)?m.material:[m.material])x.dispose();}});
  this.scene.environment?.dispose();this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();this.veil.remove();
 }
}

/** Un-quantized copy in heart space, so every part shares one coordinate system in the shader. */
function plain(g:T.BufferGeometry,m:T.Matrix4){
 const out=new T.BufferGeometry(),pos=g.getAttribute('position'),nor=g.getAttribute('normal'),P=new Float32Array(pos.count*3),N=new Float32Array(pos.count*3),v=new T.Vector3(),nm=new T.Matrix3().getNormalMatrix(m);
 for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(m).toArray(P,i*3);v.fromBufferAttribute(nor,i).applyMatrix3(nm).normalize().toArray(N,i*3);}
 out.setAttribute('position',new T.BufferAttribute(P,3));out.setAttribute('normal',new T.BufferAttribute(N,3));out.setIndex(g.getIndex());return out;
}
