import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {CameraRig, type Insets} from '../camera-rig';
import {plain} from '../rooms/stage';
import {add, around, blend, cross, dot, midAt, place, placeMuscle, poseAt, pulls, stand, sub, tension, type Grip, type Kind, type Muscle, type P3, type Pose, type Region} from './kinematics';
import {moveOf, type Layer, type Move, type MoveId, type RegionId} from './moves';

// The Move section's stage: the bones, muscles and vessels of one region of the body, following its joints. The model
// comes with every point's share of each joint (scripts/rooms/*.mjs); the shader does what kinematics.ts describes, and
// moves.ts says which joints turn. Regions are fetched when first needed. No React here.

/** What the body does by itself in the quiz: from and to are places along the movement, `s` the seconds it takes. */
export interface Motion {move:MoveId;from:number;to:number;s:number;/** With a dumbbell in the hand. */weight?:boolean}
export interface State {/** 0-1 along the movement. */at:number;/** On the way back down, slowly. */lowering:boolean;dragging:boolean}
export interface MoveEvents {/** The region on show is there (true) or still on its way. */onReady:(ready:boolean)=>void;onError:(message:string)=>void;/** A muscle of the model (its part id), or nothing. */onTap:(id:string|null)=>void;onState:(s:State)=>void;/** The limb was taken hold of or reached an end. */onTouch:()=>void}

const COLOR={shorter:'#ff6a3d',longer:'#4b97ec',hot:'#ff8f26',muscle:'#b0524a',other:'#8d8488',bone:'#e9dfc8',ulna:'#8fd6c4',radius:'#ffcf70',far:'#4a5663',moves:'#ffcf70',cord:'#d9d2c4',artery:'#e04a40',vein:'#4d7fd0'};
export const LEGEND={shorter:COLOR.shorter,longer:COLOR.longer,artery:'#ff6a5a',vein:'#7eabff',hot:COLOR.hot,ulna:COLOR.ulna,radius:COLOR.radius,bone:COLOR.bone,moves:COLOR.moves} as const;
type Look='role'|'muscle'|'bone'|'far'|'vessel'|'web'|'glass'|'shine';
interface Item {id:string;look:Look;kind:Kind|null;mesh:T.Mesh;mat:T.MeshStandardMaterial;base:string;color:T.Color;op:number;glow:number;muscle?:Muscle;rest:Float32Array;j:Float32Array;w:Float32Array;t:Float32Array;
 grow:{value:number};pull?:{value:T.Vector4};/** Joints this part follows as a whole: its bones "move" when one of them turns. */ follows:Set<number>}
interface Stage {id:RegionId;data:Region;group:T.Group;items:Item[];flows:{mesh:T.InstancedMesh;pts:number[][];on:readonly number[];dir:1|-1;phase:number}[];uP:{value:T.Vector4[]};uA:{value:T.Vector4[]}}

const DEFORM=(joints:number)=>`
attribute vec4 _j;attribute vec4 _w;attribute vec2 _m;
#ifdef ROLE
attribute vec3 aMid;attribute vec3 aDir;uniform vec4 uPull;uniform float uLen,uGrow;
#endif
uniform vec4 uP[${joints}];uniform vec4 uA[${joints}];varying vec3 vRest;varying float vThin;
vec3 rot(vec3 v,vec3 n,float a){float c=cos(a),s=sin(a);return v*c+cross(n,v)*s+n*dot(n,v)*(1.-c);}
vec3 put(vec3 p){
 #ifdef ROLE
 float ch=dot(uPull,vec4(1.)),belly=sin(3.14159265*clamp(_m.y,0.,1.));
 float k=1.+(clamp(1./sqrt(max(.45,1.-ch/uLen*1.35)),.8,1.35)*(1.+uGrow)-1.)*belly;
 p=aMid+(p-aMid)*k+aDir*dot(uPull,_w-_m.y);
 #endif
 for(int k=0;k<4;k++){float w=_w[k];if(w>0.){int i=int(_j[k]+.5);p=uP[i].xyz+rot(p-uP[i].xyz,uA[i].xyz,uP[i].w*w)+uA[i].xyz*(uA[i].w*w);}}
 return p;
}
vec3 swing(vec3 n){for(int k=0;k<4;k++){float w=_w[k];if(w>0.){int i=int(_j[k]+.5);n=rot(n,uA[i].xyz,uP[i].w*w);}}return n;}
`;
const NOISE=`varying vec3 vRest;varying float vThin;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
const FIBRES=`#include <color_fragment>
 float fib=n3(vec3(vRest.x*900.,vRest.y*38.,vRest.z*900.))*.65+n3(vec3(vRest.x*2100.,vRest.y*70.,vRest.z*2100.))*.35;
 diffuseColor.rgb*=.8+.34*fib;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.76,.70)*(.8+.3*fib),vThin*.6);`;
const ease=(x:number)=>x<.5?4*x*x*x:1-(-2*x+2)**3/2;
const clamp01=(x:number)=>Math.min(1,Math.max(0,x));

export class MoveScene {
 private renderer:T.WebGLRenderer;private scene=new T.Scene();private camera=new T.PerspectiveCamera(30,1,.01,20);private rig:CameraRig;
 private observer:ResizeObserver;private raf=0;private last=0;private clock=0;private disposed=false;private readonly dpr:number;
 private stages=new Map<RegionId,Promise<Stage>>();private stage:Stage|null=null;private weight=new T.Group();
 private grip:HTMLElement;private veil:HTMLElement;
 private id:MoveId='bend';private asked=0;private layer:Layer='muscles';private reduced:boolean;private insets:Insets={left:0,right:0,bottom:0};
 private at=0;private want=0;private speed=0;private pose:Pose={turn:[],slide:[]};private left:{pose:Pose;t:number}|null=null;private lowering=false;
 private drag:{id:number;x:number;y:number;from:number;path:(readonly [number,number])[]|null;gain:number;t:number}|null=null;private intro=-1;private held=false;
 private quiz:{motion:Motion;t:number;shown:boolean;lit:readonly string[];ask:readonly string[]}|null=null;private quizzing=false;private focused:string[]=[];
 private heat={on:0,back:0,flow:0};private busy=0;private framed=0;private said='';
 private tmp=new T.Color();

 constructor(private host:HTMLElement,private events:MoveEvents,opts:{dpr:number;reduced:boolean;move:MoveId}){
  this.id=opts.move;this.reduced=opts.reduced;this.dpr=Math.min(window.devicePixelRatio||1,opts.dpr);
  const r=this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  r.setPixelRatio(this.dpr);r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;
  host.appendChild(r.domElement);r.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none';
  r.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!this.disposed)events.onError('context');});
  this.grip=document.createElement('div');this.grip.className='mv-grip';this.grip.setAttribute('aria-hidden','true');host.appendChild(this.grip);
  this.veil=document.createElement('div');this.veil.className='hr-veil';host.appendChild(this.veil);
  const pmrem=new T.PMREMGenerator(r),room=new RoomEnvironment();this.scene.environment=pmrem.fromScene(room,.04).texture;room.dispose();pmrem.dispose();
  this.scene.add(new T.HemisphereLight(0xffffff,0x20242c,.5));
  for(const [c,i,x,y,z] of [[0xfff1e4,2.5,-2.2,2.6,2.2],[0x9fc8ff,2,1.4,1.6,-2.6],[0xcfe0ff,.5,2,-.5,2]] as const){const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);this.scene.add(l);}
  // The hand is taken before the camera sees the finger.
  host.addEventListener('pointerdown',this.down,true);host.addEventListener('pointermove',this.drags);host.addEventListener('pointerup',this.drop);host.addEventListener('pointercancel',this.drop);
  this.rig=new CameraRig(this.camera,r.domElement,{onTap:(x,y)=>this.events.onTap(this.pick(x,y)),onDoubleTap:()=>this.frame(500),onTwoFingerDoubleTap:()=>this.frame(500)});
  this.rig.momentum=!this.reduced;
  for(const e of ['pointerdown','pointermove','wheel'])r.domElement.addEventListener(e,this.wake,{passive:true});
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
  document.addEventListener('visibilitychange',this.visibility);
  this.addWeight();void this.show(true);
 }
 private get move():Move{return moveOf(this.id);}
 private get ready(){return !!this.stage&&this.stage.id===this.move.region;}
 /** Puts the current movement's region on the stage, fetching it when it isn't here yet. */
 private async show(first=false){
  const id=this.move.region,ask=++this.asked;
  if(this.stage?.id===id)return;
  if(this.stage){this.stage.group.visible=false;this.stage=null;}
  this.grip.style.opacity='0';if(!first)this.events.onReady(false);
  let p=this.stages.get(id);if(!p){p=this.load(id);this.stages.set(id,p);p.catch(()=>this.stages.delete(id));}
  try{
   const s=await p;if(this.disposed||ask!==this.asked)return;
   // Two regions stay in memory; the one unused for longest goes.
   this.stages.delete(id);this.stages.set(id,p);for(const [k,old] of this.stages)if(this.stages.size>2&&k!==id){this.stages.delete(k);void old.then(o=>this.drop3d(o),()=>{});}
   this.stage=s;s.group.visible=true;this.left=null;this.restart();this.at=this.want;this.pose=this.target();this.paint(1,true);this.frame(0);this.last=performance.now();this.wake();
   cancelAnimationFrame(this.raf);this.raf=requestAnimationFrame(this.loop);this.events.onReady(true);
  }catch(e){if(!this.disposed&&ask===this.asked)this.events.onError(String((e as Error)?.message??e));}
 }
 private async load(id:RegionId):Promise<Stage>{
  const [gltf,data]=await Promise.all([
   new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`atlas/male/rooms/${id}.glb`),
   fetch(`atlas/male/rooms/${id}.json`).then(r=>{if(!r.ok)throw new Error(id+'.json');return r.json() as Promise<Region&{groups:Record<string,unknown>}>;}),
  ]);
  const group=new T.Group();group.visible=false;
  const s:Stage={id,data,group,items:[],flows:[],uP:{value:data.joints.map(j=>new T.Vector4(j.pivot[0],j.pivot[1],j.pivot[2],0))},uA:{value:data.joints.map(j=>new T.Vector4(j.axis[0],j.axis[1],j.axis[2],0))}};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o=>{const x=o as T.Mesh;if(x.isMesh)this.add(s,x.name in data.groups?x.name:x.parent?.name??x.name,x);});
  this.addBlood(s);if(this.disposed)this.drop3d(s);else this.scene.add(group);return s;
 }
 private drop3d(s:Stage){this.scene.remove(s.group);s.group.traverse(o=>{const m=o as T.Mesh;if(m.isMesh){m.geometry.dispose();(m.material as T.Material).dispose();}});}
 private add(s:Stage,id:string,x:T.Mesh){
  const m=s.data.muscles[id],kind=s.data.kinds[id]??null,look:Look=m?(m.role?'role':'muscle'):kind==='far'||kind==='vessel'||kind==='web'||kind==='glass'?kind:kind==='white'||kind==='iris'?'shine':'bone';
  const g=plain(x.geometry,x.matrixWorld),n=g.getAttribute('position').count,J=x.geometry.getAttribute('_j') as T.BufferAttribute,W=x.geometry.getAttribute('_w') as T.BufferAttribute,M=x.geometry.getAttribute('_m'),j=new Float32Array(n*4),w=new Float32Array(n*4),mm=new Float32Array(n*2),t=new Float32Array(n),follows=new Set<number>();
  for(let i=0;i<n;i++){for(let k=0;k<4;k++){j[i*4+k]=J.getComponent(i,k);w[i*4+k]=W.getComponent(i,k);if(w[i*4+k]>.5)follows.add(j[i*4+k]);}mm[i*2]=M.getX(i);t[i]=mm[i*2+1]=M.getY(i);}
  g.setAttribute('_j',new T.BufferAttribute(j,4));g.setAttribute('_w',new T.BufferAttribute(w,4));g.setAttribute('_m',new T.BufferAttribute(mm,2));
  if(m?.role){const mid=new Float32Array(n*3),dir=new Float32Array(n*3);for(let i=0;i<n;i++){const q=midAt(m,t[i]);mid.set(q.p,i*3);dir.set(q.d,i*3);}g.setAttribute('aMid',new T.BufferAttribute(mid,3));g.setAttribute('aDir',new T.BufferAttribute(dir,3));}
  const base=m?(m.role==='cord'?COLOR.cord:m.role?COLOR.muscle:COLOR.other):COLORS[id]??(kind?KINDS[kind]??COLOR.bone:COLOR.bone),color=new T.Color(base),grow={value:0},pull={value:new T.Vector4()};
  const fleshy=look==='role'||look==='muscle',shine=look==='shine'||look==='glass',opts={color,roughness:shine?.12:look==='bone'||look==='far'?.7:.5,metalness:0,side:fleshy||kind==='band'?T.DoubleSide:T.FrontSide,transparent:true,forceSinglePass:true};
  const mat=look==='role'||shine?new T.MeshPhysicalMaterial({...opts,clearcoat:shine?.9:.28,clearcoatRoughness:shine?.08:.42}):new T.MeshStandardMaterial(opts);
  const own=m?.role?{uPull:pull,uLen:{value:m.length},uGrow:grow}:{},joints=s.data.joints.length;
  mat.onBeforeCompile=p=>{
   Object.assign(p.uniforms,{uP:s.uP,uA:s.uA},own);
   p.vertexShader=(look==='role'?'#define ROLE\n':'')+DEFORM(joints)+p.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=swing(objectNormal);').replace('#include <begin_vertex>','vec3 transformed=put(position);vRest=position;vThin=_m.x;');
   p.fragmentShader=NOISE+p.fragmentShader.replace('#include <color_fragment>',fleshy?FIBRES:look==='bone'?'#include <color_fragment>\n diffuseColor.rgb*=.88+.2*n3(vRest*240.);':'#include <color_fragment>')
    .replace('#include <opaque_fragment>','float rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);outgoingLight+=vec3(.16,.2,.27)*rim;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey=()=>`mv-${look}-${joints}`;
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;s.group.add(mesh);
  s.items.push({id,look,kind,mesh,mat,base,color:color.clone(),op:0,glow:0,muscle:m,rest:g.getAttribute('position').array as Float32Array,j,w,t,grow,pull,follows});
 }
 private addBlood(s:Stage){
  for(const f of s.data.flows){
   const c=new T.CatmullRomCurve3(f.line.map(p=>new T.Vector3(p[0],p[1],p[2])),false,'centripetal'),N=140,pts:number[][]=[];
   for(let i=0;i<=N;i++){const u=i/N*(f.line.length-1),k=Math.min(f.line.length-2,Math.floor(u)),x=u-k,p=c.getPoint(i/N);pts.push([p.x,p.y,p.z,...[3,4,5,6].map(q=>f.line[k][q]*(1-x)+f.line[k+1][q]*x)]);}
   const mesh=new T.InstancedMesh(new T.SphereGeometry(.0029,10,8),new T.MeshBasicMaterial({color:f.kind==='artery'?LEGEND.artery:LEGEND.vein,toneMapped:false,transparent:true}),30);
   mesh.frustumCulled=false;mesh.renderOrder=9;mesh.visible=false;s.group.add(mesh);s.flows.push({mesh,pts,on:f.on,dir:f.kind==='artery'?1:-1,phase:0});
  }
 }
 /** A small dumbbell for the palm, shown only while the arm is let down slowly. */
 private addWeight(){
  const mat=new T.MeshStandardMaterial({color:'#5b6b7a',roughness:.45,metalness:.55}),bar=new T.Mesh(new T.CylinderGeometry(.0085,.0085,.13,20),mat);
  this.weight.add(bar);for(const s of [-1,1])for(const [r,x] of [[.031,.055],[.024,.071]]){const d=new T.Mesh(new T.CylinderGeometry(r,r,.016,32),mat);d.position.y=s*x;this.weight.add(d);}
  this.weight.visible=false;this.scene.add(this.weight);
 }

 // ---------- controls ----------
 setMove(m:MoveId){
  if(m===this.id)return;const here=this.ready&&moveOf(m).region===this.move.region;if(here)this.left={pose:this.pose,t:0};
  this.id=m;this.held=false;this.grip.classList.remove('is-known');this.wake();
  if(here){this.restart();if(this.left&&!this.reduced)this.at=this.want;this.frame(this.reduced?0:800);}else void this.show();
 }
 /** A few words beside the ring until the hand has been taken once. */
 setHint(text:string|null){this.grip.replaceChildren();if(text&&!this.held){const s=document.createElement('span');s.textContent=text;this.grip.append(s);}}
 setLayer(l:Layer){this.layer=l;this.wake();}
 /** From the slider or a button: 0-1 along the current movement. */
 setAt(v:number){this.intro=-1;this.want=clamp01(v);this.touched();this.wake();}
 setReduced(on:boolean){this.reduced=on;this.rig.momentum=!on;this.wake();}
 setInsets(i:Insets){
  const o=this.insets,moved=Math.abs(i.bottom-o.bottom)>3||i.left!==o.left||i.right!==o.right;this.insets=i;this.rig.setInsets(i);this.wake();
  if(moved&&this.ready)this.frame(performance.now()-this.framed<900||this.reduced?0:350);
 }
 focus(ids:string[]){this.focused=ids;this.wake();}
 /** Quiz: one movement over and over, in neutral colours until `show`. null = back to the free arm. */
 play(motion:Motion|null,o:{shown:boolean;/** Muscles to light up once it is solved. */lit:readonly string[];/** Muscles that can be the answer. */ask:readonly string[]}={shown:false,lit:[],ask:[]}){
  this.wake();
  if(!motion){this.quizzing=false;this.quiz=null;this.weight.visible=false;this.veil.style.opacity='0';if(this.ready)this.restart();return;}
  if(this.quiz?.motion===motion){this.quiz.shown=o.shown;return;}
  const first=!this.quizzing,same=this.id===motion.move;this.quizzing=true;this.intro=-1;this.drag=null;this.quiz={motion,t:0,...o};this.id=motion.move;this.left=null;
  if(!this.ready)void this.show();else if(first||!same)this.frame(this.reduced||first?0:700);
 }
 private restart(){
  const m=this.move;this.lowering=false;if(this.quiz){this.intro=-1;return;}this.want=.04;
  if(this.reduced){this.want=m.rest||.5;this.intro=-1;}else this.intro=this.held?-1:0;
 }
 private touched(){this.held=true;this.grip.replaceChildren();this.grip.classList.add('is-known');}
 private frame(ms:number){
  const v=this.move.view,box=new T.Box3(vec(v.box[0]),vec(v.box[1]));
  this.framed=performance.now();this.rig.setBounds(box);this.rig.flyTo(this.rig.fitUpright(box,v.yaw,v.pitch,v.margin),this.reduced?0:ms);this.wake();
 }
 private wake=()=>{this.busy=performance.now()+1600;};

 // ---------- taking hold ----------
 private target(f=this.at):Pose{return poseAt(this.stage!.data,this.move.drives,f);}
 /** Along what the finger takes: 0 = where it begins, 1 = the ring. */
 private hold(k:number,pose=this.pose):P3{const g=this.stage!.data.grips[this.move.grip] as Grip;return place(this.stage!.data,add(g.from,sub(g.at,g.from),k),g.on,g.share,pose);}
 private screen(p:P3){const v=new T.Vector3(p[0],p[1],p[2]).project(this.camera);return [(v.x+1)/2*this.host.clientWidth,(1-v.y)/2*this.host.clientHeight] as const;}
 private point(e:PointerEvent){const r=this.host.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top] as const;}
 private down=(e:PointerEvent)=>{
  if(!this.ready||this.quizzing||this.drag||e.button>0)return;
  const [x,y]=this.point(e),a=this.screen(this.hold(0)),b=this.screen(this.hold(this.move.reach??1.25)),dx=b[0]-a[0],dy=b[1]-a[1],t=clamp01(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1));
  if(Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)>46)return;
  e.stopPropagation();this.host.setPointerCapture(e.pointerId);this.intro=-1;this.left=null;this.want=this.at;
  // The way the ring takes across the screen; short ways are made longer, so a small movement is still easy to steer.
  let path:(readonly [number,number])[]|null=null,gain=1;
  if(this.move.drag==='path'){path=Array.from({length:81},(_,i)=>this.screen(this.hold(1,this.target(i/80))));let l=0;for(let i=1;i<path.length;i++)l+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);gain=Math.min(1,l/170);}
  this.drag={id:e.pointerId,x,y,from:this.at,path,gain,t:performance.now()};
  this.grip.classList.add('is-held');this.touched();this.events.onTouch();this.wake();
 };
 private drags=(e:PointerEvent)=>{
  const g=this.drag;if(!g||e.pointerId!==g.id)return;const [x,y]=this.point(e);let v:number;
  if(!g.path){const side=Math.cos(this.rig.pose.yaw)>=0?1:-1;v=g.from+(x-g.x)*side/Math.min(230,Math.max(150,this.host.clientWidth*.46));}
  else{
   const p=g.path,s=g.from*80,i=Math.min(79,Math.floor(s)),k=s-i,tx=p[i][0]*(1-k)+p[i+1][0]*k+(x-g.x)*g.gain,ty=p[i][1]*(1-k)+p[i+1][1]*k+(y-g.y)*g.gain,now=this.want*80;let best=1e9;v=this.want;
   // The nearest place on that way, looked for around where the limb is now, so it never jumps to the other side.
   for(let a=Math.max(0,Math.floor(now)-22);a<Math.min(80,Math.ceil(now)+22);a++){const ex=p[a+1][0]-p[a][0],ey=p[a+1][1]-p[a][1],q=clamp01(((tx-p[a][0])*ex+(ty-p[a][1])*ey)/(ex*ex+ey*ey||1)),d=Math.hypot(tx-p[a][0]-ex*q,ty-p[a][1]-ey*q);if(d<best){best=d;v=(a+q)/80;}}
  }
  const next=clamp01(v),was=this.want;if((next===0||next===1)&&next!==was)this.events.onTouch();this.want=next;this.wake();
 };
 private drop=(e:PointerEvent)=>{
  const g=this.drag;if(g?.id===e.pointerId){this.drag=null;
   // A short touch that stays in place means the muscle under it, not the limb.
   const [x,y]=this.point(e);if(e.type==='pointerup'&&performance.now()-g.t<350&&Math.hypot(x-g.x,y-g.y)<9){this.want=g.from;this.events.onTap(this.pick(x,y));}
   this.grip.classList.remove('is-held');this.wake();}};

 /** The muscle under the finger, on the body as it stands now; near misses count for thin ones. */
 private pick(x:number,y:number):string|null{
  if(!this.ready)return null;
  const s=this.stage!,pose=this.pose,ask=this.quiz?.ask,list=s.items.filter(i=>i.muscle&&i.muscle.role!=='cord'&&i.op>.6&&(!ask||i.muscle.role&&ask.includes(i.muscle.role))).map(i=>{
   const n=i.t.length,p=new Float32Array(n*3);
   for(let k=0;k<n;k++){const a:P3=[i.rest[k*3],i.rest[k*3+1],i.rest[k*3+2]],on=i.j.subarray(k*4,k*4+4) as unknown as number[],w=i.w.subarray(k*4,k*4+4) as unknown as number[];p.set(i.look==='role'?placeMuscle(s.data,i.muscle!,a,w,i.t[k],pose,i.grow.value):place(s.data,a,on,w,pose),k*3);}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(i.mesh.geometry.getIndex());g.computeBoundingSphere();const m=new T.Mesh(g,PICK);m.userData.id=i.id;return m;});
  const ray=new T.Raycaster(),hit=(dx:number,dy:number)=>{ray.setFromCamera(new T.Vector2((x+dx)/this.host.clientWidth*2-1,1-(y+dy)/this.host.clientHeight*2),this.camera);return ray.intersectObjects(list,false)[0]?.object.userData.id as string|undefined;};
  let id=hit(0,0);for(const r of [9,17]){if(id)break;for(let a=0;a<8&&!id;a++)id=hit(Math.cos(a*Math.PI/4)*r,Math.sin(a*Math.PI/4)*r);}
  for(const m of list)m.geometry.dispose();return id??null;
 }

 // ---------- loop ----------
 private visibility=()=>{cancelAnimationFrame(this.raf);if(!document.hidden&&this.ready&&!this.disposed){this.last=performance.now();this.wake();this.raf=requestAnimationFrame(this.loop);}};
 private loop=(now:number)=>{
  if(this.disposed)return;this.raf=requestAnimationFrame(this.loop);
  const dt=Math.min(.05,Math.max(0,(now-this.last)/1000));this.last=now;if(!this.ready)return;
  // A still body costs nothing: frames are drawn only while something changes.
  if(now>this.busy&&this.layer!=='blood'&&!this.drag&&!this.quiz&&this.intro<0)return;
  this.step(dt);
 };
 private step(dt:number){
  this.clock+=dt;this.act(dt);
  const m=this.move,s=this.stage!,before=this.at,k=1-Math.exp(-dt*(this.drag?26:this.reduced?60:10)),d=this.want-this.at;
  this.at+=Math.abs(d)<.0004?d:d*k;if(Math.abs(d)>.0004)this.wake();
  const v=dt>0?(this.at-before)/dt:0;this.speed+=(v-this.speed)*(1-Math.exp(-dt*9));
  let pose=this.target();if(this.left){this.left.t+=dt/.7;if(this.left.t>=1||this.reduced)this.left=null;else{pose=blend(this.left.pose,pose,ease(this.left.t));this.wake();}}
  this.pose=pose;s.uP.value.forEach((u,i)=>{u.w=pose.turn[i];});s.uA.value.forEach((u,i)=>{u.w=pose.slide[i];});
  for(const i of s.items)if(i.look==='role')i.pull!.value.fromArray(pulls(i.muscle!,pose));
  // On the way down the muscles that did the lifting let go bit by bit.
  if(m.lower){if(this.speed<-.05)this.lowering=true;else if(this.speed>.04||this.at<.12)this.lowering=false;}else this.lowering=false;
  this.warm(dt);this.paint(dt,false);this.flowing(dt,pose);
  if(this.weight.visible)this.carry(pose);
  this.rig.update(dt);
  const g=this.screen(this.hold(1));this.grip.style.transform=`translate(${g[0].toFixed(1)}px,${g[1].toFixed(1)}px)`;this.grip.style.opacity=this.quizzing?'0':'1';this.grip.dataset.drag=m.drag;
  this.renderer.render(this.scene,this.camera);
  const at=this.at,say=`${at.toFixed(2)}${this.lowering}${!!this.drag}`;if(say!==this.said&&!this.quizzing){this.said=say;this.events.onState({at,lowering:this.lowering,dragging:!!this.drag});}
 }
 /** The welcome (the body shows once what it does) and the quiz's movements. */
 private act(dt:number){
  if(this.intro>=0){
   this.intro+=dt;const {peek,rest}=this.move,t=this.intro-.7;if(t>0)this.want=t<1.3?.04+(peek-.04)*ease(t/1.3):t<1.7?peek:t<3?peek+(rest-peek)*ease((t-1.7)/1.3):rest;
   if(t>3)this.intro=-1;
  }
  const q=this.quiz;if(!q)return;q.t+=dt;
  const {from,to,s,weight}=q.motion,wait=.5,hold=1.5,total=wait+s+hold,t=q.t%total,f=this.reduced?(t<total/2?0:1):ease(clamp01((t-wait)/s));
  this.want=this.at=from+(to-from)*f;
  // Back to the start behind a short dip, so the way back isn't mistaken for the movement.
  this.veil.style.opacity=this.reduced?'0':String(.86*Math.max(clamp01((t-total+.22)/.2),clamp01((.24-t)/.22)));
  this.weight.visible=!!weight&&this.ready;
 }
 private warm(dt:number){
  const h=this.heat,up=(k:'on'|'back',on:number)=>{h[k]=clamp01(h[k]+dt*(on*.75-h[k]*(on>.02?.1:.16)));},v=Math.abs(this.speed),b=this.at;
  if(this.move.lower){up('on',Math.min(1,(b>.15?b*.5:0)+v*.5));up('back',0);}else{up('on',this.speed>.03?Math.min(1,.35+v):0);up('back',this.speed<-.03?Math.min(1,.35+v):0);}
  const most=Math.max(h.on,h.back);h.flow+=((.09+.4*most)-h.flow)*(1-Math.exp(-dt*2));if(this.layer==='warmth'&&most>.01)this.busy=Math.max(this.busy,performance.now()+300);
 }
 private carry(pose:Pose){
  const s=this.stage!,g=s.data.grips.hand,o=add(g.at,[0,0,1],.03),p=place(s.data,o,g.on,g.share,pose),q=place(s.data,add(o,[1,0,0],.1),g.on,g.share,pose);
  this.weight.position.set(...p);this.weight.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(...sub(q,p)).normalize());
 }
 /** Colours and see-through, eased towards what the layer and the movement ask for. */
 private paint(dt:number,now:boolean){
  const k=now?1:1-Math.exp(-dt*7),m=this.move,s=this.stage!,f=this.at,q=this.quiz,layer=this.quizzing?'muscles':this.layer,tmp=this.tmp,fade=m.fade??{},driven=new Set(m.drives.filter(d=>d.from!==d.to).map(d=>s.data.joints.findIndex(j=>j.id===d.joint)));let calm=true;
  for(const i of s.items){
   let op=1,glow=0;tmp.set(i.base);const mu=i.muscle;
   if(i.look==='far')op=.15;
   else if(i.look==='vessel')op=layer==='blood'?.6:0;
   else if(i.look==='web')op=layer==='bones'?.32:0;
   else if(i.look==='glass')op=fade[i.id]??.3;
   else if(!mu){
    if(i.kind==='band')op=layer==='muscles'||layer==='warmth'?fade.band??.5:layer==='bones'?0:.06;
    else if(layer==='bones'&&i.look==='bone'&&i.kind!=='cord'){let moves=false;for(const j of i.follows)if(driven.has(j))moves=true;if(moves)tmp.set(COLOR.moves);if(this.id==='turn'&&i.id==='ulna')tmp.set(COLOR.ulna);if(i.id==='hand')tmp.set(i.base);}
    if(i.id in fade)op=Math.min(op,fade[i.id]);
   }else{
    const sign=mu.role?m.roles[mu.role]??0:0,acts=sign!==0,cord=mu.role==='cord';
    if(layer==='bones')op=cord?.5:.045;
    else if(layer==='blood')op=acts?.24:.09;
    else if(this.quizzing&&q)op=cord||mu.role&&q.ask.includes(mu.role)?1:Math.min(.07,fade.other??1);
    else op=cord?1:acts?fade[mu.role!]??1:mu.shoulder?1:fade[i.id]??(mu.role?fade[mu.role]??fade.role:undefined)??fade.other??1;
    if(mu.role&&fade[mu.role]===0)op=0;
    if(this.quizzing&&q){if(q.shown&&!cord){const did=!!mu.role&&q.lit.includes(mu.role);tmp.set(did?COLOR.hot:COLOR.other);glow=did?.2:0;}}
    else if(acts&&layer==='muscles'){const t=tension(sign,f);tmp.lerp(LERP.set(t>0?COLOR.shorter:COLOR.longer),Math.min(1,.12+Math.abs(t)*1.15));glow=Math.max(0,t)*.16;}
    else if(layer==='warmth'&&!cord){const h=sign>0?this.heat.on:sign<0?this.heat.back:0;if(!acts||sign<0&&m.lower)tmp.set(COLOR.other);tmp.lerp(LERP.set(COLOR.hot),Math.min(1,h*1.25));glow=h*.2;}
    else if(!acts&&mu.role&&!cord)tmp.set(COLOR.other);
    if(this.focused.includes(i.id)){op=1;glow+=.14+(this.reduced?0:.06*Math.sin(this.clock*4));tmp.lerp(LERP.set('#ffffff'),.1);}else if(this.focused.length)tmp.multiplyScalar(.42);
    // Muscles measured from end to end swell a little as they shorten.
    const g=mu.direct&&!mu.sheet&&acts?tension(sign,f)*.09:0;i.grow.value+=(g-i.grow.value)*k;
   }
   if(Math.abs(op-i.op)>.004)calm=false;
   i.op+=(op-i.op)*k;if(Math.abs(op-i.op)<.004)i.op=op;i.mat.color.lerp(tmp,k);i.glow+=(glow-i.glow)*k;i.mat.emissive.copy(i.mat.color);i.mat.emissiveIntensity=i.glow;
   i.mat.opacity=i.op;i.mesh.visible=i.op>.012;const solid=i.op>.97;i.mat.depthWrite=solid;if(i.mat.transparent===solid){i.mat.transparent=!solid;i.mat.needsUpdate=true;}
   i.mesh.renderOrder=solid?0:i.look==='far'?1:i.look==='vessel'?4:i.look==='glass'?6:5;
  }
  if(!calm)this.wake();
 }
 private flowing(dt:number,pose:Pose){
  const s=this.stage!,on=this.layer==='blood'&&!this.quizzing,M=new T.Matrix4(),beat=this.reduced?1:.7+.9*Math.max(0,Math.sin(this.clock*(5+4*this.heat.on)));
  for(const f of s.flows){
   f.mesh.visible=on;if(!on)continue;f.phase=(f.phase+dt*this.heat.flow*(f.dir>0?beat:1)*(this.reduced?.5:1))%1;
   for(let i=0;i<f.mesh.count;i++){let u=(i/f.mesh.count+f.phase)%1;if(f.dir<0)u=1-u;const x=u*(f.pts.length-1),a=Math.min(f.pts.length-2,Math.floor(x)),t=x-a,p=f.pts[a],q=f.pts[a+1],l=(n:number)=>p[n]*(1-t)+q[n]*t;
    M.setPosition(...place(s.data,[l(0),l(1),l(2)],f.on,[l(3),l(4),l(5),l(6)],pose));f.mesh.setMatrixAt(i,M);}
   f.mesh.instanceMatrix.needsUpdate=true;
  }
 }
 private resize(){const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.rig.setSize(w,h);this.rig.setInsets(this.insets);this.wake();if(this.ready)this.frame(0);}
 dispose(){
  this.disposed=true;cancelAnimationFrame(this.raf);this.observer.disconnect();document.removeEventListener('visibilitychange',this.visibility);
  this.host.removeEventListener('pointerdown',this.down,true);this.host.removeEventListener('pointermove',this.drags);this.host.removeEventListener('pointerup',this.drop);this.host.removeEventListener('pointercancel',this.drop);
  this.rig.dispose();this.scene.traverse(o=>{const m=o as T.Mesh;if(m.isMesh){m.geometry.dispose();(m.material as T.Material).dispose();}});
  this.scene.environment?.dispose();this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();this.grip.remove();this.veil.remove();
 }
 /** For the test scripts (development only): the numbers behind the picture. */
 get debug(){return {triangles:this.renderer.info.render.triangles,calls:this.renderer.info.render.calls,at:this.at,ready:this.ready,grip:this.ready?this.screen(this.hold(1)):null,heat:{...this.heat},yaw:(y:number,p=.05)=>{this.rig.flyTo({...this.rig.pose,yaw:y,pitch:p},0);this.wake();},
  /** Stops the clock and draws one picture at a time, for films. */
  film:(dt:number)=>{cancelAnimationFrame(this.raf);if(this.ready)this.step(dt);},
  find:(role:string,t=.5)=>{const i=this.stage?.items.find(x=>x.muscle?.role===role);if(!i)return null;const m=i.muscle!,k=Math.round(t*(m.mid.length-1));return this.screen(placeMuscle(this.stage!.data,m,m.mid[k],m.share[k],k/(m.mid.length-1),this.pose));}};}
}
const vec=(p:P3)=>new T.Vector3(p[0],p[1],p[2]);
const COLORS:Record<string,string>={arteries:COLOR.artery,veins:COLOR.vein};
const KINDS:Partial<Record<Kind,string>>={far:COLOR.far,web:'#cfd8dc',dim:'#c9c1b0',cord:COLOR.cord,band:'#cfc8ba',white:'#f1ede6',iris:'#5b8fa8',glass:'#e8f4ff',flesh:'#a9756c'};
const LERP=new T.Color(),PICK=new T.MeshBasicMaterial({side:T.DoubleSide});
