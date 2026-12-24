import * as T from 'three';
import {OrganStage, seeded, smooth, type Effect, type Level, type OrganModel, type StageApi} from '../stage';
import {breath, buildAlveolus, buildBarrier, buildSacs, CARBON, OXYGEN} from './micro';

// The lungs: scripts/rooms/lungs.mjs. The fork of the windpipe is near 0, the lungs are about 2 units tall. One breath
// curve (micro.ts) moves the lobes, the airways inside them, the diaphragm and the air, so they always agree.

export const LEVELS=['lobes','diaphragm','airways','blood','sacs','alveolus','barrier'] as const;

const uBreath={value:0};
/** Swelling: mostly downwards, and more towards the base; also outwards and forwards. The diaphragm (k = 2) follows with the
 *  lungs on top and stays fixed at its rim. */
const GLSL=`uniform float uBreath;
vec3 move(vec3 p,float k){
 float h=clamp((.85-p.y)/1.8,0.,1.),g=h*sqrt(h),side=smoothstep(.12,.7,abs(p.x));
 vec3 d=vec3(sign(p.x)*side*.06*g,-.27*g,.055*g*smoothstep(-.5,.6,p.z));
 if(k>1.5)d*=smoothstep(-1.75,-.75,p.y);
 return p+d*uBreath;
}`;

const lobes=(v:number)=>({'right-upper':v,'right-middle':v,'right-lower':v,'left-upper':v,'left-lower':v}),pipes=(v:number)=>({larynx:v,trachea:v,carina:v,'main-bronchi':v});
const FINE={bronchi:0,bronchioles:0},NOBLOOD={arteries:0,veins:0};
const WHOLE:[number[],number[]]=[[-1.02,-1.2,-.5],[1.02,1.32,.5]];
const AIR:Record<string,number>={...lobes(.07),...pipes(.26),bronchi:.2,bronchioles:.3,...NOBLOOD};
/** Camera shots of the same organ, used only behind the other tabs (see LungStage). */
const EXTRA:Level[]=[
 {id:'way1',look:{...AIR,diaphragm:0,tendon:0},view:{yaw:-.5,pitch:.04,margin:.9,box:[[-.5,.05,-.3],[.5,1.45,.3]]}},
 {id:'way2',look:{...AIR,diaphragm:0,tendon:0},view:{yaw:.18,pitch:.12,margin:.92,box:[[-.62,-.2,-.3],[.62,.72,.3]]}},
 {id:'way3',look:{...AIR,diaphragm:0,tendon:0},view:{yaw:.22,pitch:.06,margin:.86,box:[[-1.02,-1.15,-.5],[1.02,1.0,.5]]}},
 {id:'way8',look:AIR,view:{yaw:.22,pitch:.07,margin:.92,box:WHOLE}},
 {id:'breathe',look:{...AIR,...lobes(.16),bronchioles:.5,bronchi:.3},view:{yaw:.2,pitch:.07,margin:.98,box:[[-1.02,-1.5,-.5],[1.02,1.32,.5]]}},
];

export const MODEL:OrganModel={
 file:'lungs',
 light:{key:'#fff3ec',rim:'#bdf0dc'},
 parts:{
  'right-upper':{color:'#d9746f',roughness:.36,move:1},'right-middle':{color:'#e09a7c',roughness:.36,move:1},'right-lower':{color:'#c05c60',roughness:.36,move:1},
  'left-upper':{color:'#d9746f',roughness:.36,move:1},'left-lower':{color:'#c05c60',roughness:.36,move:1},
  larynx:{color:'#c9d6d6',roughness:.4,move:1},trachea:{color:'#ecdcc8',roughness:.42,move:1},carina:{color:'#ecdcc8',roughness:.42,move:1},'main-bronchi':{color:'#ecdcc8',roughness:.42,move:1},
  bronchi:{color:'#f0cfb4',roughness:.42,move:1},bronchioles:{color:'#f0a58c',roughness:.45,move:1},
  arteries:{color:'#4f6fc4',roughness:.36,move:1},veins:{color:'#d8382e',roughness:.36,move:1},
  diaphragm:{color:'#a8382f',roughness:.42,flesh:'#8d2f28',move:2},tendon:{color:'#e6bfa6',roughness:.36,flesh:'#8d2f28',move:2},
 },
 view:{yaw:.3,pitch:.08,margin:1,box:WHOLE},
 levels:[
  {id:'lobes',look:{...FINE,...NOBLOOD,diaphragm:0,tendon:0},view:{yaw:.32,pitch:.17,margin:.92,box:[[-1,-1.1,-.4],[1,1.42,.4]]}},
  {id:'diaphragm',look:{...lobes(.3),arteries:0,veins:0,bronchioles:0},view:{yaw:.42,pitch:.1,margin:1,box:[[-1,-1.95,-.4],[1,1.2,.4]]}},
  {id:'airways',look:{...lobes(.1),...NOBLOOD,diaphragm:0,tendon:0},view:{yaw:.24,pitch:.06,margin:.92,box:[[-1,-1.1,-.4],[1,1.36,.4]]}},
  {id:'blood',look:{...lobes(.07),bronchioles:0,bronchi:.12,trachea:.3,larynx:0,carina:.3,'main-bronchi':.3,diaphragm:0,tendon:0},view:{yaw:.24,pitch:.06,margin:.88,box:[[-1,-1.1,-.4],[1,1,.4]]}},
  {id:'sacs',micro:'sacs'},{id:'alveolus',micro:'alveolus'},{id:'barrier',micro:'barrier'},
  ...EXTRA,
 ],
 micro:{sacs:buildSacs,alveolus:buildAlveolus,barrier:buildBarrier},
 deform:{glsl:GLSL,uniforms:{uBreath}},
 effects:api=>[breathing(api),air(api)],
};

/** The journey moves in close on the windpipe and its fork, and the Breathe tab shows glass lungs on the diaphragm: when the
 *  screen asks for a level of the organ, this picks the shot that fits what is going on. */
export class LungStage extends OrganStage {
 private wish='';private going=false;private at:number|null=null;private playing=false;
 private shot(id:string){return this.playing&&id==='diaphragm'?'breathe':this.going&&this.at!==null&&id==='airways'?`way${this.at<2||this.at===7?this.at+1:3}`:id;}
 override setFlow(on:boolean){this.going=on;super.setFlow(on);}
 override setStep(n:number|null){this.at=n;super.setStep(n);}
 override setLevel(id:string,instant=false){this.wish=id;super.setLevel(this.shot(id),instant);}
 override setControl(name:string,v:number){super.setControl(name,v);if(name==='play'){this.playing=v>0;if(this.wish)super.setLevel(this.shot(this.wish));}}
}

/** Litres in one breath for a healthy adult: about 0.3 when shallow, 0.5 at rest, 2.5 when very deep. */
export const litres=(depth:number)=>.3+.6*depth+1.6*depth*depth;
/** The share of a breath that gets past the airways: about 0.15 litres of every breath only fills the pipes. */
export const reaching=(depth:number)=>1-.15/litres(depth);

/** Breathing in is shorter than breathing out, with a short rest; when you work hard the two get closer. */
function breathing(api:StageApi):Effect{
 let depth=.5;
 return {update(f){
  const c=f.control,play=c.play??0,rate=f.reduced?Math.min(8,play?c.rate??12:8):play?c.rate??12:11,want=play?c.depth??.35:.42;
  depth+=(want-depth)*(1-Math.exp(-f.dt*3));
  breath.rate=rate;breath.share=.38+.1*smooth(14,40,rate);const before=breath.phase;breath.phase=(before+f.dt*rate/60)%1;
  if(breath.phase<before)api.events.onPulse?.(false);
  const p=breath.phase,s=breath.share,rest=.12*(1-smooth(12,30,rate));
  if(p<s){breath.v=.5-.5*Math.cos(Math.PI*p/s);breath.dir=1;}
  else{const o=Math.min(1,(p-s)/(1-s-rest));breath.v=.5+.5*Math.cos(Math.PI*Math.pow(o,.82));breath.dir=o<1?-1:0;}
  breath.depth=depth;uBreath.value=breath.v*(f.reduced?.16:.3+.95*depth);
  api.events.onClock?.(p,s);
 }};
}

/** Oxygen going in, carbon dioxide coming out: soft lights that ride along real paths through the airways. */
function air(api:StageApi):Effect{
 const paths=(api.data.paths as number[][]).map(p=>Float32Array.from(p)),M=paths[0].length/4,N=460,rnd=seeded(5);
 const pos=new Float32Array(N*3),col=new Float32Array(N*3),size=new Float32Array(N),g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('tint',new T.BufferAttribute(col,3));g.setAttribute('size',new T.BufferAttribute(size,1));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,uniforms:{uBreath,uA:{value:0},uPx:{value:1}},
  vertexShader:`${GLSL}\nattribute vec3 tint;attribute float size;uniform float uPx;varying vec3 vC;varying float vS;void main(){vC=tint;vS=size;vec4 m=modelViewMatrix*vec4(move(position,1.),1.);gl_Position=projectionMatrix*m;gl_PointSize=max(size*uPx/-m.z,size>0.?2.5:0.);}`,
  fragmentShader:'varying vec3 vC;varying float vS;uniform float uA;void main(){if(vS<=0.)discard;float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.72,d);if(a<.01)discard;gl_FragColor=vec4(vC*(1.05-.25*d)+.35*smoothstep(.6,0.,length(gl_PointCoord-vec2(.36,.34))*2.),a*uA);\n#include <colorspace_fragment>\n}'});
 const points=new T.Points(g,mat);points.frustumCulled=false;points.renderOrder=9;api.world.add(points);
 points.onBeforeRender=(r,_s,cam)=>{const h=r.domElement.height;mat.uniforms.uPx.value=h/(2*Math.tan((cam as T.PerspectiveCamera).fov*Math.PI/360));};
 const one=Array.from({length:N},(_,i)=>{const a=rnd()*6.283,r=Math.sqrt(rnd())*.62;return {path:i%paths.length,s:rnd(),v:.8+.4*rnd(),x:Math.cos(a)*r,y:Math.sin(a)*r,k:rnd()};});
 const O=new T.Color(OXYGEN),C=new T.Color(CARBON),t3=new T.Vector3(),u=new T.Vector3(),w=new T.Vector3(),up=new T.Vector3(.2,.1,1).normalize();let shown=0,out=false;
 return {update(f){
  const on=!f.level.startsWith('way')&&f.level!=='breathe'?0:1;shown+=(on-shown)*(1-Math.exp(-f.dt*5));points.visible=shown>.02;mat.uniforms.uA.value=shown;if(!points.visible)return;
  const play=f.level==='breathe',back=f.level==='way8',flow=(back?-1:1)*(f.reduced?0:.1+.16*Math.max(0,back?-breath.dir:breath.dir)*breath.v*(1-breath.v)*4),fresh=reaching(breath.depth);
  if(play)out=breath.dir<0||(breath.dir===0&&out);else out=back;
  const reach=f.level==='way1'?.42:f.level==='way2'?.62:1,count=play?N*(.35+.65*breath.depth):f.level==='way1'?N*.4:f.level==='way2'?N*.6:N,tint=out?C:O;
  for(let i=0;i<N;i++){
   const q=one[i];
   // In the Breathe tab the air goes in and out with the breath, and what only fills the pipes turns back half way.
   if(play)q.s=Math.max(0,Math.min(1,breath.v*1.5-q.k*.5))*((i*61%100)/100<fresh?.62+.38*q.v/1.2:.3+.22*q.v/1.2);
   else q.s=((q.s+flow*q.v*f.dt)%1+1)%1;
   const s=q.s*reach,p=paths[q.path],x=s*(M-1),a=Math.min(M-2,Math.floor(x)),k=x-a,A=a*4,B=A+4;
   t3.set(p[B]-p[A],p[B+1]-p[A+1],p[B+2]-p[A+2]).normalize();u.crossVectors(t3,up).normalize();w.crossVectors(t3,u);const r=(p[A+3]+(p[B+3]-p[A+3])*k);
   pos[i*3]=p[A]+(p[B]-p[A])*k+(u.x*q.x+w.x*q.y)*r;pos[i*3+1]=p[A+1]+(p[B+1]-p[A+1])*k+(u.y*q.x+w.y*q.y)*r;pos[i*3+2]=p[A+2]+(p[B+2]-p[A+2])*k+(u.z*q.x+w.z*q.y)*r;
   const e=play?Math.min(1,q.s*12,1):Math.min(1,q.s*12,(1-q.s)*9);size[i]=i>=count?0:(.018+.012*Math.min(1,r/.09))*e;
   col[i*3]=tint.r;col[i*3+1]=tint.g;col[i*3+2]=tint.b;
  }
  g.attributes.position.needsUpdate=g.attributes.size.needsUpdate=g.attributes.tint.needsUpdate=true;
 }};
}
