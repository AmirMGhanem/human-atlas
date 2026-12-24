import * as T from 'three';
import {type Effect, type Frame, type OrganModel, type StageApi, smooth} from '../stage';
import {buildCorti, buildHair, buildTurn} from './micro';

// The right ear (scripts/rooms/ear.mjs): x towards the middle of the head, y up, z to the front; the tip of the hammer's
// handle sits at 0. Sound rings, eardrum, bones, cochlea and nerve all follow one clock, so they always agree.

export const LEVELS=['outer','canal','bones','inner','turn','corti','hair'] as const;

/** The bones swing around this line (it runs front to back). */
const AXIS:[number,number]=[-.068,.335];
const uDrum={value:0},uBones={value:0},uStapes={value:0},uN={value:new T.Vector3(-.87,-.42,.26)},uC={value:new T.Vector3()},uR={value:.315};

const hide=(...ids:string[])=>Object.fromEntries(ids.map(i=>[i,0]));
export const MODEL:OrganModel={
 file:'ear',
 light:{key:'#fff4ea',rim:'#d9c8ff'},
 parts:{
  auricle:{color:'#dfa184',roughness:.55,cutShift:9},canal:{color:'#dc9c84',roughness:.55,flesh:'#c9705f'},
  eardrum:{color:'#efdcd2',kind:'thin',roughness:.22,move:1,cutShift:9},
  malleus:{color:'#f3e6c6',kind:'vessel',roughness:.38,move:2},incus:{color:'#e3c88f',kind:'vessel',roughness:.38,move:2},stapes:{color:'#fbf6ea',kind:'vessel',roughness:.34,move:3},
  'tiny-muscles':{color:'#b2473c',kind:'vessel',roughness:.5},eustachian:{color:'#d88f8b',roughness:.45,flesh:'#b7625f',cutShift:9},
  cochlea:{color:'#9a86dc',kind:'vessel',roughness:.36},vestibule:{color:'#7492d8',kind:'vessel',roughness:.36},canals:{color:'#4fadc0',kind:'vessel',roughness:.36},'round-window':{color:'#f0a7a2',kind:'vessel',roughness:.3},
  nerve:{color:'#ecca5e',kind:'vessel',roughness:.45},'balance-nerve':{color:'#d8a948',kind:'vessel',roughness:.45},
  bone:{color:'#dcc79c',roughness:.75,flesh:'#f2d8a2'},
 },
 view:{yaw:-.5,pitch:.12},
 cut:{normal:[0,0,1],from:.95,to:.02},
 levels:[
  {id:'outer',rest:0,look:{auricle:1,canal:1},view:{yaw:-1.36,pitch:.05,margin:.96,on:['auricle']}},
  {id:'canal',cut:1,look:{'tiny-muscles':0},view:{yaw:-.2,pitch:.1,margin:.8,box:[[-2.45,-.95,-.5],[1.7,1.25,.5]]}},
  {id:'bones',look:{...hide('auricle','bone','nerve','balance-nerve','eustachian','round-window'),canal:0,eardrum:.8,cochlea:.12,vestibule:.12,canals:.05},view:{yaw:-.62,pitch:.34,margin:1.08,box:[[-.24,-.22,-.3],[.34,.56,.24]]}},
  {id:'inner',look:{...hide('auricle','bone','canal','eustachian','tiny-muscles'),eardrum:.7},view:{yaw:-.06,pitch:.16,margin:.79,box:[[-.16,-.3,-.6],[1.06,.8,.4]]}},
  {id:'turn',micro:'turn'},{id:'corti',micro:'corti'},{id:'hair',micro:'hair'},
 ],
 micro:{turn:buildTurn,corti:buildCorti,hair:buildHair},
 deform:{uniforms:{uDrum,uBones,uStapes,uDN:uN,uDC:uC,uDR:uR},glsl:`uniform float uDrum,uBones,uStapes,uDR;uniform vec3 uDN,uDC;
vec3 move(vec3 p,float k){
 if(k<1.5){vec3 d=p-uDC;float r=length(d-uDN*dot(d,uDN))/uDR;return p-uDN*uDrum*max(0.,1.-r*r);}
 if(k<2.5){vec2 d=p.xy-vec2(${AXIS[0]},${AXIS[1]});float c=cos(uBones),s=sin(uBones);return vec3(${AXIS[0]}+d.x*c-d.y*s,${AXIS[1]}+d.x*s+d.y*c,p.z);}
 return p+vec3(uStapes,0.,0.);
}`},
 effects:api=>[vibration(api),soundRings(api),place(api),signals(api),darkness(api)],
};

// ---------- pitch ----------
/** Where along the cochlea a pitch is felt most, 0 = tip, 1 = base (Greenwood's map for people). */
export const placeOf=(hz:number)=>Math.log10(hz/165.4+.88)/2.1;
/** Slider 0–1 → 100 Hz to 10 kHz, evenly by octave. */
export const hzOf=(v:number)=>100*100**v;

/** One clock for everything that swings. `power` is how strong the sound is now, `pitch` 0–1. */
const sound={phase:0,power:0,pitch:.45,reach:9};
function vibration(api:StageApi):Effect{
 const d=api.data.drum as {c:number[];n:number[];r:number};uC.value.set(d.c[0],d.c[1],d.c[2]);uN.value.set(d.n[0],d.n[1],d.n[2]);uR.value=d.r;
 let beat=0;
 return {update(f){
  const play=f.control.play??0,on=Math.max(f.flow,play),e=1-Math.exp(-f.dt*7);
  sound.reach=play||f.step===null?9:f.step;
  sound.power+=((play?.25+.75*(f.control.loud??.5):f.flow*.75)-sound.power)*e;sound.pitch+=((play?f.control.pitch??.45:.4)-sound.pitch)*e;
  // Real sound is far too fast to see: slowed down here, but higher notes still swing faster.
  if(!f.reduced)sound.phase+=f.dt*(5+15*sound.pitch);
  const s=on>.02&&!f.reduced?sound.power*on:0,at=(n:number)=>sound.reach>=n?Math.sin(sound.phase-n*.35)*s:0;
  // The journey also swings in Dig's bones level, gently, so the lever can be seen at work.
  const idle=!on&&f.level==='bones'&&!f.reduced?Math.sin(f.t*3)*.35:0;
  uDrum.value=(at(2)+idle)*.05;uBones.value=(at(3)+idle)*.13;uStapes.value=(at(3.6)+idle)*.03;
  if(f.flow>.5&&!f.reduced&&(beat+=f.dt)>2.6){beat=0;api.events.onPulse?.(true);}
 }};
}

/** Pressure waves: rings that run in from outside, squeeze down the canal and stop at the eardrum. */
function soundRings(api:StageApi):Effect{
 const bore=(api.data.bore as number[][]).slice().reverse(),drum=api.data.drum as {c:number[];n:number[]};
 const way=[[-4.3,.5,2.1,1.15],[-3.5,.3,1.5,.95],[-2.75,.12,.85,.66],[-2.15,.02,.3,.4],...bore.filter(p=>p[0]>-1.75&&p[0]<-.3).map(p=>[p[0],p[1],p[2],p[3]*.86]),[drum.c[0]+drum.n[0]*.06,drum.c[1]+drum.n[1]*.06,drum.c[2]+drum.n[2]*.06,.27]];
 const line=new T.CatmullRomCurve3(way.map(p=>new T.Vector3(p[0],p[1],p[2])),false,'centripetal'),len=line.getLength(),SAMPLES=160,pts=line.getSpacedPoints(SAMPLES),dirs=pts.map((p,i)=>pts[Math.min(i+1,SAMPLES)].clone().sub(pts[Math.max(0,i-1)]).normalize());
 const along=way.map((_,i)=>{let b=0,bd=9;pts.forEach((p,j)=>{const d=p.distanceTo(new T.Vector3(way[i][0],way[i][1],way[i][2]));if(d<bd){bd=d;b=j;}});return b;});
 const radius=pts.map((_,j)=>{let i=0;while(i<way.length-2&&along[i+1]<j)i++;const t=Math.min(1,Math.max(0,(j-along[i])/Math.max(1,along[i+1]-along[i])));return way[i][3]+(way[i+1][3]-way[i][3])*t;});
 const mouth=along[4]/SAMPLES,N=40,geo=new T.TorusGeometry(1,.03,8,56);
 const strength=new T.InstancedBufferAttribute(new Float32Array(N),1);geo.setAttribute('power',strength);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uC:{value:new T.Color('#9fe4ff')}},
  vertexShader:'attribute float power;varying float vA;varying vec3 vN,vV;void main(){vA=power;vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);vN=normalMatrix*mat3(instanceMatrix)*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}',
  fragmentShader:'uniform vec3 uC;varying float vA;varying vec3 vN,vV;void main(){float e=abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(mix(uC,vec3(1.),e*.5),vA*smoothstep(0.,.8,e));\n#include <colorspace_fragment>\n}'});
 const rings=new T.InstancedMesh(geo,mat,N);rings.frustumCulled=false;rings.renderOrder=6;api.world.add(rings);
 const q=new T.Quaternion(),Z=new T.Vector3(0,0,1),m=new T.Matrix4(),sc=new T.Vector3();
 return {update(f){
  const on=Math.max(f.flow,f.control.play??0);rings.visible=on>.02&&f.level!=='bones';if(!rings.visible)return;
  const gap=.5-.28*sound.pitch,end=sound.reach<1?mouth*1.02:1,run=(sound.phase/6.283*gap)%gap;
  for(let i=0;i<N;i++){
   const s=(run+i*gap)/len,j=Math.min(SAMPLES,Math.max(0,Math.round(s*SAMPLES))),shown=s<end?1:0;
   q.setFromUnitVectors(Z,dirs[j]);const r=shown?radius[j]:0;m.compose(pts[j],q,sc.set(r,r,Math.max(.35,r)*1.1));rings.setMatrixAt(i,m);
   const fade=smooth(0,.3,s)*(1-smooth(end-.03,end,s))*(s<mouth?.55:.95);strength.setX(i,fade*on*(.2+.8*sound.power));
  }
  rings.instanceMatrix.needsUpdate=strength.needsUpdate=true;
 }};
}

/** The cochlea as a keyboard: a wave runs in from the base and lights the place that answers this pitch. */
function place(api:StageApi):Effect{
 const g=api.geometry('cochlea')!.clone(),turns=api.data.turns as number[][],ax=api.data.axis as Record<'C'|'X'|'Y'|'Z',number[]>,V=(a:number[])=>new T.Vector3(a[0],a[1],a[2]),C=V(ax.C),X=V(ax.X),Y=V(ax.Y),Z=V(ax.Z);
 // Length along the spiral at each listed angle, from base to tip.
 const dense:number[][]=[];for(let i=0;i<turns.length-1;i++)for(let k=0;k<6;k++){const t=k/6;dense.push(turns[i].map((v,j)=>v+(turns[i+1][j]-v)*t));}
 const run=[0];for(let i=1;i<dense.length;i++){const [a,r,z]=dense[i],[a0,r0,z0]=dense[i-1];run.push(run[i-1]+Math.hypot((a-a0)*Math.PI/180*(r+r0)/2,r-r0,z-z0));}
 const total=run[run.length-1],pos=g.getAttribute('position'),at=new Float32Array(pos.count),p=new T.Vector3();
 for(let i=0;i<pos.count;i++){
  p.fromBufferAttribute(pos,i).sub(C);const x=p.dot(X),y=p.dot(Y),z=p.dot(Z),r=Math.hypot(x,y),a=(-Math.atan2(y,x)*180/Math.PI+360)%360;let best=9,s=0;
  for(let j=0;j<dense.length;j++){const da=Math.abs(((dense[j][0]-a)%360+540)%360-180);if(da>9)continue;const d=Math.hypot(r-dense[j][1],z-dense[j][2])+da*.002;if(d<best){best=d;s=run[j];}}
  at[i]=1-s/total;}
 g.setAttribute('place',new T.BufferAttribute(at,1));
 const u={uXray:{value:0},uAt:{value:.5},uOn:{value:0},uMap:{value:0},uPhase:{value:0},uPower:{value:0},uLow:{value:new T.Color('#ff8a4a')},uHigh:{value:new T.Color('#59c8ff')},uHot:{value:new T.Color('#ffc23d')}};
 const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
  vertexShader:'attribute float place;varying float vP;varying vec3 vN,vV;void main(){vP=place;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}',
  fragmentShader:`uniform float uAt,uOn,uMap,uPhase,uPower,uXray;uniform vec3 uLow,uHigh,uHot;varying float vP;varying vec3 vN,vV;
void main(){
 float light=.5+.5*max(0.,dot(normalize(vN),normalize(vV))),d=vP-uAt;
 // The wave grows on its way in, peaks at its own place and dies out just beyond.
 float env=d>0.?exp(-d*d/.030):exp(-d*d/.0022),peak=exp(-d*d/.0042);
 float ripple=.5+.5*sin(uPhase*1.6+vP*46.);
 vec3 map=mix(uLow,uHigh,smoothstep(.05,.95,vP));
 float a=uMap*.5+uOn*uPower*(env*ripple*.45+peak*.75);
 vec3 c=mix(map,uHot,clamp(uOn*uPower*(peak*.95+env*ripple*.25),0.,1.))*light*(1.+.12*peak*uPower);
 if(uXray>.5){a=uOn*sqrt(uPower)*peak*.8;c=uHot;}
 gl_FragColor=vec4(c,clamp(a,0.,.96));
 #include <colorspace_fragment>
}`});
 const skin=new T.Mesh(g,mat);skin.renderOrder=3;skin.frustumCulled=false;api.world.add(skin);
 // The lit place also shines through whatever turn lies in front of it.
 const xray=mat.clone();xray.uniforms={...u,uXray:{value:1}};xray.depthFunc=T.GreaterDepth;xray.side=T.DoubleSide;xray.polygonOffset=false;const through=new T.Mesh(g,xray);through.renderOrder=4;through.frustumCulled=false;api.world.add(through);
 return {update(f:Frame){
  const play=f.control.play??0,show=f.level==='inner'||f.level==='canal',on=play||(f.flow>.02&&sound.reach>=4?f.flow:0);
  skin.visible=through.visible=show&&on>.02;if(!skin.visible)return;
  // In the journey the sound is a mix of notes, so its place wanders.
  const x=play?placeOf(hzOf(sound.pitch)):.5+.28*Math.sin(f.reduced?0:f.t*.7);
  u.uAt.value=x;u.uOn.value=on;u.uMap.value=play*.8;u.uPhase.value=sound.phase;u.uPower.value=.45+.55*sound.power;
 }};
}

/** Signals running along the hearing nerve to the brain. */
function signals(api:StageApi):Effect{
 const n=api.data.nerve as number[][],line=new T.CatmullRomCurve3(n.map(p=>new T.Vector3(p[0],p[1],p[2]))),N=26;
 const dots=new T.InstancedMesh(new T.SphereGeometry(.022,12,9),new T.MeshBasicMaterial({color:'#8fe9ff',transparent:true,depthTest:false}),N);dots.renderOrder=9;dots.frustumCulled=false;api.world.add(dots);
 const m=new T.Matrix4(),p=new T.Vector3(),pts=line.getSpacedPoints(80);
 return {update(f){
  const play=f.control.play??0,on=play||(sound.reach>=7&&f.flow>.02?f.flow:0);dots.visible=on>.02&&f.level==='inner';if(!dots.visible)return;
  const count=f.step===7?N:Math.round(6+(N-6)*sound.power);
  for(let i=0;i<N;i++){
   const s=((f.reduced?0:f.t*.38)+i/N)%1,a=i*2.4,r=.055*Math.sqrt((i%7+.5)/7),x=s*79,k=Math.floor(x);p.copy(pts[k]).lerp(pts[k+1],x-k);
   const w=i<count?smooth(0,.12,s)*(1-smooth(.9,1,s))*on:0;m.makeScale(w,w,w).setPosition(p.x,p.y+Math.cos(a)*r,p.z+Math.sin(a)*r);dots.setMatrixAt(i,m);}
  dots.instanceMatrix.needsUpdate=true;
 }};
}

/** From outside, the canal simply goes dark: a plug a little way in, so nothing shows through. */
function darkness(api:StageApi):Effect{
 const b=api.data.bore as number[][],n=b.length,at=(i:number)=>new T.Vector3(b[i][0],b[i][1],b[i][2]);
 const i=Math.round((n-1)*.45),p=at(i),m=new T.Mesh(new T.CircleGeometry(b[i][3]*1.7,40),new T.MeshBasicMaterial({color:'#1a0d0c',side:T.DoubleSide}));
 m.position.copy(p);m.lookAt(p.clone().add(at(n-1).sub(at(0))));m.userData.id='canal';api.world.add(m);
 return {update(f){m.visible=f.level==='outer';}};
}
