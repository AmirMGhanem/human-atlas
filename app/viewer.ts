import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {SYSTEMS,type SystemId} from './anatomy';
import {loadSystem,type Atlas} from './atlas';
import {CameraRig,type Insets} from './camera-rig';
import {Picker} from './picker';
import {FRAGMENT_HEAD,MAX_MODESTY_BOXES,MODESTY_DISCARD,VERTEX_HEAD,vertexBody,type SharedUniforms} from './shader-chunks';
import {Stats} from './stats';

const ACCENT=new T.Color('#4DD0E1');
/** What the player knows, on the body (weak-spots map). Lightness differs too, so the three read without red and green. */
export type Tint='weak'|'learning'|'known';
export const TINTS:Record<Tint,string>={weak:'#e5383b',learning:'#ffc24a',known:'#1f9d78'};
/** State texture G for each tint; below the .25 that means "context" to the shader. */
const TINT_G:Record<Tint,number>={weak:16,learning:32,known:48};
/** Opacity of structures dimmed around a selection, and of layers toggled to "faded". */
export const DIM_ALPHA=.35,FADED_ALPHA=.14;

export type LayerState='on'|'faded'|'off';
/** How far exploded parts travel: at amount 1, each part's distance from the group centre grows by this factor. */
const EXPLODE_SPREAD=1.6;
export interface PartView {layer:(system:SystemId)=>LayerState;selected:ReadonlySet<number>|null;
 /** Exploded-view group: drawn solid and tappable whatever its layers; everything else fades back and lets taps through. */
 focus?:ReadonlySet<number>|null;
 /** Supporting structures for the selection (a muscle card's attachment bones): drawn solid with a warm tint whatever
  *  their layer, never dimmed by the selection. */
 context?:ReadonlySet<number>|null;
 /** Parts coloured by how well they are known: drawn solid and tappable whatever their layer. */
 tint?:ReadonlyMap<number,Tint>|null;
 /** When false, parts flagged `intimate: hide` are not drawn or tappable, and `mask` parts are clipped by the modesty boxes. */
 showIntimate:boolean}
export interface ViewerEvents {
 onTap:(part:number)=>void;onDoubleTap:()=>void;onTwoFingerDoubleTap:()=>void;
 onProgress:(loaded:number,total:number)=>void;onReady:(ms:number)=>void;onError:(message:string)=>void;
 /** Whether the camera has come to rest away from the home view (drives the reset button). */
 onAway?:(away:boolean)=>void;
 /** Screen positions of the markers set with setMarkers, after every frame that moved them. */
 onMarkers?:(markers:MarkerScreen[])=>void;
}
/** A point to track on screen (a muscle's origin or insertion). `parts`: structures that may cover it without hiding it. */
export interface Marker {id:string;pos:[number,number,number];part:number;parts:readonly number[]}
/** A place for a pin on a structure, and the side it is seen from. */
export interface Spot {part:number;pos:[number,number,number];yaw:number;pitch:number;parts:number[]}
/** Never closer than this (metres): a pinned structure needs its neighbours around it. */
const SPOT_MIN=.75;
export interface MarkerScreen {id:string;x:number;y:number;visible:boolean}

// Each system has: LOD0 + LOD1 opaque meshes (draw parts with opacity 1), a ghost depth pre-pass and a ghost colour
// pass (both on LOD1) that draw only translucent parts. The pre-pass keeps the nearest translucent surface, so ghosts
// blend once instead of stacking unsorted layers of a merged mesh. State/modesty GLSL lives in shader-chunks.ts.
const GHOST_VERTEX=`${VERTEX_HEAD}
varying vec3 vNormalV;varying vec3 vViewPos;
void main(){
 vec3 pos=position;
 ${vertexBody('pos')}
 vec4 mv=modelViewMatrix*vec4(pos,1.);vViewPos=-mv.xyz;vNormalV=normalize(normalMatrix*normal);
 gl_Position=projectionMatrix*mv;
}`;
const GHOST_DEPTH_FRAGMENT=`${FRAGMENT_HEAD}void main(){if(vPart.r<.5||vPart.b>.996)discard;${MODESTY_DISCARD}gl_FragColor=vec4(0.);}`;
const GHOST_COLOR_FRAGMENT=`${FRAGMENT_HEAD}varying vec3 vNormalV;varying vec3 vViewPos;uniform vec3 color;
void main(){
 if(vPart.r<.5||vPart.b>.996)discard;
 ${MODESTY_DISCARD}
 vec3 n=normalize(vNormalV),v=normalize(vViewPos);
 float fres=pow(1.-abs(dot(n,v)),2.);
 float light=.5+.5*abs(dot(n,normalize(vec3(-.3,.6,.75))));
 vec3 col=color*light+vec3(.9,.95,1.)*fres*.18;
 gl_FragColor=vec4(col,clamp(vPart.b*(.6+.9*fres),0.,1.));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

interface SystemMeshes {full:T.Mesh;low?:T.Mesh;ghostDepth:T.Mesh;ghostColor:T.Mesh;pick:T.Mesh;opaque:boolean;ghost:boolean;pickable:boolean}

export class Viewer {
 readonly renderer:T.WebGLRenderer;
 readonly camera=new T.PerspectiveCamera(32,1,.01,50);
 readonly rig:CameraRig;
 private scene=new T.Scene();
 private stateWidth:number;private offsetData:Float32Array<ArrayBuffer>;private offsetTexture:T.DataTexture;private stateData:Uint8Array<ArrayBuffer>;private stateTexture:T.DataTexture;private flagsTexture:T.DataTexture;
 private uniforms:SharedUniforms;
 private picker:Picker;private stats:Stats|null=null;
 private materials:T.Material[]=[];private ghostDepthMaterial:T.ShaderMaterial;
 private systems=new Map<SystemId,SystemMeshes>();
 private disposed=false;private dirty=true;private frame=0;private ready=false;private last=performance.now();
 private observer:ResizeObserver;private view:PartView={layer:()=>'on',selected:null,showIntimate:false};
 private body=new T.Box3();private placed=false;
 /** full = LOD 0 always; low = LOD 1 always; auto = LOD 1 while the camera moves, LOD 0 at rest. */
 lod:'full'|'low'|'auto'='auto';

 constructor(private host:HTMLElement,private atlas:Atlas,private events:ViewerEvents,opts:{stats:boolean;dpr:number}){
  this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  const r=this.renderer;r.setPixelRatio(Math.min(devicePixelRatio,opts.dpr));r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;
  r.setClearColor(0x000000,0);// transparent canvas over the CSS viewport gradient
  host.appendChild(r.domElement);Object.assign(r.domElement.style,{display:'block',width:'100%',height:'100%',touchAction:'none'});

  this.stateWidth=T.MathUtils.ceilPowerOfTwo(atlas.parts.length);
  this.stateData=new Uint8Array(this.stateWidth*4);
  this.stateTexture=new T.DataTexture(this.stateData,this.stateWidth,1,T.RGBAFormat,T.UnsignedByteType);
  this.stateTexture.minFilter=this.stateTexture.magFilter=T.NearestFilter;
  // Static per-part flags: R = clipped by the modesty boxes.
  const flags=new Uint8Array(this.stateWidth*4);atlas.parts.forEach((p,i)=>{if(p.intimate==='mask')flags[i*4]=255;});
  this.flagsTexture=new T.DataTexture(flags,this.stateWidth,1,T.RGBAFormat,T.UnsignedByteType);this.flagsTexture.minFilter=this.flagsTexture.magFilter=T.NearestFilter;this.flagsTexture.needsUpdate=true;
  // Exploded-view offsets, in each system's model space (written by applyExplode).
  this.offsetData=new Float32Array(this.stateWidth*4);
  this.offsetTexture=new T.DataTexture(this.offsetData,this.stateWidth,1,T.RGBAFormat,T.FloatType);this.offsetTexture.minFilter=this.offsetTexture.magFilter=T.NearestFilter;this.offsetTexture.needsUpdate=true;
  this.worldOffset=new Float32Array(atlas.parts.length*3);
  const boxes=atlas.modesty?.boxes??[],pad=(i:number,k:0|1)=>boxes[i]?vec(boxes[i][k]):new T.Vector3();
  this.uniforms={partState:{value:this.stateTexture},partFlags:{value:this.flagsTexture},partOffset:{value:this.offsetTexture},stateWidth:{value:this.stateWidth},modesty:{value:1},
   modestyMin:{value:Array.from({length:MAX_MODESTY_BOXES},(_,i)=>pad(i,0))},modestyMax:{value:Array.from({length:MAX_MODESTY_BOXES},(_,i)=>pad(i,1))},modestyCount:{value:Math.min(boxes.length,MAX_MODESTY_BOXES)}};
  this.picker=new Picker(this.uniforms);
  this.ghostDepthMaterial=new T.ShaderMaterial({vertexShader:GHOST_VERTEX,fragmentShader:GHOST_DEPTH_FRAGMENT,uniforms:{...this.uniforms},side:T.DoubleSide,colorWrite:false});
  this.materials.push(this.ghostDepthMaterial);

  // Three-point rig plus a soft studio environment for the physically based tissue materials.
  const pmrem=new T.PMREMGenerator(r),room=new RoomEnvironment();this.scene.environment=pmrem.fromScene(room,.04).texture;room.dispose();pmrem.dispose();
  this.scene.add(new T.HemisphereLight(0xffffff,0x2a2c30,.7));
  const key=new T.DirectionalLight(0xfff6ec,2.3);key.position.set(-2,3.5,3.2);this.scene.add(key);
  const fill=new T.DirectionalLight(0xdfe8ff,.75);fill.position.set(3,1.2,2.2);this.scene.add(fill);
  const back=new T.DirectionalLight(0xe9f0ff,1.5);back.position.set(1.2,2.6,-3.2);this.scene.add(back);

  for(const p of atlas.parts){this.body.expandByPoint(vec(p.bounds[0]));this.body.expandByPoint(vec(p.bounds[1]));}
  this.rig=new CameraRig(this.camera,r.domElement,{onTap:(x,y)=>this.tap(x,y),onDoubleTap:()=>events.onDoubleTap(),onTwoFingerDoubleTap:()=>events.onTwoFingerDoubleTap()});
  this.rig.setBounds(this.body);

  if(opts.stats){this.stats=new Stats(host);this.stats.extra.dpr=`${r.getPixelRatio()}`;}
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
  r.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();events.onError('The 3D view was paused by the system. Reopen the app to continue.');});
  this.load();this.frame=requestAnimationFrame(this.loop);
 }


 private opaqueMaterial(system:SystemId){
  const color=SYSTEMS.find(s=>s.id===system)?.color??'#aebbb8';
  const m=new T.MeshStandardMaterial({color,metalness:.04,roughness:.58,side:T.DoubleSide});
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,this.uniforms,{accent:{value:ACCENT},tintWeak:{value:new T.Color(TINTS.weak)},tintLearning:{value:new T.Color(TINTS.learning)},tintKnown:{value:new T.Color(TINTS.known)}});
   shader.vertexShader=VERTEX_HEAD+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+vertexBody('transformed'));
   shader.fragmentShader='uniform vec3 accent;uniform vec3 tintWeak;uniform vec3 tintLearning;uniform vec3 tintKnown;\n'+FRAGMENT_HEAD+shader.fragmentShader
    .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vPart.r<.5||vPart.b<.996)discard;\n'+MODESTY_DISCARD)
    .replace('#include <color_fragment>','#include <color_fragment>\nfloat sel=step(.75,vPart.g);float ctx=step(.25,vPart.g)-sel;diffuseColor.rgb=mix(diffuseColor.rgb,accent*.42,sel*.9);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.74,.36),ctx*.38);float tg=vPart.g*255.;if(tg>8.&&tg<56.)diffuseColor.rgb=mix(diffuseColor.rgb,tg<24.?tintWeak:tg<40.?tintLearning:tintKnown,.86);')
    // Fresnel rim so overlapping structures separate; brighter and cyan on the selection.
    .replace('#include <opaque_fragment>','float rimF=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);\noutgoingLight+=mix(vec3(.16,.17,.19),accent*.4,sel)*rimF;\n#include <opaque_fragment>');
  };
  this.materials.push(m);return m;
 }
 private ghostMaterial(system:SystemId){
  const color=new T.Color(SYSTEMS.find(s=>s.id===system)?.color??'#aebbb8');
  const m=new T.ShaderMaterial({vertexShader:GHOST_VERTEX,fragmentShader:GHOST_COLOR_FRAGMENT,uniforms:{...this.uniforms,color:{value:color}},side:T.DoubleSide,transparent:true,depthWrite:false,depthFunc:T.LessEqualDepth});
  this.materials.push(m);return m;
 }
 private mesh(geometry:T.BufferGeometry,matrix:T.Matrix4,material:T.Material,order:number){
  const m=new T.Mesh(geometry,material);m.matrixAutoUpdate=false;m.matrix.copy(matrix);m.matrixWorldNeedsUpdate=true;m.frustumCulled=false;m.renderOrder=order;m.visible=false;this.scene.add(m);return m;
 }

 private async load(){
  const t0=performance.now(),queue=[...this.atlas.systems];let done=0;
  try{
   await Promise.all(Array.from({length:4},async()=>{
    while(queue.length){
     const s=queue.shift()!;const g=await loadSystem(s);if(this.disposed)return;
     this.systems.set(s.id,{
      full:this.mesh(g.geometry,g.matrix,this.opaqueMaterial(s.id),0),
      ghostDepth:this.mesh(g.geometry,g.matrix,this.ghostDepthMaterial,5),
      ghostColor:this.mesh(g.geometry,g.matrix,this.ghostMaterial(s.id),6),
      pick:this.picker.add(g.geometry,g.matrix),opaque:false,ghost:false,pickable:false,
     });
     this.setView(this.view);done++;this.events.onProgress(done,this.atlas.systems.length);
    }
   }));
   if(this.disposed)return;
   // Compile the pick program now so the first tap doesn't pay for it (~140 ms measured).
   this.renderer.compile(this.picker.scene,this.camera);
   this.ready=true;this.dirty=true;
   requestAnimationFrame(()=>{const ms=performance.now();this.events.onReady(ms);if(this.stats)this.stats.extra.ready=`${(ms/1000).toFixed(2)} s since launch (load ${((ms-t0)/1000).toFixed(2)} s)`;});
   // LOD 1 streams in after first paint; ghosts switch to it too (translucent context needs no full detail).
   for(const s of this.atlas.systems){
    const g=await loadSystem({file:s.lod1.file});if(this.disposed)return;
    const m=this.systems.get(s.id)!;m.low=this.mesh(g.geometry,g.matrix,m.full.material as T.Material,0);
    m.ghostDepth.geometry=g.geometry;m.ghostColor.geometry=g.geometry;this.applyVisibility();
   }
   if(this.stats)this.stats.extra.lod1='loaded';
  }catch(e){if(!this.disposed)this.events.onError(e instanceof Error?e.message:'Could not load the anatomy.');}
 }

 /** Recompute every part's state from layer states and the selection. Cheap (2,234 texels). */
 setView(view:PartView){
  this.view=view;const d=this.stateData,sel=view.selected,flags=new Map<SystemId,{opaque:boolean;ghost:boolean;pickable:boolean}>();
  this.uniforms.modesty.value=view.showIntimate?0:1;
  // An opaque skin hides everything inside it, so with skin on and nothing selected only the body surface is drawn.
  // Saves most of the GPU work, and hides any internal geometry that pokes through the skin (e.g. the disabled female model's
  // borrowed male muscles are bulkier than her body). A selection fades the skin and brings the inside back.
  const focus=view.focus??null;
  const skinSolid=!sel&&!focus&&view.layer('integumentary')==='on';
  this.atlas.parts.forEach((p,i)=>{
   // Hidden intimate parts stay hidden even when a selection includes them (e.g. stepping out to a region).
   // Cover parts close the skin where the genital skin was cut out; they only exist while that skin is hidden.
   const banned=view.showIntimate?p.intimate==='cover':p.intimate==='hide';
   const layer=view.layer(p.system),selected=!banned&&!!sel?.has(i),inFocus=!banned&&!!focus?.has(i),tint=banned||selected?undefined:view.tint?.get(i),inContext=!banned&&!selected&&(!!view.context?.has(i)||!!tint);
   const visible=!banned&&(layer!=='off'||selected||inFocus||inContext)&&!(skinSolid&&p.system!=='integumentary');
   const base=layer==='on'?1:FADED_ALPHA;
   const alpha=selected||inFocus||inContext?1:focus?Math.min(base,FADED_ALPHA):sel?Math.min(base,DIM_ALPHA):base;
   const pickable=!banned&&(focus?inFocus:selected||inContext||layer==='on');
   d[i*4]=visible?255:0;d[i*4+1]=selected?255:tint?TINT_G[tint]:inContext?110:0;d[i*4+2]=Math.round(alpha*255);d[i*4+3]=pickable?255:0;
   const f=flags.get(p.system)??{opaque:false,ghost:false,pickable:false};
   if(visible&&alpha>=.996)f.opaque=true;if(visible&&alpha<.996)f.ghost=true;if(pickable)f.pickable=true;flags.set(p.system,f);
  });
  for(const [id,m] of this.systems)Object.assign(m,flags.get(id)??{opaque:false,ghost:false,pickable:false});
  this.stateTexture.needsUpdate=true;this.markersStale=true;this.applyVisibility();
 }

 /** Systems with nothing to draw in a pass skip that pass entirely: no draw call, no vertex work. */
 private applyVisibility(){
  const moving=this.rig.moving;
  for(const m of this.systems.values()){
   const useLow=!!m.low&&(this.lod==='low'||(this.lod==='auto'&&moving));
   m.full.visible=m.opaque&&!useLow;if(m.low)m.low.visible=m.opaque&&useLow;
   m.ghostDepth.visible=m.ghostColor.visible=m.ghost;m.pick.visible=m.pickable;
  }
  this.dirty=true;
 }

 /** Fly the camera to fit the given parts (or the whole body), in the space not covered by UI. */
 frameParts(parts:readonly number[]|null,dur=this.motionMs,facing=false){
  if(!parts?.length){this.rig.flyTo(this.homePose(),dur);return;}
  const box=this.boxOf(parts);
  if(!facing){this.rig.flyTo(this.rig.fit(box),dur);return;}
  // Seen from its own side of the body, with enough around it to tell where it is.
  const c=box.getCenter(new T.Vector3()),m=this.body.getCenter(new T.Vector3());
  const pose=this.rig.fit(box,c.z<m.z-.01?Math.PI-.3:.3,.05);
  pose.distance=Math.max(pose.distance,1.1);this.rig.flyTo(pose,dur);
 }
 // At home the standing body fills most of the free height.
 /** World bounds of parts where they are drawn now, exploded-view offsets included. */
 private boxOf(parts:readonly number[]){
  const box=new T.Box3(),o=this.worldOffset,lo=new T.Vector3(),hi=new T.Vector3();
  for(const i of parts){const b=this.atlas.parts[i].bounds,d=new T.Vector3(o[i*3],o[i*3+1],o[i*3+2]);box.expandByPoint(lo.fromArray(b[0]).add(d));box.expandByPoint(hi.fromArray(b[1]).add(d));}
  return box;
 }

 // ---------- exploded view ----------
 // Each part of the group moves straight away from the group's centre, by its distance from it times EXPLODE_SPREAD × amount,
 // so neighbours separate in proportion and the group keeps its shape. The camera keeps the whole group in frame.
 private worldOffset:Float32Array;
 private explodeParts:readonly number[]=[];private explodeCenter=new T.Vector3();
 private explodeAmount=0;private explodeAnim:{from:number;to:number;t0:number;dur:number}|null=null;
 /** Pose that fits the whole exploded group. Its bounding sphere is mostly empty space, so it gets a tighter margin. */
 frameExploded(){return this.rig.fit(this.boxOf(this.explodeParts),this.rig.pose.yaw,this.rig.pose.pitch,1.15);}
 /** Fly back to the whole exploded group (Frame while exploded). */
 frameExplodedGroup(dur=this.motionMs){if(this.explodeAmount>0)this.rig.flyTo(this.frameExploded(),dur);}
 /** Explode `parts` to `amount` (0–1) over `dur` ms; parts null (or amount 0) collapses. */
 setExplode(parts:readonly number[]|null,amount:number,dur=this.motionMs){
  if(parts&&parts!==this.explodeParts){
   // A new group starts from closed; the old one must already be collapsed (the store collapses before switching).
   this.explodeParts=parts;const box=new T.Box3();
   for(const i of parts){const b=this.atlas.parts[i].bounds;box.expandByPoint(vec(b[0]));box.expandByPoint(vec(b[1]));}
   box.getCenter(this.explodeCenter);
  }
  const to=parts?amount:0;
  if(dur<=0||Math.abs(to-this.explodeAmount)<1e-4){this.explodeAnim=null;this.applyExplode(to);return;}
  this.explodeAnim={from:this.explodeAmount,to,t0:performance.now(),dur};
 }
 private applyExplode(amount:number){
  this.explodeAmount=amount;
  const o=this.worldOffset,d=this.offsetData,c=this.explodeCenter,k=amount*EXPLODE_SPREAD;
  o.fill(0);d.fill(0);
  if(k>0){
   for(const i of this.explodeParts){
    const b=this.atlas.parts[i].bounds;
    for(let a=0;a<3;a++){const v=((b[0][a]+b[1][a])/2-c.getComponent(a))*k;o[i*3+a]=v;d[i*4+a]=v;}
   }
   this.rig.flyTo(this.frameExploded(),0);
  }
  this.offsetTexture.needsUpdate=true;this.dirty=true;
 }

 private homePose(){return this.rig.fitUpright(this.body,.3,.05,1.12);}
 resetView(dur=this.motionMs){this.rig.home=this.homePose();this.rig.goHome(dur);}
 setInsets(i:Insets){this.rig.setInsets(i);this.dirty=true;}
 /** Analysis (build scripts): pick ids of a w×h frame seen from a pose, with the current view state. */
 idFrame(pose:{target:[number,number,number];yaw:number;pitch:number;distance:number},w:number,h:number):Uint16Array{
  const c=new T.PerspectiveCamera(this.camera.fov,w/h,.01,50),cp=Math.cos(pose.pitch),[x,y,z]=pose.target;
  c.position.set(x+pose.distance*cp*Math.sin(pose.yaw),y+pose.distance*Math.sin(pose.pitch),z+pose.distance*cp*Math.cos(pose.yaw));
  c.lookAt(x,y,z);c.near=Math.max(.002,pose.distance*.02);c.far=pose.distance+6;c.updateProjectionMatrix();c.updateMatrixWorld();
  return this.picker.frame(this.renderer,c,w,h);
 }
 /** Where to stick a pin into a structure so it can be seen: looks at it from all around with the layers as they are now,
  *  takes the side showing most of it and the point deepest inside its outline. Null when it can't be seen. */
 spot(parts:readonly number[],turns=12):Spot|null{
  if(!this.ready)return null;
  const box=this.boxOf(parts),want=new Set(parts.map(p=>p+1)),N=176;let best:{pose:{target:[number,number,number];yaw:number;pitch:number;distance:number};n:number}|null=null;
  const distance=Math.max(this.rig.fit(box).distance,SPOT_MIN),c=box.getCenter(new T.Vector3());
  for(const pitch of turns>8?[0,.45,-.45]:[0])for(let k=0;k<turns;k++){
   const yaw=k/turns*Math.PI*2,pose={target:[c.x,c.y,c.z] as [number,number,number],yaw,pitch,distance},ids=this.idFrame(pose,N,N);
   let n=0;for(const id of ids)if(want.has(id))n++;
   // Level views are easier to read than tilted ones.
   const score=n*(pitch?.75:1);if(n&&(!best||score>best.n))best={pose,n:score};
  }
  this.dirty=true;if(!best)return null;
  // Once more from the chosen side as finely as the screen shows it, so the pin also hits thin tendons and vessels.
  const {pose}=best,F=704,ids=this.idFrame(pose,F,F),at=deepest(ids,want,F);if(at<0)return null;
  const part=ids[at]-1,pos=this.surface(part,pose,((at%F)+.5)/F*2-1,(Math.floor(at/F)+.5)/F*2-1);
  return pos?{part,pos,yaw:pose.yaw,pitch:pose.pitch,parts:[...parts]}:null;
 }
 /** Flies to the side a spot was found on, close enough to see its surroundings. */
 frameSpot(s:Spot,dur=this.motionMs){
  const pose=this.rig.fit(this.boxOf(s.parts),s.yaw,s.pitch);pose.distance=Math.max(pose.distance,SPOT_MIN);this.rig.flyTo(pose,dur);
 }
 /** The point of a part's surface under a normalised screen position of a pose. */
 private surface(part:number,pose:{target:[number,number,number];yaw:number;pitch:number;distance:number},nx:number,ny:number):[number,number,number]|null{
  const m=this.systems.get(this.atlas.parts[part].system);if(!m)return null;
  const c=new T.PerspectiveCamera(this.camera.fov,1,.01,50),cp=Math.cos(pose.pitch),[x,y,z]=pose.target;
  c.position.set(x+pose.distance*cp*Math.sin(pose.yaw),y+pose.distance*Math.sin(pose.pitch),z+pose.distance*cp*Math.cos(pose.yaw));c.lookAt(x,y,z);c.updateMatrixWorld();c.updateProjectionMatrix();
  const mesh=m.full,inv=mesh.matrix.clone().invert(),origin=c.position.clone(),dir=new T.Vector3(nx,ny,.5).unproject(c).sub(origin).normalize();
  const ray=new T.Ray(origin,dir).applyMatrix4(inv),g=mesh.geometry,index=g.index!,pos=g.getAttribute('position'),id=g.getAttribute('_meshid');
  const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),hit=new T.Vector3();let near=Infinity,out:T.Vector3|null=null;
  for(let i=0;i<index.count;i+=3){
   const ia=index.getX(i);if(id.getX(ia)!==part)continue;
   a.fromBufferAttribute(pos,ia);b.fromBufferAttribute(pos,index.getX(i+1));d.fromBufferAttribute(pos,index.getX(i+2));
   if(ray.intersectTriangle(a,b,d,false,hit)){const l=hit.distanceToSquared(ray.origin);if(l<near){near=l;out=hit.clone();}}
  }
  if(!out)return null;out.applyMatrix4(mesh.matrix);return [out.x,out.y,out.z];
 }
 /** A picture of the standing body in some view, w×h pixels, with a see-through background. Drawn and copied between two
  *  frames, so nothing changes on screen. */
 picture(view:PartView,w:number,h:number):string|null{
  if(!this.ready||!this.systems.size)return null;
  const before=this.view,src=this.renderer.domElement,k=Math.min(src.width/w,src.height/h),out=document.createElement('canvas');out.width=w;out.height=h;
  const cam=new T.PerspectiveCamera(this.camera.fov,src.width/src.height,.01,50),c=this.body.getCenter(new T.Vector3()),tall=this.body.max.y-this.body.min.y;
  // The picture is cut from the middle of the canvas; the body fills its height.
  const d=tall*1.04/2/Math.tan(T.MathUtils.degToRad(this.camera.fov/2))*(src.height/(h*k))+.15;
  cam.position.set(c.x+d*Math.sin(.3),c.y,c.z+d*Math.cos(.3));cam.lookAt(c);cam.updateMatrixWorld();
  this.setView(view);
  for(const m of this.systems.values()){m.full.visible=m.opaque;if(m.low)m.low.visible=false;}
  this.renderer.render(this.scene,cam);
  out.getContext('2d')!.drawImage(src,(src.width-w*k)/2,(src.height-h*k)/2,w*k,h*k,0,0,w,h);
  this.setView(before);this.renderer.render(this.scene,this.camera);
  return out.toDataURL('image/png');
 }
 setLod(lod:'full'|'low'|'auto'){this.lod=lod;this.applyVisibility();}
 set spin(v:boolean){this.rig.spin=v;}
 /** Camera animation length; 0 when the user prefers reduced motion (also disables orbit momentum). */
 private motionMs=450;
 setReducedMotion(reduce:boolean){this.motionMs=reduce?0:450;this.rig.momentum=!reduce;}

 private tap(x:number,y:number){
  if(!this.ready)return;
  const rect=this.renderer.domElement.getBoundingClientRect(),t0=performance.now();
  const part=this.picker.pick(this.renderer,this.camera,x,y,rect.width,rect.height);
  if(this.stats)this.stats.extra.pick=`${(performance.now()-t0).toFixed(1)} ms → ${part<0?'none':this.atlas.parts[part].name}`;
  this.dirty=true;this.events.onTap(part);
 }

 private resize=()=>{
  const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
  this.camera.aspect=w/h;this.renderer.setSize(w,h,false);this.rig.setSize(w,h);
  this.rig.home=this.homePose();
  // First layout: start at the home pose instead of animating to it.
  if(!this.placed){this.placed=true;Object.assign(this.rig.pose,this.rig.home,{target:this.rig.home.target.clone()});}
  if(this.stats)this.stats.extra.canvas=`${Math.round(w*this.renderer.getPixelRatio())}×${Math.round(h*this.renderer.getPixelRatio())}`;
  this.dirty=true;
 };
 setPixelRatio(dpr:number){this.renderer.setPixelRatio(Math.min(devicePixelRatio,dpr));if(this.stats)this.stats.extra.dpr=`${this.renderer.getPixelRatio()}`;this.resize();}

 // ---------- markers (screen-space pins over 3D points) ----------
 private markers:Marker[]=[];private markerVisible=new Map<string,boolean>();private markersStale=false;
 /** Track these points on screen; null clears. Occlusion is checked when the camera comes to rest. */
 setMarkers(markers:Marker[]|null){this.markers=markers??[];this.markerVisible.clear();this.markersStale=true;this.dirty=true;if(!this.markers.length)this.events.onMarkers?.([]);}
 private emitMarkers(atRest:boolean){
  if(!this.markers.length||!this.events.onMarkers)return;
  const w=this.host.clientWidth,h=this.host.clientHeight,o=this.worldOffset,v=new T.Vector3();
  const out:MarkerScreen[]=this.markers.map(m=>{
   v.set(m.pos[0]+o[m.part*3],m.pos[1]+o[m.part*3+1],m.pos[2]+o[m.part*3+2]).project(this.camera);
   const x=(v.x+1)/2*w,y=(1-v.y)/2*h,onScreen=v.z<1&&x>=0&&x<=w&&y>=0&&y<=h;
   // At rest, a pin is hidden when something other than its own muscle and bones is drawn in front of it.
   if(atRest&&this.ready&&onScreen&&(this.markersStale||!this.markerVisible.has(m.id))){
    // See-through (dimmed or faded) structures in front don't hide a pin; only solid ones do. A thin tendon or vessel
    // may pass a few pixels beside the tip.
    const at=(dx:number,dy:number)=>this.picker.pick(this.renderer,this.camera,x+dx,y+dy,w,h),hit=at(0,0);
    this.markerVisible.set(m.id,hit<0||m.parts.includes(hit)||this.stateData[hit*4+2]<254||[[0,6],[0,-6],[6,0],[-6,0],[4,4],[-4,4],[4,-4],[-4,-4]].some(([dx,dy])=>m.parts.includes(at(dx,dy))));
   }
   return {id:m.id,x,y,visible:onScreen&&(this.markerVisible.get(m.id)??true)};
  });
  if(atRest)this.markersStale=false;else this.markersStale=true;
  this.events.onMarkers(out);
 }

 private wasMoving=false;private away=false;
 private checkAway(){
  const p=this.rig.pose,h=this.rig.home;
  const away=Math.abs(Math.atan2(Math.sin(p.yaw-h.yaw),Math.cos(p.yaw-h.yaw)))>.08||Math.abs(p.pitch-h.pitch)>.08
   ||Math.abs(Math.log(p.distance/h.distance))>.08||p.target.distanceTo(h.target)>.04;
  if(away!==this.away){this.away=away;this.events.onAway?.(away);}
 }
 private loop=(now:number)=>{
  if(this.disposed)return;this.frame=requestAnimationFrame(this.loop);
  const dt=Math.min(.05,(now-this.last)/1000);this.last=now;
  if(this.explodeAnim){
   const a=this.explodeAnim,t=Math.min(1,(now-a.t0)/a.dur),e=1-(1-t)**3;
   this.applyExplode(a.from+(a.to-a.from)*e);if(t>=1)this.explodeAnim=null;
  }
  if(this.rig.update(dt))this.dirty=true;
  const moving=this.rig.moving;if(moving!==this.wasMoving){this.wasMoving=moving;this.applyVisibility();if(!moving){this.checkAway();this.dirty=true;}}
  if(this.stats)this.stats.extra.lod=`${this.lod}${this.lod==='auto'?' → '+(moving?'low':'full'):''}`;
  let cpu=0;const render=this.dirty;
  if(render){const t=performance.now();this.renderer.render(this.scene,this.camera);cpu=performance.now()-t;this.dirty=false;this.emitMarkers(!moving);}
  this.stats?.frame(now,render,cpu,this.renderer);
 };

 dispose(){
  this.disposed=true;cancelAnimationFrame(this.frame);this.observer.disconnect();this.rig.dispose();
  const geos=new Set<T.BufferGeometry>();this.scene.traverse(o=>{if((o as T.Mesh).isMesh)geos.add((o as T.Mesh).geometry);});geos.forEach(g=>g.dispose());
  this.materials.forEach(m=>m.dispose());this.picker.dispose();this.stateTexture.dispose();this.flagsTexture.dispose();this.offsetTexture.dispose();this.scene.environment?.dispose();this.stats?.dispose();
  this.renderer.dispose();this.renderer.domElement.remove();
 }
}

/** The wanted pixel furthest from any other: the middle of the widest visible patch. */
function deepest(ids:Uint16Array,want:ReadonlySet<number>,n:number):number{
 const d=new Uint8Array(n*n);let best=-1,bd=0;
 // Two passes of a city-block distance transform.
 for(let i=0;i<n*n;i++){if(!want.has(ids[i]))continue;d[i]=Math.min(254,1+Math.min(i%n?d[i-1]:0,i>=n?d[i-n]:0));}
 for(let i=n*n-1;i>=0;i--){if(!d[i])continue;d[i]=Math.min(d[i],1+Math.min(i%n<n-1?d[i+1]:0,i<n*(n-1)?d[i+n]:0));if(d[i]>bd){bd=d[i];best=i;}}
 return best;
}
const vec=(a:number[])=>new T.Vector3(a[0],a[1],a[2]);
