import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {CameraRig, type Insets} from '../camera-rig';

// The 3D stage every organ room (except the heart, which has its own) is built on. A room describes its organ as data:
// named parts, the levels you dig through, where it is cut, and optional microscopic worlds; anything that moves on its
// own (light rays, sound, filtered blood, breath) is an `Effect`. No React here.

/** What a room's screen needs from its 3D view. HeartScene implements it too. */
export interface OrganScene {
 setLevel(id:string,instant?:boolean):void;
 /** 0 = whole, 1 = cut through; null = the level's own cut. */
 setCut(v:number|null):void;
 /** The journey (blood, light, sound, air) is running. */
 setFlow(on:boolean):void;
 /** Which journey step is on show, or null outside the journey. */
 setStep(n:number|null):void;
 /** A value from the room's own Play tab. */
 setControl(name:string,v:number):void;
 setReduced(on:boolean):void;
 setInsets(i:Insets):void;
 focus(id:string|null,move?:boolean):void;
 dispose():void;
}
export interface SceneEvents {
 onTap:(id:string|null)=>void;onReady:()=>void;onError:(message:string)=>void;
 /** Something worth a sound or a haptic happened (a heartbeat, a breath). */
 onPulse?:(second:boolean)=>void;
 /** Every frame: the room's own clock and rate, for live traces. */
 onClock?:(t:number,rate:number)=>void;
}
export interface SceneOptions {dpr:number;reduced:boolean}

export interface View {yaw:number;pitch:number;margin?:number;
 /** Frame these parts instead of the whole organ, or an exact box. */ on?:string[];box?:[number[],number[]]}
export interface PartDef {color:string;
 /** wall: closed solid, painted flat where cut. thin: membranes, drawn from both sides. vessel: tubes, never cut. */
 kind?:'wall'|'thin'|'vessel';roughness?:number;
 /** Colour of the cut face. */ flesh?:string;
 /** Passed to the room's `move()` as `k`, to tell parts apart. 0 = doesn't move. */ move?:number;
 /** Shift of the cut for this part: a large value keeps it whole. */ cutShift?:number;
 /** Can't be tapped. */ mute?:boolean}
export interface Level {id:string;
 /** Draw this microscopic world instead of the organ. */ micro?:string;
 /** 1 = solid, 0 = gone, between = glass. Parts not listed use `rest` (default 1). */
 look?:Record<string,number>;rest?:number;cut?:number;view?:View}
/** What moves, each frame. */
export interface Frame {dt:number;t:number;level:string;
 /** Eased 0–1: how much the journey is on. */ flow:number;step:number|null;reduced:boolean;control:Readonly<Record<string,number>>}
export interface Effect {update?(f:Frame):void;focus?(id:string|null):void;
 /** Tap test before the organ's own parts; undefined = not mine. */ pick?(ray:T.Raycaster,level:string):string|null|undefined;
 dispose?():void}
/** A microscopic world: its own group, framing and motion. */
export interface MicroWorld {group:T.Group;box:T.Box3;yaw:number;pitch:number;margin:number;
 update(f:Frame):void;focus(id:string|null):void;pick(r:T.Raycaster):string|null}
export interface GroupInfo {center:number[];box:number[][]}
export interface StageApi {world:T.Group;groups:Record<string,GroupInfo>;data:Record<string,unknown>;events:SceneEvents;
 geometry(id:string):T.BufferGeometry|undefined;setLook(id:string,v:number|null):void}
export interface OrganModel {
 /** public/atlas/male/rooms/<file>.glb and .json */ file:string;
 parts:Record<string,PartDef>;levels:Level[];view:View;
 cut?:{normal:[number,number,number];from:number;to:number};
 /** Overrides while the journey or the Play tab is on. */ flowLook?:Record<string,number>;
 /** Framing while the journey or a Play tab that sets `play` is on, for levels that don't leave the organ. */ flowView?:View;
 micro?:Record<string,()=>MicroWorld>;
 /** GLSL defining `vec3 move(vec3 p,float k)`, applied to every part with `move`, plus its uniforms. */
 deform?:{glsl:string;uniforms:Record<string,T.IUniform>};
 effects?:(api:StageApi)=>Effect[];
 light?:{key?:string;rim?:string}}

const v3=(a:number[])=>new T.Vector3(a[0],a[1],a[2]);
interface PartMesh {id:string;def:PartDef;solid:T.Mesh;glass:T.Mesh;alpha:number;target:number;glow:number;glowTarget:number;sync:()=>void}

export class OrganStage implements OrganScene {
 private renderer:T.WebGLRenderer;private scene=new T.Scene();private world=new T.Group();private camera=new T.PerspectiveCamera(32,1,.01,60);
 private rig:CameraRig;private parts=new Map<string,PartMesh>();private groups:Record<string,GroupInfo>={};private bounds=new T.Box3();
 private observer:ResizeObserver;private raf=0;private last=0;private clock=0;private disposed=false;private ready=false;
 private uniforms={uCutN:{value:new T.Vector3(0,0,1)},uCut:{value:1e3}};
 private effects:Effect[]=[];private micro=new Map<string,MicroWorld>();private stage='';private level:Level;private next:Level|null=null;private fade=0;private veil:HTMLElement;
 private cut=0;private cutTarget=0;private cutManual:number|null=null;private flow=0;private flowTarget=0;private step:number|null=null;
 private control:Record<string,number>={};private forced:Record<string,number>={};private reduced:boolean;private readonly dpr:number;
 private insets:Insets={left:0,right:0,bottom:0};private framedAt=0;private reframe:(()=>void)|null=null;

 constructor(private host:HTMLElement,private events:SceneEvents,opts:SceneOptions,private model:OrganModel){
  this.level=model.levels[0];this.reduced=opts.reduced;this.dpr=Math.min(window.devicePixelRatio||1,opts.dpr);
  const r=this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  r.setPixelRatio(this.dpr);r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=.92;
  host.appendChild(r.domElement);r.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none';
  this.veil=document.createElement('div');this.veil.className='hr-veil';host.appendChild(this.veil);
  r.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!this.disposed)events.onError('context');});
  const pmrem=new T.PMREMGenerator(r),room=new RoomEnvironment();this.scene.environment=pmrem.fromScene(room,.04).texture;room.dispose();pmrem.dispose();
  this.scene.add(new T.HemisphereLight(0xffffff,0x30302e,.75));
  const key=new T.DirectionalLight(model.light?.key??'#fff3e8',2.5);key.position.set(-2,3,3.4);this.scene.add(key);
  const rim=new T.DirectionalLight(model.light?.rim??'#ffd0b8',1.5);rim.position.set(2.4,1.2,-3);this.scene.add(rim);
  this.scene.add(this.world);
  this.rig=new CameraRig(this.camera,r.domElement,{onTap:(x,y)=>this.tap(x,y),onDoubleTap:()=>this.frame(),onTwoFingerDoubleTap:()=>this.frame()});
  this.rig.momentum=!this.reduced;
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
  document.addEventListener('visibilitychange',this.visibility);
  void this.load();
 }
 private async load(){
  const m=this.model;
  try{
   const [gltf,data]=await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`atlas/male/rooms/${m.file}.glb`),
    fetch(`atlas/male/rooms/${m.file}.json`).then(r=>{if(!r.ok)throw new Error(m.file+'.json');return r.json() as Promise<{groups:Record<string,GroupInfo>}&Record<string,unknown>>;}),
   ]);
   if(this.disposed)return;
   this.groups=data.groups;
   gltf.scene.updateMatrixWorld(true);
   gltf.scene.traverse(o=>{
    const x=o as T.Mesh;if(!x.isMesh)return;
    const id=x.name in m.parts?x.name:x.parent?.name??'';if(id in m.parts)this.addPart(id,m.parts[id],plain(x.geometry,x.matrixWorld));
   });
   for(const id of Object.keys(m.parts)){const g=this.groups[id];if(g)this.bounds.union(new T.Box3(v3(g.box[0]),v3(g.box[1])));}
   if(m.cut)this.uniforms.uCutN.value.set(...m.cut.normal).normalize();
   this.effects=m.effects?.({world:this.world,groups:this.groups,data,events:this.events,geometry:id=>this.parts.get(id)?.solid.geometry,
    setLook:(id,v)=>{if(v===null)delete this.forced[id];else this.forced[id]=v;this.apply(false);}})??[];
   for(const [k,f] of Object.entries(m.micro??{})){const w=f();w.group.visible=false;this.scene.add(w.group);this.micro.set(k,w);}
   this.stage=this.level.micro??'';this.show();
   this.apply(true);this.frame(0,true);this.ready=true;this.last=performance.now();
   this.raf=requestAnimationFrame(this.loop);this.events.onReady();if(!this.reduced)this.frame(1400);
  }catch(e){if(!this.disposed)this.events.onError(String((e as Error)?.message??e));}
 }
 private patch(m:T.Material,def:PartDef,frag:(s:string)=>string,extra:Record<string,T.IUniform>,glass:boolean){
  const d=def.move?this.model.deform:undefined;
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,this.uniforms,extra,d?.uniforms??{},{uMoveK:{value:def.move??0},uShift:{value:def.cutShift??0}});
   s.vertexShader='varying vec3 vRest;uniform float uMoveK;\n'+(d?d.glsl+'\n':'')+(glass?'varying vec3 vN2,vV2;\n':'')+s.vertexShader
    .replace('#include <begin_vertex>',`vRest=position;vec3 transformed=${d?'move(position,uMoveK)':'position'};`)
    .replace('#include <project_vertex>','#include <project_vertex>\n'+(glass?'vN2=normalMatrix*normal;vV2=-mvPosition.xyz;':''));
   s.fragmentShader='varying vec3 vRest;uniform vec3 uCutN;uniform float uCut,uShift;\n'+(glass?'varying vec3 vN2,vV2;\n':'')+frag(s.fragmentShader).replace('#include <clipping_planes_fragment>',def.kind==='vessel'?'':'if(dot(vRest,uCutN)>uCut+uShift)discard;');
  };
  m.customProgramCacheKey=()=>`st-${this.model.file}-${glass}-${def.kind??'wall'}-${!!d}`;
 }
 private addPart(id:string,def:PartDef,geometry:T.BufferGeometry){
  const color=new T.Color(def.color),glow={value:0},alpha={value:1},kind=def.kind??'wall';
  const solidMat=new T.MeshStandardMaterial({color,roughness:def.roughness??.46,metalness:.02,side:T.DoubleSide,envMapIntensity:.8});
  const flesh=def.flesh?new T.Color(def.flesh):color.clone().lerp(new T.Color('#ffd9c4'),.35);
  // Through the cut, a closed part shows its back faces: painted flat, it looks solid.
  this.patch(solidMat,def,f=>'uniform float uGlow;uniform vec3 uFlesh;\n'+f.replace('#include <opaque_fragment>',(kind==='wall'?'if(!gl_FrontFacing)outgoingLight=uFlesh*.95;\n':'')
   +'float rimG=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.5);outgoingLight+=vec3(.20,.15,.13)*rimG*.4;outgoingLight=mix(outgoingLight,outgoingLight*vec3(.25,.75,.8)+vec3(.0,.20,.24)+vec3(.2,.7,.75)*rimG,uGlow*.62);\n#include <opaque_fragment>'),{uGlow:glow,uFlesh:{value:flesh}},false);
  const glassMat=new T.MeshBasicMaterial({color:color.clone().lerp(new T.Color('#ffffff'),.3),transparent:true,depthWrite:false,side:T.FrontSide});
  this.patch(glassMat,def,f=>'uniform float uGlass,uGlow;\n'+f.replace('#include <opaque_fragment>','float fr=pow(1.-clamp(abs(dot(normalize(vN2),normalize(vV2))),0.,1.),2.2);diffuseColor.a=clamp(uGlass*(.35+3.2*fr)+uGlow*(.12+.5*fr),0.,.85);outgoingLight=mix(outgoingLight,vec3(.45,.92,.98),uGlow*.7);\n#include <opaque_fragment>'),{uGlass:alpha,uGlow:glow},true);
  const solid=new T.Mesh(geometry,solidMat),glass=new T.Mesh(geometry,glassMat);
  solid.frustumCulled=glass.frustumCulled=false;glass.renderOrder=4;solid.userData.id=id;this.world.add(solid,glass);
  const p:PartMesh={id,def,solid,glass,alpha:1,target:1,glow:0,glowTarget:0,sync:()=>{glow.value=p.glow;alpha.value=p.alpha;solid.visible=p.alpha>.97;glass.visible=p.alpha>.004&&!solid.visible;}};
  this.parts.set(id,p);
 }

 // ---------- controls ----------
 setLevel(id:string,instant=false){
  const l=this.model.levels.find(x=>x.id===id);if(!l||(l===this.level&&!this.next))return;
  this.cutManual=null;if(!this.ready){this.level=l;return;}
  // Into or out of the microscope: a short dip to dark hides the change of world.
  if((l.micro??'')!==this.stage&&!instant&&!this.reduced){this.next=l;this.fade=Math.max(this.fade,.001);return;}
  this.enter(l);
 }
 private show(){this.world.visible=!this.stage;for(const [k,w] of this.micro)w.group.visible=k===this.stage;}
 private enter(l:Level){this.level=l;const changed=(l.micro??'')!==this.stage;this.stage=l.micro??'';this.show();this.apply(changed);if(changed)this.frame(0,true);this.frame(this.reduced?0:900);}
 setCut(v:number|null){this.cutManual=v;this.apply(false);}
 setFlow(on:boolean){const was=this.wide();this.flowTarget=on?1:0;this.apply(false);this.rewide(was);}
 private rewide(was:boolean){if(this.ready&&was!==this.wide()&&this.model.flowView)this.frame(this.reduced?0:900);}
 setStep(n:number|null){this.step=n;}
 setControl(name:string,v:number){const was=this.wide();this.control[name]=v;if(name==='play')this.rewide(was);}
 setReduced(on:boolean){this.reduced=on;this.rig.momentum=!on;}
 /** The panel often changes height just after a level or part opens: that framing is redone for the space really free. */
 setInsets(i:Insets){
  const o=this.insets,moved=Math.abs(i.bottom-o.bottom)>3||i.left!==o.left||i.right!==o.right;this.insets=i;this.rig.setInsets(i);
  if(moved&&this.ready&&performance.now()-this.framedAt<900)this.reframe?.();
 }
 focus(id:string|null,move=true){
  for(const p of this.parts.values())p.glowTarget=p.id===id?1:0;
  for(const e of this.effects)e.focus?.(id);for(const w of this.micro.values())w.focus(id);
  if(!move)return;
  const here=id&&!this.stage&&this.groups[id];this.framedAt=performance.now();
  this.reframe=here?()=>this.lookAt(id):()=>this.frame(500);if(here)this.lookAt(id);
 }
 private boxOf(ids:string[]){const b=new T.Box3();for(const id of ids){const g=this.groups[id];if(g)b.union(new T.Box3(v3(g.box[0]),v3(g.box[1])));}return b.isEmpty()?this.bounds:b;}
 private lookAt(id:string){
  const b=this.boxOf([id]),size=this.bounds.getSize(new T.Vector3()).length();b.expandByScalar(size*.09);
  const f=this.rig.fit(b,this.rig.pose.yaw,this.rig.pose.pitch,1.2);f.target.lerp(this.bounds.getCenter(new T.Vector3()),.2);this.rig.flyTo(f,this.reduced?0:600);
 }
 private wide(){return !this.stage&&(this.flowTarget>0||this.control.play>0);}
 private frame(ms=700,far=false){
  if(!far){this.framedAt=performance.now();this.reframe=()=>this.frame(500);}
  const w=this.micro.get(this.stage),v=(this.wide()&&this.model.flowView)||this.level.view||this.model.view,box=w?w.box:v.box?new T.Box3(v3(v.box[0]),v3(v.box[1])):v.on?this.boxOf(v.on):this.bounds;
  this.rig.setBounds(w?w.box:this.bounds);
  const f=w?this.rig.fit(box,w.yaw,w.pitch,w.margin):this.rig.fit(box,v.yaw,v.pitch,v.margin??1);if(far)f.distance*=1.7;this.rig.flyTo(f,this.reduced?0:ms);
 }
 private apply(instant:boolean){
  const l=this.level;this.cutTarget=this.cutManual??l.cut??0;
  for(const p of this.parts.values()){
   p.target=this.forced[p.id]??(this.flowTarget?this.model.flowLook?.[p.id]:undefined)??l.look?.[p.id]??l.rest??1;if(instant)p.alpha=p.target;}
  if(instant)this.cut=this.cutTarget;
 }
 private tap(x:number,y:number){
  const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(x/this.host.clientWidth*2-1,1-y/this.host.clientHeight*2),this.camera);
  const w=this.micro.get(this.stage);if(w){this.events.onTap(w.pick(ray));return;}
  for(const e of this.effects){const id=e.pick?.(ray,this.level.id);if(id!==undefined){this.events.onTap(id);return;}}
  // Solid parts first, then glass ones; never what the cut has taken away.
  const n=this.uniforms.uCutN.value,c=this.uniforms.uCut.value,test=(min:number,max:number)=>{
   const list=[...this.parts.values()].filter(p=>!p.def.mute&&p.target>min&&p.target<=max).map(p=>p.solid);
   return ray.intersectObjects(list,false).find(i=>{const d=this.model.parts[i.object.userData.id];return d.kind==='vessel'||i.point.dot(n)<=c+(d.cutShift??0);})?.object.userData.id as string|undefined;};
  this.events.onTap(test(.9,2)??test(.12,.9)??null);
 }

 // ---------- loop ----------
 private visibility=()=>{cancelAnimationFrame(this.raf);if(!document.hidden&&this.ready&&!this.disposed){this.last=performance.now();this.raf=requestAnimationFrame(this.loop);}};
 private loop=(now:number)=>{
  if(this.disposed)return;this.raf=requestAnimationFrame(this.loop);
  const dt=Math.min(.05,Math.max(0,(now-this.last)/1000));this.last=now;this.clock+=dt;
  const k=this.reduced?1:1-Math.exp(-dt*6);
  for(const p of this.parts.values()){
   p.alpha+=(p.target-p.alpha)*k;if(Math.abs(p.target-p.alpha)<.012)p.alpha=p.target;
   p.glow+=(p.glowTarget-p.glow)*(1-Math.exp(-dt*9));p.sync();}
  this.cut+=(this.cutTarget-this.cut)*(1-Math.exp(-dt*(this.cutManual!==null?18:4)));
  const c=this.model.cut;this.uniforms.uCut.value=!c||this.cut<.004?1e3:c.from+(c.to-c.from)*this.cut;
  this.flow+=(this.flowTarget-this.flow)*k;
  const f:Frame={dt,t:this.clock,level:this.level.id,flow:this.flow,step:this.step,reduced:this.reduced,control:this.control};
  const w=this.micro.get(this.stage);if(w)w.update(f);
  // Effects keep their clocks running even while a microscopic world is on show.
  for(const e of this.effects)e.update?.(f);
  if(this.next){this.fade=Math.min(1,this.fade+dt*4.5);if(this.fade>=1){const l=this.next;this.next=null;this.enter(l);}}
  else if(this.fade>0)this.fade=Math.max(0,this.fade-dt*3);
  this.veil.style.opacity=String(this.fade);
  this.rig.update(dt);this.renderer.render(this.scene,this.camera);
 };
 private resize(){const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.rig.setSize(w,h);this.rig.setInsets(this.insets);if(this.ready)this.frame(0);}
 dispose(){
  this.disposed=true;cancelAnimationFrame(this.raf);this.observer.disconnect();document.removeEventListener('visibilitychange',this.visibility);this.rig.dispose();for(const e of this.effects)e.dispose?.();
  this.scene.traverse(o=>{const m=o as T.Mesh;if((m as T.Object3D as T.Points).isPoints||m.isMesh||(m as T.Object3D as T.Line).isLine){m.geometry.dispose();for(const x of Array.isArray(m.material)?m.material:[m.material])x.dispose();}});
  this.scene.environment?.dispose();this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();this.veil.remove();
 }
}

/** Un-quantized copy in room space, so every part shares one coordinate system in the shader. */
export function plain(g:T.BufferGeometry,m:T.Matrix4){
 const out=new T.BufferGeometry(),pos=g.getAttribute('position'),nor=g.getAttribute('normal'),P=new Float32Array(pos.count*3),N=new Float32Array(pos.count*3),v=new T.Vector3(),nm=new T.Matrix3().getNormalMatrix(m);
 for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(m).toArray(P,i*3);v.fromBufferAttribute(nor,i).applyMatrix3(nm).normalize().toArray(N,i*3);}
 out.setAttribute('position',new T.BufferAttribute(P,3));out.setAttribute('normal',new T.BufferAttribute(N,3));out.setIndex(g.getIndex());return out;
}

// ---------- helpers shared by the rooms' microscopic worlds ----------
const CYAN=new T.Color('#2fb6c6');
/** Focus = a cyan glow on everything carrying that id; picks return the id of the nearest hit. */
export function tagged(group:T.Group){
 const each=(f:(m:T.Mesh,id:string)=>void)=>group.traverse(o=>{const m=o as T.Mesh;if(m.isMesh&&m.userData.id)f(m,m.userData.id);});
 return {
  focus:(id:string|null)=>each((m,mid)=>{const x=m.material as T.MeshStandardMaterial;if(!x.emissive)return;x.emissive.copy(CYAN);x.emissiveIntensity=mid===id?.38:0;}),
  pick:(r:T.Raycaster):string|null=>{const list:T.Object3D[]=[];each(m=>{if(m.visible)list.push(m);});return r.intersectObjects(list,false)[0]?.object.userData.id??null;},
 };
}
export const std=(color:string,o:T.MeshStandardMaterialParameters={})=>new T.MeshStandardMaterial({color,roughness:.5,envMapIntensity:.8,...o});
/** A fixed pseudo-random sequence, so every visit looks the same. */
export function seeded(seed:number){return()=>(seed=(seed*16807)%2147483647)/2147483647;}
export const smooth=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export const tube=(pts:number[][],r:number,seg=60,radial=12)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],p[1],p[2])),false,'centripetal'),seg,r,radial);
