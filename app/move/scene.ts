import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {CameraRig, type Insets} from '../camera-rig';
import {plain} from '../rooms/stage';
import {add, around, cross, dot, place, placeMuscle, poseAt, range, sub, tension, works, type ArmData, type Job, type Muscle, type P3, type Pose} from './kinematics';

// The arm of the Move section: bones, muscles and vessels that follow the elbow and the turning palm. The model comes
// with every point's share of each movement (scripts/rooms/arm.mjs); the shader does what kinematics.ts describes.
// No React here.

export type Move='bend'|'turn';
export type Layer='muscles'|'bones'|'blood'|'warmth';
/** What the arm does by itself in the quiz. `lower` is the slow way down with a weight in the hand. */
export type Motion='bend'|'push'|'lower'|'back'|'front';
export interface State {/** 0-1 along the movement. */at:number;/** The arm is on its way down, slowly. */lowering:boolean;dragging:boolean}
export interface MoveEvents {onReady:()=>void;onError:(message:string)=>void;/** A muscle of the model (its part id), or nothing. */onTap:(id:string|null)=>void;onState:(s:State)=>void;/** The hand was taken hold of or reached an end. */onTouch:()=>void}

const COLOR={shorter:'#ff6a3d',longer:'#4b97ec',hot:'#ff8f26',muscle:'#b0524a',other:'#8d8488',bone:'#e9dfc8',ulna:'#8fd6c4',radius:'#ffcf70',far:'#4a5663',artery:'#e04a40',vein:'#4d7fd0'};
export const LEGEND={shorter:COLOR.shorter,longer:COLOR.longer,artery:'#ff6a5a',vein:'#7eabff',hot:COLOR.hot,ulna:COLOR.ulna,radius:COLOR.radius,bone:COLOR.bone} as const;
/** Where the elbow rests while the palm turns: hanging, a little bent. */
const HANG=.1;
const VIEW:Record<Move,{yaw:number;pitch:number;margin:number;box:[P3,P3]}>={
 bend:{yaw:-1.02,pitch:.07,margin:1.02,box:[[-.36,.74,-.12],[-.08,1.44,.34]]},
 turn:{yaw:-.2,pitch:.04,margin:1,box:[[-.34,.69,-.08],[-.14,1.23,.12]]},
};
type Kind='role'|'muscle'|'bone'|'far'|'vessel';
interface Item {id:string;kind:Kind;mesh:T.Mesh;mat:T.MeshStandardMaterial;color:T.Color;op:number;glow:number;muscle?:Muscle;rest:Float32Array;w:Float32Array;mid?:Float32Array;grow:{value:number}}

const DEFORM=`
attribute vec4 _w;
#ifdef ROLE
attribute vec3 aMid;uniform float uArm,uLen,uSpan,uGrow;
#endif
uniform float uBend,uTurn;uniform vec3 uElbow,uAxis,uUpper,uFore,uHead,uPivot;varying vec3 vRest;varying float vThin;
vec3 rot(vec3 v,vec3 n,float a){float c=cos(a),s=sin(a);return v*c+cross(n,v)*s+n*dot(n,v)*(1.-c);}
vec3 put(vec3 p){
 #ifdef ROLE
 float ch=uSpan*uArm*uBend,t=clamp(_w.w,0.,1.),belly=sin(3.14159265*t);
 float k=1.+(clamp(1./sqrt(max(.45,1.-ch/uLen*1.35)),.8,1.35)*(1.+uGrow)-1.)*belly;
 p=aMid+(p-aMid)*k+mix(uUpper,uFore,_w.x)*ch*(_w.x-_w.w);
 #endif
 p=uHead+rot(p-uHead,uPivot,uTurn*_w.y);return uElbow+rot(p-uElbow,uAxis,uBend*_w.x);
}
vec3 swing(vec3 n){return rot(rot(n,uPivot,uTurn*_w.y),uAxis,uBend*_w.x);}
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

export class ArmScene {
 private renderer:T.WebGLRenderer;private scene=new T.Scene();private camera=new T.PerspectiveCamera(30,1,.01,20);private rig:CameraRig;
 private observer:ResizeObserver;private raf=0;private last=0;private clock=0;private disposed=false;private ready=false;private readonly dpr:number;
 private u={uBend:{value:0},uTurn:{value:0},uElbow:{value:new T.Vector3()},uAxis:{value:new T.Vector3(1,0,0)},uUpper:{value:new T.Vector3()},uFore:{value:new T.Vector3()},uHead:{value:new T.Vector3()},uPivot:{value:new T.Vector3(0,1,0)}};
 private data!:ArmData;private items:Item[]=[];private flows:{mesh:T.InstancedMesh;pts:number[][];dir:1|-1;phase:number}[]=[];private weight=new T.Group();
 private grip:HTMLElement;private veil:HTMLElement;
 private move:Move='bend';private layer:Layer='muscles';private reduced:boolean;private insets:Insets={left:0,right:0,bottom:0};
 private at={bend:0,turn:0};private want={bend:0,turn:0};private speed=0;private lowering=false;
 private drag:{id:number;x:number;y:number;from:number;angle:number|null}|null=null;private intro=-1;private held=false;
 private quiz:{motion:Motion;t:number;shown:boolean}|null=null;private quizzing=false;private focused:string[]=[];
 private heat={flex:0,up:0,down:0,flow:0};private busy=0;private framed=0;private said='';
 private tmp=new T.Color();private palm:P3=[0,0,0];

 constructor(private host:HTMLElement,private events:MoveEvents,opts:{dpr:number;reduced:boolean;move:Move}){
  this.move=opts.move;this.reduced=opts.reduced;this.dpr=Math.min(window.devicePixelRatio||1,opts.dpr);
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
  void this.load();
 }
 private async load(){
  try{
   const [gltf,data]=await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('atlas/male/rooms/arm.glb'),
    fetch('atlas/male/rooms/arm.json').then(r=>{if(!r.ok)throw new Error('arm.json');return r.json() as Promise<ArmData>;}),
   ]);
   if(this.disposed)return;
   this.data=data;const j=data.joint,u=this.u;
   u.uElbow.value.set(...j.elbow as [number,number,number]);u.uAxis.value.set(...j.axis as [number,number,number]);u.uUpper.value.set(...j.upper as [number,number,number]);
   u.uFore.value.set(...j.fore as [number,number,number]);u.uHead.value.set(...j.radialHead as [number,number,number]);u.uPivot.value.set(...j.pivot as [number,number,number]);
   gltf.scene.updateMatrixWorld(true);
   gltf.scene.traverse(o=>{const x=o as T.Mesh;if(x.isMesh)this.add(x.name in data.muscles||x.name in BONES?x.name:x.parent?.name??x.name,x);});
   this.addBlood();this.addWeight();
   this.restart();this.paint(1,true);this.frame(0);this.ready=true;this.last=performance.now();this.wake();
   this.raf=requestAnimationFrame(this.loop);this.events.onReady();
  }catch(e){if(!this.disposed)this.events.onError(String((e as Error)?.message??e));}
 }
 private add(id:string,x:T.Mesh){
  const m=this.data.muscles[id],kind:Kind=m?(m.role?'role':'muscle'):id==='body'?'far':id==='arteries'||id==='veins'?'vessel':'bone';
  const g=plain(x.geometry,x.matrixWorld),src=x.geometry.getAttribute('_w'),n=src.count,w=new Float32Array(n*4);
  for(let i=0;i<n;i++){w[i*4]=src.getX(i);w[i*4+1]=src.getY(i);w[i*4+2]=src.getZ(i);w[i*4+3]=src.getW(i);}
  g.setAttribute('_w',new T.BufferAttribute(w,4));
  let mid:Float32Array|undefined;
  if(m?.role){mid=new Float32Array(n*3);const B=m.mid.length-1;for(let i=0;i<n;i++){const x=w[i*4+3]*B,b=Math.min(B-1,Math.floor(x)),f=x-b;for(let k=0;k<3;k++)mid[i*3+k]=m.mid[b][k]*(1-f)+m.mid[b+1][k]*f;}g.setAttribute('aMid',new T.BufferAttribute(mid,3));}
  if(id==='hand'){const a=g.getAttribute('position'),c=[0,0,0];for(let i=0;i<a.count;i++){c[0]+=a.getX(i)/a.count;c[1]+=a.getY(i)/a.count;c[2]+=a.getZ(i)/a.count;}this.palm=[c[0],c[1],c[2]];}
  const color=new T.Color(m?(m.role?COLOR.muscle:COLOR.other):BONES[id]??COLOR.bone),grow={value:0};
  const opts={color,roughness:kind==='bone'||kind==='far'?.7:.5,metalness:0,side:kind==='role'||kind==='muscle'?T.DoubleSide:T.FrontSide,transparent:true,forceSinglePass:true};
  const mat=kind==='role'?new T.MeshPhysicalMaterial({...opts,clearcoat:.28,clearcoatRoughness:.42}):new T.MeshStandardMaterial(opts);
  const own=m?.role?{uArm:{value:m.arm},uLen:{value:m.length},uSpan:{value:m.span?1:0},uGrow:grow}:{};
  mat.onBeforeCompile=s=>{
   Object.assign(s.uniforms,this.u,own);
   s.vertexShader=(kind==='role'?'#define ROLE\n':'')+DEFORM+s.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=swing(objectNormal);').replace('#include <begin_vertex>','vec3 transformed=put(position);vRest=position;vThin=_w.z;');
   s.fragmentShader=NOISE+s.fragmentShader.replace('#include <color_fragment>',kind==='role'||kind==='muscle'?FIBRES:kind==='bone'?'#include <color_fragment>\n diffuseColor.rgb*=.88+.2*n3(vRest*240.);':'#include <color_fragment>')
    .replace('#include <opaque_fragment>','float rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);outgoingLight+=vec3(.16,.2,.27)*rim;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey=()=>`mv-${kind}`;
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;this.scene.add(mesh);
  this.items.push({id,kind,mesh,mat,color:color.clone(),op:0,glow:0,muscle:m,rest:g.getAttribute('position').array as Float32Array,w,mid,grow});
 }
 private addBlood(){
  for(const f of this.data.flows){
   const c=new T.CatmullRomCurve3(f.line.map(p=>new T.Vector3(p[0],p[1],p[2])),false,'centripetal'),N=140,pts:number[][]=[];
   for(let i=0;i<=N;i++){const u=i/N*(f.line.length-1),k=Math.min(f.line.length-2,Math.floor(u)),x=u-k,p=c.getPoint(i/N);pts.push([p.x,p.y,p.z,f.line[k][3]*(1-x)+f.line[k+1][3]*x,f.line[k][4]*(1-x)+f.line[k+1][4]*x]);}
   const mesh=new T.InstancedMesh(new T.SphereGeometry(.0029,10,8),new T.MeshBasicMaterial({color:f.kind==='artery'?LEGEND.artery:LEGEND.vein,toneMapped:false,transparent:true}),30);
   mesh.frustumCulled=false;mesh.renderOrder=9;mesh.visible=false;this.scene.add(mesh);this.flows.push({mesh,pts,dir:f.kind==='artery'?1:-1,phase:0});
  }
 }
 /** A small dumbbell for the palm, shown only while the arm is let down slowly. */
 private addWeight(){
  const mat=new T.MeshStandardMaterial({color:'#5b6b7a',roughness:.45,metalness:.55}),bar=new T.Mesh(new T.CylinderGeometry(.0085,.0085,.13,20),mat);
  this.weight.add(bar);for(const s of [-1,1])for(const [r,x] of [[.031,.055],[.024,.071]]){const d=new T.Mesh(new T.CylinderGeometry(r,r,.016,32),mat);d.position.y=s*x;this.weight.add(d);}
  this.weight.visible=false;this.scene.add(this.weight);
 }

 // ---------- controls ----------
 setMove(m:Move){if(m===this.move)return;this.move=m;this.restart();this.wake();if(this.ready)this.frame(this.reduced?0:800);}
 /** A few words beside the ring until the hand has been taken once. */
 setHint(text:string|null){this.grip.replaceChildren();if(text&&!this.held){const s=document.createElement('span');s.textContent=text;this.grip.append(s);}}
 setLayer(l:Layer){this.layer=l;this.wake();}
 /** From the slider or a button: 0-1 along the current movement. */
 setAt(v:number){this.intro=-1;this.want[this.move]=clamp01(v);this.touched();this.wake();}
 setReduced(on:boolean){this.reduced=on;this.rig.momentum=!on;this.wake();}
 setInsets(i:Insets){
  const o=this.insets,moved=Math.abs(i.bottom-o.bottom)>3||i.left!==o.left||i.right!==o.right;this.insets=i;this.rig.setInsets(i);this.wake();
  if(moved&&this.ready)this.frame(performance.now()-this.framed<900||this.reduced?0:350);
 }
 focus(ids:string[]){this.focused=ids;this.wake();}
 /** Quiz: one movement over and over, in neutral colours until `show`. null = back to the free arm. */
 play(motion:Motion|null,show=false){
  this.wake();
  if(!motion){this.quizzing=false;this.quiz=null;this.weight.visible=false;this.restart();return;}
  if(this.quiz?.motion===motion){this.quiz.shown=show;return;}
  const first=!this.quizzing;this.quizzing=true;this.intro=-1;this.drag=null;this.quiz={motion,t:0,shown:show};
  const m:Move=motion==='back'||motion==='front'?'turn':'bend';if(m!==this.move||first){this.move=m;if(this.ready)this.frame(this.reduced||first?0:700);}
 }
 private restart(){
  this.want.turn=0;this.want.bend=this.move==='turn'?HANG:.04;this.lowering=false;
  if(this.reduced){this.want[this.move]=this.move==='turn'?.5:.45;this.intro=-1;}else this.intro=this.held?-1:0;
  if(!this.ready){this.at={...this.want};}
 }
 private touched(){this.held=true;this.grip.replaceChildren();this.grip.classList.add('is-known');}
 private frame(ms:number){
  const v=VIEW[this.move],box=new T.Box3(new T.Vector3(...v.box[0] as [number,number,number]),new T.Vector3(...v.box[1] as [number,number,number]));
  this.framed=performance.now();this.rig.setBounds(box);this.rig.flyTo(this.rig.fitUpright(box,v.yaw,v.pitch,v.margin),this.reduced?0:ms);this.wake();
 }
 private wake=()=>{this.busy=performance.now()+1600;};

 // ---------- taking the hand ----------
 private pose():Pose{return poseAt(this.data.joint,this.at.bend,this.at.turn);}
 /** Along the hand: 0 = wrist, 1 = its middle, 2 = fingertips. */
 private hand(k:number){const j=this.data.joint;return place(j,add(j.wrist,sub(this.palm,j.wrist),k),1,1,this.pose());}
 private screen(p:P3){const v=new T.Vector3(p[0],p[1],p[2]).project(this.camera);return [(v.x+1)/2*this.host.clientWidth,(1-v.y)/2*this.host.clientHeight] as const;}
 private point(e:PointerEvent){const r=this.host.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top] as const;}
 /** The finger's angle around the elbow, on the plane the forearm swings in; null when that plane is seen edge-on. */
 private angle(x:number,y:number):number|null{
  const j=this.data.joint,ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(x/this.host.clientWidth*2-1,1-y/this.host.clientHeight*2),this.camera);
  const o=ray.ray.origin.toArray() as [number,number,number],d=ray.ray.direction.toArray() as [number,number,number],along=dot(d,j.axis);if(Math.abs(along)<.35)return null;
  const hit=add(o,d,dot(sub(this.hand(1),o),j.axis)/along),v=sub(hit,j.elbow),flat=(a:P3)=>add(a,j.axis,-dot(a,j.axis)),f=flat(j.fore),h=flat(v);
  return Math.atan2(dot(cross(f,h),j.axis),dot(f,h));
 }
 private down=(e:PointerEvent)=>{
  if(!this.ready||this.quizzing||this.drag||e.button>0)return;
  const [x,y]=this.point(e),a=this.screen(this.hand(0)),b=this.screen(this.hand(2)),dx=b[0]-a[0],dy=b[1]-a[1],t=clamp01(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1));
  if(Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)>46)return;
  e.stopPropagation();this.host.setPointerCapture(e.pointerId);this.intro=-1;this.want={...this.at};
  this.drag={id:e.pointerId,x,y,from:this.at[this.move],angle:this.move==='bend'?this.angle(x,y):null};
  this.grip.classList.add('is-held');this.touched();this.events.onTouch();this.wake();
 };
 private drags=(e:PointerEvent)=>{
  const g=this.drag;if(!g||e.pointerId!==g.id)return;const [x,y]=this.point(e),r=range(this.data.joint);let v:number;
  if(this.move==='turn'){const side=Math.cos(this.rig.pose.yaw)>=0?1:-1;v=g.from+(x-g.x)*side/Math.min(230,Math.max(150,this.host.clientWidth*.46));}
  else{const a=g.angle===null?null:this.angle(x,y);let d=a===null||g.angle===null?-(y-g.y)/(this.host.clientHeight*.22):a-g.angle;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;v=g.from+d/(r.bend[1]-r.bend[0]);}
  const next=clamp01(v),was=this.want[this.move];if((next===0||next===1)&&next!==was)this.events.onTouch();this.want[this.move]=next;this.wake();
 };
 private drop=(e:PointerEvent)=>{if(this.drag?.id===e.pointerId){this.drag=null;this.grip.classList.remove('is-held');this.wake();}};

 /** The muscle under the finger, on the arm as it stands now; near misses count for thin ones. */
 private pick(x:number,y:number):string|null{
  if(!this.ready)return null;
  const pose=this.pose(),j=this.data.joint,list=this.items.filter(i=>i.muscle&&i.op>.6&&(!this.quizzing||i.kind==='role')).map(i=>{
   const n=i.w.length/4,p=new Float32Array(n*3);
   for(let k=0;k<n;k++){const a:P3=[i.rest[k*3],i.rest[k*3+1],i.rest[k*3+2]],wb=i.w[k*4],wt=i.w[k*4+1];
    const q=i.mid?placeMuscle(j,i.muscle!,a,[i.mid[k*3],i.mid[k*3+1],i.mid[k*3+2]],wb,wt,i.w[k*4+3],pose,i.grow.value):place(j,a,wb,wt,pose);p[k*3]=q[0];p[k*3+1]=q[1];p[k*3+2]=q[2];}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(i.mesh.geometry.getIndex());g.computeBoundingSphere();const m=new T.Mesh(g,PICK);m.userData.id=i.id;return m;});
  const ray=new T.Raycaster(),hit=(dx:number,dy:number)=>{ray.setFromCamera(new T.Vector2((x+dx)/this.host.clientWidth*2-1,1-(y+dy)/this.host.clientHeight*2),this.camera);return ray.intersectObjects(list,false)[0]?.object.userData.id as string|undefined;};
  let id=hit(0,0);for(const r of [9,17]){if(id)break;for(let a=0;a<8&&!id;a++)id=hit(Math.cos(a*Math.PI/4)*r,Math.sin(a*Math.PI/4)*r);}
  for(const m of list)m.geometry.dispose();return id??null;
 }

 // ---------- loop ----------
 private visibility=()=>{cancelAnimationFrame(this.raf);if(!document.hidden&&this.ready&&!this.disposed){this.last=performance.now();this.wake();this.raf=requestAnimationFrame(this.loop);}};
 private loop=(now:number)=>{
  if(this.disposed)return;this.raf=requestAnimationFrame(this.loop);
  const dt=Math.min(.05,Math.max(0,(now-this.last)/1000));this.last=now;
  // A still arm costs nothing: frames are drawn only while something changes.
  if(now>this.busy&&this.layer!=='blood'&&!this.drag&&!this.quiz&&this.intro<0)return;
  this.step(dt);
 };
 private step(dt:number){
  this.clock+=dt;this.act(dt);
  const before=this.at[this.move],k=this.reduced||this.drag?1-Math.exp(-dt*(this.drag?26:60)):1-Math.exp(-dt*10);
  for(const m of ['bend','turn'] as const){const d=this.want[m]-this.at[m];this.at[m]+=Math.abs(d)<.0004?d:d*k;if(Math.abs(d)>.0004)this.wake();}
  const v=dt>0?(this.at[this.move]-before)/dt:0;this.speed+=(v-this.speed)*(1-Math.exp(-dt*9));
  const pose=this.pose();this.u.uBend.value=pose.bend;this.u.uTurn.value=pose.turn;
  // On the way down the muscles that lifted the hand let it out bit by bit.
  if(this.move==='bend'){if(this.speed<-.05)this.lowering=true;else if(this.speed>.04||this.at.bend<.12)this.lowering=false;}else this.lowering=false;
  this.warm(dt);this.paint(dt,false);this.flowing(dt,pose);
  if(this.weight.visible)this.hold(pose);
  this.rig.update(dt);
  const g=this.screen(this.hand(.95));this.grip.style.transform=`translate(${g[0].toFixed(1)}px,${g[1].toFixed(1)}px)`;this.grip.style.opacity=this.quizzing?'0':'1';this.grip.dataset.move=this.move;
  this.renderer.render(this.scene,this.camera);
  const at=this.at[this.move],say=`${at.toFixed(2)}${this.lowering}${!!this.drag}`;if(say!==this.said&&!this.quizzing){this.said=say;this.events.onState({at,lowering:this.lowering,dragging:!!this.drag});}
 }
 /** The welcome (the arm shows once what it does) and the quiz's movements. */
 private act(dt:number){
  if(this.intro>=0){
   this.intro+=dt;const t=this.intro-.7,top=this.move==='bend'?.62:.8,rest=this.move==='bend'?.3:0;if(t>0)this.want[this.move]=t<1.3?.04+(top-.04)*ease(t/1.3):t<1.7?top:t<3?top+(rest-top)*ease((t-1.7)/1.3):rest;
   if(t>3)this.intro=-1;
  }
  const q=this.quiz;if(!q)return;q.t+=dt;
  const S:Record<Motion,{from:number;to:number;s:number}>={bend:{from:.03,to:.86,s:1.5},push:{from:.86,to:.02,s:1.1},lower:{from:.72,to:.1,s:3.4},back:{from:0,to:1,s:1.5},front:{from:1,to:0,s:1.5}};
  const {from,to,s}=S[q.motion],wait=.5,hold=1.5,total=wait+s+hold,t=q.t%total,f=this.reduced?(t<total/2?0:1):ease(clamp01((t-wait)/s)),m=this.move,at=from+(to-from)*f;
  this.want[m]=at;this.at[m]=at;this.want[m==='bend'?'turn':'bend']=m==='bend'?0:HANG;this.at[m==='bend'?'turn':'bend']=this.want[m==='bend'?'turn':'bend'];
  // Back to the start behind a short dip, so the way back isn't mistaken for the movement.
  this.veil.style.opacity=this.reduced?'0':String(.86*Math.max(clamp01((t-total+.22)/.2),clamp01((.24-t)/.22)));
  this.weight.visible=q.motion==='lower';
 }
 private warm(dt:number){
  const h=this.heat,up=(k:'flex'|'up'|'down',on:number)=>{h[k]=clamp01(h[k]+dt*(on*.75-h[k]*(on>.02?.1:.16)));};
  const v=Math.abs(this.speed),b=this.at.bend;
  up('flex',this.move==='bend'?Math.min(1,(b>.15?b*.5:0)+v*.5):0);up('up',this.move==='turn'&&this.speed<-.03?Math.min(1,.35+v):0);up('down',this.move==='turn'&&this.speed>.03?Math.min(1,.35+v):0);
  const most=Math.max(h.flex,h.up,h.down);h.flow+=((.09+.4*most)-h.flow)*(1-Math.exp(-dt*2));if(this.layer==='warmth'&&most>.01)this.busy=Math.max(this.busy,performance.now()+300);
 }
 private hold(pose:Pose){
  const j=this.data.joint,o=add(this.palm,[0,0,1],.03),p=place(j,o,1,1,pose),side=around(around([1,0,0],[0,0,0],j.pivot,pose.turn),[0,0,0],j.axis,pose.bend);
  this.weight.position.set(...p);this.weight.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(...side).normalize());
 }
 /** Colours and see-through, eased towards what the layer and the movement ask for. */
 private paint(dt:number,now:boolean){
  const k=now?1:1-Math.exp(-dt*7),move=this.move,f=this.at[move],hidden=this.quizzing&&!this.quiz?.shown,layer=this.quizzing?'muscles':this.layer,tmp=this.tmp;let calm=true;
  for(const i of this.items){
   let op=1,glow=0;const base=i.kind==='muscle'?COLOR.other:i.kind==='role'?COLOR.muscle:BONES[i.id]??COLOR.bone;tmp.set(base);
   if(i.kind==='far')op=.15;
   else if(i.kind==='vessel')op=layer==='blood'?.6:0;
   else if(i.id==='membrane')op=layer==='bones'?.32:0;
   else if(i.kind==='bone'){if(layer==='bones'&&(i.id==='ulna'||i.id==='radius'))tmp.set(i.id==='ulna'?(move==='bend'?COLOR.radius:COLOR.ulna):COLOR.radius);}
   else{
    const m=i.muscle!,acts=works(m.jobs,move)&&!(move==='turn'&&m.span&&!m.jobs.includes('up')),deep=move==='turn'&&!m.shoulder;
    if(layer==='bones')op=.045;
    else if(layer==='blood')op=acts?.24:.09;
    else if(this.quizzing)op=i.kind==='role'?1:.07;
    else op=acts?1:deep?(i.kind==='role'?.16:.07):1;
    if(this.quizzing){if(!hidden){const did=m.jobs.includes(DOES[this.quiz!.motion]);tmp.set(did?COLOR.hot:COLOR.other);glow=did?.2:0;}}
    else if(acts&&layer==='muscles'){const s=tension(m.jobs,move,f);tmp.lerp(LERP.set(s>0?COLOR.shorter:COLOR.longer),Math.min(1,.12+Math.abs(s)*1.15));glow=Math.max(0,s)*.16;}
    else if(layer==='warmth'){if(!acts||m.jobs.includes('extend'))tmp.set(COLOR.other);const h=!acts?0:m.jobs.includes('flex')&&move==='bend'?this.heat.flex:m.jobs.includes('up')?this.heat.up:m.jobs.includes('down')?this.heat.down:0;tmp.lerp(LERP.set(COLOR.hot),Math.min(1,h*1.25));glow=h*.2;}
    if(this.focused.includes(i.id)){op=1;glow+=.14+(this.reduced?0:.06*Math.sin(this.clock*4));tmp.lerp(LERP.set('#ffffff'),.1);}else if(this.focused.length)tmp.multiplyScalar(.42);
    // The palm's muscles swell a little as they shorten.
    const g=move==='turn'&&acts?tension(m.jobs,'turn',f)*.09:0;i.grow.value+=(g-i.grow.value)*k;
   }
   if(Math.abs(op-i.op)>.004)calm=false;
   i.op+=(op-i.op)*k;if(Math.abs(op-i.op)<.004)i.op=op;i.mat.color.lerp(tmp,k);i.glow+=(glow-i.glow)*k;i.mat.emissive.copy(i.mat.color);i.mat.emissiveIntensity=i.glow;
   i.mat.opacity=i.op;i.mesh.visible=i.op>.012;const solid=i.op>.97;i.mat.depthWrite=solid;if(i.mat.transparent===solid){i.mat.transparent=!solid;i.mat.needsUpdate=true;}
   i.mesh.renderOrder=solid?0:i.kind==='far'?1:i.kind==='vessel'?4:5;
  }
  if(!calm)this.wake();
 }
 private flowing(dt:number,pose:Pose){
  const on=this.layer==='blood'&&!this.quizzing,j=this.data.joint,M=new T.Matrix4(),beat=this.reduced?1:.7+.9*Math.max(0,Math.sin(this.clock*(5+4*this.heat.flex)));
  for(const f of this.flows){
   f.mesh.visible=on;if(!on)continue;f.phase=(f.phase+dt*this.heat.flow*(f.dir>0?beat:1)*(this.reduced?.5:1))%1;
   for(let i=0;i<f.mesh.count;i++){let u=(i/f.mesh.count+f.phase)%1;if(f.dir<0)u=1-u;const x=u*(f.pts.length-1),a=Math.min(f.pts.length-2,Math.floor(x)),t=x-a,p=f.pts[a],q=f.pts[a+1],l=(n:number)=>p[n]*(1-t)+q[n]*t;
    M.setPosition(...place(j,[l(0),l(1),l(2)],l(3),l(4),pose));f.mesh.setMatrixAt(i,M);}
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
 get debug(){return {triangles:this.renderer.info.render.triangles,calls:this.renderer.info.render.calls,at:{...this.at},grip:this.screen(this.hand(.95)),heat:{...this.heat},yaw:(y:number,p=.05)=>{this.rig.flyTo({...this.rig.pose,yaw:y,pitch:p},0);this.wake();},
  find:(role:string)=>{const i=this.items.find(x=>x.muscle?.role===role);if(!i)return null;const m=i.muscle!,k=14,p=placeMuscle(this.data.joint,m,m.mid[k],m.mid[k],m.follow[k][0],m.follow[k][1],k/28,this.pose());return this.screen(p);}};}
}
const BONES:Record<string,string>={humerus:COLOR.bone,ulna:COLOR.bone,radius:COLOR.bone,hand:COLOR.bone,girdle:'#c9c1b0',membrane:'#cfd8dc',body:COLOR.far,arteries:COLOR.artery,veins:COLOR.vein};
/** The job behind each of the quiz's movements: letting a weight down is the work of the muscles that lift it. */
const DOES:Record<Motion,Job>={bend:'flex',push:'extend',lower:'flex',back:'down',front:'up'};
const LERP=new T.Color(),PICK=new T.MeshBasicMaterial({side:T.DoubleSide});
