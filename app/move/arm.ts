// Trial: the elbow, dragged by hand. Every vertex turns around the elbow axis by its own share of the angle, and a
// muscle's length changes by (its distance from the axis) x (the angle), spread over its whole length, so it bulges or
// thins by the right amount without folding. No measured forces: the colours only say shorter or longer.
import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {loadAtlas,loadSystem} from '../atlas';

type Mode='muscles'|'bones'|'blood'|'warmth';
const host=document.getElementById('stage')!,$=(id:string)=>document.getElementById(id)!;
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;host.appendChild(renderer.domElement);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.01,20);
{const p=new T.PMREMGenerator(renderer);scene.environment=p.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.55;}
scene.add(new T.HemisphereLight(0xffffff,0x20242c,.5));
for(const [c,i,x,y,z] of [[0xfff1e4,2.6,-2.2,2.6,2.2],[0x9fc8ff,2.2,1.4,1.6,-2.6],[0xcfe0ff,.5,2,-.5,2]] as const){const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);}

const FLEX=/right (biceps brachii|brachialis|brachioradialis)$/i,EXT=/right (triceps brachii|anconeus)$/i;
const U={uTheta:{value:0},uE:{value:new T.Vector3()},uAx:{value:new T.Vector3(1,0,0)},uUp:{value:new T.Vector3()},uFo:{value:new T.Vector3()},uWarm:{value:0},uTime:{value:0}};
const DEFORM=`
attribute vec3 aMid;attribute vec4 aM;attribute float aW;attribute float aThin;
uniform float uTheta;uniform vec3 uE,uAx,uUp,uFo;varying vec3 vRest;varying float vThin;varying float vT;
vec3 turn(vec3 v,float a){float c=cos(a),s=sin(a);return v*c+cross(uAx,v)*s+uAx*dot(uAx,v)*(1.-c);}
vec3 bend(vec3 p,out float a){
 // aM: t along the muscle, moment arm, length, 1 = muscle that crosses the elbow
 a=uTheta*aW;float ex=aM.y*uTheta;vec3 q=p;
 if(aM.w>.5){float k=clamp(1./sqrt(max(.45,1.-ex/aM.z*1.35)),.8,1.35);float belly=sin(3.14159*clamp(aM.x,0.,1.));
  q=aMid+(p-aMid)*mix(1.,k,belly);q+=mix(uUp,uFo,aW)*ex*(aW-aM.x);}
 return uE+turn(q-uE,a);
}`;
const smooth=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
interface Part{name:string;system:string;pos:Float32Array;nor:Float32Array;index:number[]}
interface Drawn{mesh:T.Mesh;name:string;kind:'bone'|'muscle'|'artery'|'vein'|'far';role:number;mat:T.MeshPhysicalMaterial;col:T.Color;op:number}
const drawn:Drawn[]=[];

/** Splits one merged system into the parts asked for, in body space. */
async function parts(system:string,want:(name:string,c:number[])=>boolean):Promise<Part[]>{
 const s=atlas.systems.find(x=>x.id===system)!,{geometry:g,matrix}=await loadSystem(s),P=g.getAttribute('position'),N=g.getAttribute('normal'),M=g.getAttribute('_meshid'),I=g.getIndex()!,nm=new T.Matrix3().getNormalMatrix(matrix),v=new T.Vector3();
 const by=new Map<number,number[]>();for(let i=0;i<I.count;i+=3){const m=Math.round(M.getX(I.getX(i)));let a=by.get(m);if(!a){const p=atlas.parts[m];if(!p||p.intimate||!want(p.name,[0,1,2].map(k=>(p.bounds[0][k]+p.bounds[1][k])/2)))a=[];else a=[-1];by.set(m,a);}if(a.length)a.push(I.getX(i),I.getX(i+1),I.getX(i+2));}
 const out:Part[]=[];for(const [m,a] of by){if(!a.length)continue;const map=new Map<number,number>(),pos:number[]=[],nor:number[]=[],index:number[]=[];
  for(const i of a.slice(1)){let j=map.get(i);if(j===undefined){j=map.size;map.set(i,j);v.fromBufferAttribute(P,i).applyMatrix4(matrix);pos.push(v.x,v.y,v.z);v.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();nor.push(v.x,v.y,v.z);}index.push(j);}
  out.push({name:atlas.parts[m].name,system,pos:new Float32Array(pos),nor:new Float32Array(nor),index});}
 return out;
}
const atlas=await loadAtlas('male');
const armBox=(c:number[])=>c[0]<-.13&&c[1]>.6&&c[1]<1.45;
const SHOULDER=/deltoid|right (teres|coracobrachialis|supraspinatus|infraspinatus|subscapularis)/i;
const [bones,muscles,arteries,veins]=await Promise.all([
 parts('skeletal',(n)=>!/iliotibial|cartilage/i.test(n)),
 parts('muscular',(n,c)=>(armBox(c)&&!/fasciae latae|teres minor/i.test(n))||/right (supraspinatus|infraspinatus|subscapularis)$/i.test(n)),
 parts('arterial',(n,c)=>armBox(c)||/right axillary/i.test(n)),parts('venous',(n,c)=>armBox(c)||/right axillary/i.test(n))]);

// ---------- the joint, read from the bones ----------
const bone=(n:string)=>bones.find(b=>b.name===n)!,V=(p:Float32Array,i:number)=>new T.Vector3(p[i*3],p[i*3+1],p[i*3+2]);
const hum=bone('Right humerus').pos,ulna=bone('Right ulna').pos,rad=bone('Right radius').pos,minY=(p:Float32Array)=>{let m=9;for(let i=1;i<p.length;i+=3)m=Math.min(m,p[i]);return m;};
const maxY=(p:Float32Array)=>{let m=-9;for(let i=1;i<p.length;i+=3)m=Math.max(m,p[i]);return m;};
const mean=(p:Float32Array,f:(v:T.Vector3)=>boolean)=>{const c=new T.Vector3();let n=0;for(let i=0;i<p.length/3;i++){const v=V(p,i);if(f(v)){c.add(v);n++;}}return c.divideScalar(n||1);};
const lo=minY(hum),low:T.Vector3[]=[];for(let i=0;i<hum.length/3;i++){const v=V(hum,i);if(v.y<lo+.03)low.push(v);}
let far:[T.Vector3,T.Vector3]=[low[0],low[1]],best=0;for(let i=0;i<low.length;i+=3)for(let j=i+1;j<low.length;j+=3){const d=(low[i].x-low[j].x)**2+(low[i].z-low[j].z)**2;if(d>best){best=d;far=[low[i],low[j]];}}
const [lat,med]=far[0].x<far[1].x?far:[far[1],far[0]];
const axis=med.clone().sub(lat).normalize(),E=mean(hum,v=>v.y<lo+.018);
const head=mean(hum,v=>v.y>maxY(hum)-.035),wristY=minY(rad),wrist=mean(rad,v=>v.y<wristY+.015).add(mean(ulna,v=>v.y<minY(ulna)+.015)).multiplyScalar(.5);
const up=E.clone().sub(head).normalize(),fo=wrist.clone().sub(E).normalize();
// Forward bend must be positive.
if(fo.clone().applyAxisAngle(axis,.5).z<fo.z)axis.negate();
const flat=(v:T.Vector3)=>v.clone().addScaledVector(axis,-v.dot(axis)).normalize();
const rest=Math.atan2(flat(up).cross(flat(fo)).dot(axis),flat(up).dot(flat(fo)));
const front=flat(up).cross(axis).multiplyScalar(-1).normalize();if(front.z<0)front.negate();
U.uE.value.copy(E);U.uAx.value.copy(axis);U.uUp.value.copy(up);U.uFo.value.copy(fo);
const FORE=/ulna|radius|phalanx|metacarpal|scaphoid|lunate|triquetral|pisiform|hamate|capitate|trapez/i;
const weight=(p:T.Vector3,h:number)=>{const d=p.clone().sub(E);return smooth(-h,h,d.dot(up.clone().add(fo).normalize()));};
(window as unknown as Record<string,unknown>).__joint={E,axis,rest:rest*57.3,up,fo};

function material(kind:Drawn['kind'],color:string){
 const m=new T.MeshPhysicalMaterial({color,roughness:kind==='bone'||kind==='far'?.72:.5,metalness:0,clearcoat:kind==='muscle'?.28:0,clearcoatRoughness:.42,side:T.DoubleSide,transparent:true});
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
  s.vertexShader=DEFORM+'\n'+s.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nfloat ang;vec3 bent=bend(position,ang);objectNormal=turn(objectNormal,ang);').replace('#include <begin_vertex>','vec3 transformed=bent;vRest=position;vThin=aThin;vT=aM.x;');
  s.fragmentShader=`varying vec3 vRest;varying float vThin;varying float vT;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
\n`+s.fragmentShader.replace('#include <color_fragment>',kind==='muscle'?`#include <color_fragment>
 float fib=n3(vec3(vRest.x*900.,vRest.y*38.,vRest.z*900.))*.65+n3(vec3(vRest.x*2100.,vRest.y*70.,vRest.z*2100.))*.35;
 diffuseColor.rgb*=.8+.34*fib;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.74,.68)*(.8+.3*fib),vThin*.62);`:`#include <color_fragment>
 diffuseColor.rgb*=.9+.18*n3(vRest*260.);`)
  .replace('#include <opaque_fragment>','float rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);outgoingLight+=vec3(.16,.2,.27)*rim;\n#include <opaque_fragment>');};
 m.customProgramCacheKey=()=>kind;return m;
}
function add(p:Part,kind:Drawn['kind'],color:string){
 const n=p.pos.length/3,g=new T.BufferGeometry(),mid=new Float32Array(n*3),aM=new Float32Array(n*4),aW=new Float32Array(n),thin=new Float32Array(n),fixed=kind==='far'?0:kind==='bone'?(FORE.test(p.name)?1:0):-1;
 const along=(v:T.Vector3)=>{const d=v.clone().sub(E);const a=d.dot(up);return a<0?a:Math.max(0,d.dot(fo));};
 let s0=9,s1=-9;const S=new Float32Array(n);for(let i=0;i<n;i++){S[i]=along(V(p.pos,i));s0=Math.min(s0,S[i]);s1=Math.max(s1,S[i]);}
 const L=Math.max(.01,s1-s0),cross=kind==='muscle'&&(FLEX.test(p.name)||EXT.test(p.name)),h=kind==='muscle'?(FLEX.test(p.name)?.062:cross?.045:.036):.045;
 // Middle line and thickness, in slices along the limb.
 const B=28,cen=Array.from({length:B+1},()=>new T.Vector3()),cnt=new Array(B+1).fill(0),rr=new Array(B+1).fill(0);
 if(kind==='muscle'){for(let i=0;i<n;i++){const b=Math.round((S[i]-s0)/L*B);cen[b].add(V(p.pos,i));cnt[b]++;}
  for(let b=0;b<=B;b++)if(cnt[b])cen[b].divideScalar(cnt[b]);for(let b=0;b<=B;b++)if(!cnt[b]){let k=b;while(k>0&&!cnt[k])k--;let q=b;while(q<B&&!cnt[q])q++;cen[b].copy(cnt[k]?cen[k]:cen[q]);}
  for(let k=0;k<3;k++)for(let b=1;b<B;b++)cen[b].lerp(cen[b-1].clone().add(cen[b+1]).multiplyScalar(.5),.5);
  for(let i=0;i<n;i++){const b=Math.round((S[i]-s0)/L*B);rr[b]+=V(p.pos,i).distanceTo(cen[b])/Math.max(1,cnt[b]);}}
 const rmax=Math.max(...rr,1e-6);let arm=0,an=0;
 for(let i=0;i<n;i++){const v=V(p.pos,i);if(Math.abs(S[i])<.03){arm+=v.sub(E).dot(front);an++;}}arm=an?arm/an:0;
 if(EXT.test(p.name))arm=Math.min(arm,-.016);if(FLEX.test(p.name))arm=Math.max(arm,.02);
 for(let i=0;i<n;i++){const v=V(p.pos,i),t=(S[i]-s0)/L,x=t*B,b=Math.min(B-1,Math.floor(x)),c=cen[b].clone().lerp(cen[b+1],x-b);c.toArray(mid,i*3);aM.set([t,arm,L,cross?1:0],i*4);aW[i]=fixed>=0?fixed:weight(v,h);
  if(kind==='muscle')thin[i]=1-smooth(.28,.62,(rr[b]+(rr[b+1]-rr[b])*(x-b))/rmax);}
 // The triceps ends on the tip of the ulna, which turns with the forearm.
 if(/triceps/i.test(p.name))for(let i=0;i<n;i++)aW[i]=Math.max(aW[i],smooth(.93,1,aM[i*4]));
 g.setAttribute('position',new T.BufferAttribute(p.pos,3));g.setAttribute('normal',new T.BufferAttribute(p.nor,3));g.setAttribute('aMid',new T.BufferAttribute(mid,3));g.setAttribute('aM',new T.BufferAttribute(aM,4));g.setAttribute('aW',new T.BufferAttribute(aW,1));g.setAttribute('aThin',new T.BufferAttribute(thin,1));g.setIndex(p.index);
 const mat=material(kind,color),mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;scene.add(mesh);
 drawn.push({mesh,name:p.name,kind,role:FLEX.test(p.name)?1:EXT.test(p.name)?-1:0,mat,col:new T.Color(color),op:1});
}
const NEAR=/^Right (humerus|scapula|clavicle|ulna|radius|scaphoid|lunate|triquetral|pisiform|hamate|capitate|trapezium|trapezoid|.* metacarpal bone)$|phalanx of right (thumb|.*finger)/;
for(const b of bones)add(b,NEAR.test(b.name)?'bone':'far',NEAR.test(b.name)?'#e6dcc4':'#4a5260');
for(const m of muscles)add(m,'muscle',SHOULDER.test(m.name)?'#7d7a80':'#8d8488');
for(const a of arteries)add(a,'artery','#d8413a');for(const v of veins)add(v,'vein','#4a78c4');

// ---------- blood: drops that follow the vessels' middle lines ----------
const bendCpu=(p:T.Vector3,theta:number)=>p.clone().sub(E).applyAxisAngle(axis,theta*weight(p,.045)).add(E);
function line(list:Part[],names:RegExp[]):T.Vector3[]{
 const pts:T.Vector3[]=[];for(const r of names){const p=list.find(x=>r.test(x.name));if(!p){console.warn('no vessel',r);continue;}
  const B=26,c=Array.from({length:B},()=>new T.Vector3()),n=new Array(B).fill(0);let a=9,b=-9;for(let i=1;i<p.pos.length;i+=3){a=Math.min(a,p.pos[i]);b=Math.max(b,p.pos[i]);}
  for(let i=0;i<p.pos.length/3;i++){const v=V(p.pos,i),k=Math.min(B-1,Math.floor((b-v.y)/(b-a)*B));c[k].add(v);n[k]++;}
  for(let k=0;k<B;k++)if(n[k]>2)pts.push(c[k].divideScalar(n[k]));}
 return pts.sort((p,q)=>q.y-p.y).filter((p,i,l)=>!i||p.distanceTo(l[i-1])>.004);
}
const curve=(p:T.Vector3[])=>new T.CatmullRomCurve3(p,false,'centripetal');
const flows=[{c:curve(line(arteries,[/^Right brachial artery$/,/^Right radial artery$/])),dir:1,col:'#ff5a4a',n:34},{c:curve(line(arteries,[/^Right brachial artery$/,/^Right ulnar artery$/])),dir:1,col:'#ff5a4a',n:34},
 {c:curve(line(veins,[/^Right cephalic vein$/])),dir:-1,col:'#6ea2ff',n:30},{c:curve(line(veins,[/^Right basilic vein$/])),dir:-1,col:'#6ea2ff',n:26}].map(f=>{const m=new T.InstancedMesh(new T.SphereGeometry(.0027,10,8),new T.MeshBasicMaterial({color:f.col,transparent:true,toneMapped:false}),f.n);m.frustumCulled=false;m.renderOrder=9;scene.add(m);return {...f,m,pts:f.c.getSpacedPoints(160)};});

// ---------- state, drag, words ----------
const MIN=.03-rest,MAX=2.18-rest;let theta=0,want=0,mode:Mode='muscles',flow=0,warm=0,dragging=false,yaw=-1.02,pitch=.06,moved=0;
const target=new T.Vector3(-.17,1.1,.09),dist=1.82;
const wristNow=()=>wrist.clone().addScaledVector(fo,.05).sub(E).applyAxisAngle(axis,theta).add(E);
const screen=(v:T.Vector3)=>{const p=v.clone().project(camera);return new T.Vector2((p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight);};
let from=0,start=0,last=new T.Vector2();
const angleAt=(x:number,y:number)=>{ // the finger, on the plane the forearm swings in
 const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);const pl=new T.Plane().setFromNormalAndCoplanarPoint(axis,wristNow()),h=ray.ray.intersectPlane(pl,new T.Vector3());if(!h)return null;const d=flat(h.sub(E));return Math.atan2(flat(fo).cross(d).dot(axis),flat(fo).dot(d));};
const el=renderer.domElement;
el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);last.set(e.clientX,e.clientY);if(screen(wristNow()).distanceTo(last)<95){const a=angleAt(e.clientX,e.clientY);if(a!==null){dragging=true;from=a;start=want;$('grip').classList.add('on');}}else moved=1;});
el.addEventListener('pointermove',e=>{if(dragging){const a=angleAt(e.clientX,e.clientY);if(a!==null){let d=a-from;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;want=Math.min(MAX,Math.max(MIN,start+d));}}else if(moved){yaw-=(e.clientX-last.x)*.006;pitch=Math.min(.7,Math.max(-.5,pitch+(e.clientY-last.y)*.004));last.set(e.clientX,e.clientY);}});
const end=()=>{dragging=false;moved=0;$('grip').classList.remove('on');};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
const setMode=(m:Mode)=>{mode=m;document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',String((b as HTMLElement).dataset.m===m)));said='';};
document.querySelectorAll('.tabs button').forEach(b=>b.addEventListener('click',()=>setMode((b as HTMLElement).dataset.m as Mode)));
let said='';const row=(c:string,a:string,b:string)=>`<div class="row"><i style="background:${c}"></i>${a} <span>${b}</span></div>`;
function words(){
 const f=(theta-MIN)/(MAX-MIN),z=f<.12?0:f>.5?2:1,key=mode+z;if(key===said)return;said=key;const S='var(--short)',L='var(--long)';
 $('say').innerHTML=mode==='muscles'?(z===0?`<b>Straight</b>${row(S,'Triceps','short')}${row(L,'Biceps, brachialis, brachioradialis','long')}`:`<b>${z===1?'Bending':'Bent'}</b>${row(S,'Biceps, brachialis, brachioradialis','get shorter')}${row(L,'Triceps','gets longer')}`)
 :mode==='bones'?`<b>A hinge</b>${row('#e6dcc4','Humerus','stays still')}${row('#ffd27a','Ulna and radius','swing around it')}`
 :mode==='blood'?`<b>${z?'Working muscles need more blood':'At rest, blood flows slowly'}</b>${row('#ff5a4a','Arteries','bring it down the arm')}${row('#6ea2ff','Veins','carry it back')}`
 :`<b>${z?'Work makes heat':'At rest'}</b>${row('#ffb04d','Bending muscles','get warmer')}<div class="row"><span>Drawn to explain, not measured</span></div>`;
}
const SHORT=new T.Color('#ff5a30'),LONG=new T.Color('#3f8fe8'),HOT=new T.Color('#ff9a2e'),MUS=new T.Color('#a8544a'),YEL=new T.Color('#ffd27a'),tmp=new T.Color();
let clock=0;
function frame(dt:number){
 clock+=dt;theta+=(want-theta)*(1-Math.exp(-dt*16));U.uTheta.value=theta;const f=Math.min(1,Math.max(0,(theta-MIN)/(MAX-MIN))),k=1-Math.exp(-dt*7);
 warm+=((f>.3?f:0)-warm)*(1-Math.exp(-dt*(f>.3?.9:.5)));flow+=((.10+.42*f)-flow)*(1-Math.exp(-dt*2));
 for(const d of drawn){
  let op=1,c=d.col,glow=0;
  if(d.kind==='far')op=.16;
  if(d.kind==='muscle'){op=mode==='bones'?.07:mode==='blood'?.13:1;if(d.role&&mode!=='bones'){const s=d.role>0?f:1-f;c=mode==='warmth'?tmp.copy(d.role>0?MUS:d.col).lerp(HOT,d.role>0?warm:0):tmp.copy(d.role>0||1?MUS:MUS).lerp(s>.5?SHORT:LONG,Math.abs(s-.5)*1.7);glow=mode==='warmth'?(d.role>0?warm*.55:0):Math.max(0,s-.5)*.28;if(mode==='blood')op=d.role>0?.3:.13;}}
  if(d.kind==='artery'||d.kind==='vein')op=mode==='blood'?.55:0;
  if(d.kind==='bone'&&mode==='bones'&&FORE.test(d.name))c=YEL;
  d.op+=(op-d.op)*k;d.mat.color.lerp(c,k);d.mat.emissive.copy(d.mat.color);d.mat.emissiveIntensity+=(glow-d.mat.emissiveIntensity)*k;
  d.mat.opacity=d.op;d.mesh.visible=d.op>.012;const solid=d.op>.97;d.mat.depthWrite=solid;if(d.mat.transparent===solid){d.mat.transparent=!solid;d.mat.needsUpdate=true;}d.mesh.renderOrder=solid?0:d.kind==='far'?1:5;
 }
 const M=new T.Matrix4();for(const w of flows){const show=mode==='blood';w.m.visible=show;if(!show)continue;for(let i=0;i<w.n;i++){let u=(i/w.n+(w as {ph?:number}).ph!)%1;if(w.dir<0)u=1-u;const x=u*160,a=Math.floor(x),p=w.pts[a].clone().lerp(w.pts[Math.min(160,a+1)],x-a);const q=bendCpu(p,theta);M.makeScale(1,1,1).setPosition(q);w.m.setMatrixAt(i,M);}w.m.instanceMatrix.needsUpdate=true;}
 for(const w of flows as (typeof flows[0]&{ph?:number})[])w.ph=((w.ph??0)+dt*flow*(1+.55*Math.max(0,Math.sin(clock*(5+5*f))))) %1;
 const w=innerWidth,h=innerHeight;if(camera.aspect!==w/h||renderer.domElement.clientWidth!==w){camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);renderer.domElement.style.touchAction='none';}
 camera.position.set(target.x+dist*Math.sin(yaw)*Math.cos(pitch),target.y+dist*Math.sin(pitch),target.z+dist*Math.cos(yaw)*Math.cos(pitch));camera.lookAt(target);camera.setViewOffset(w,h,0,h*.085,w,h);camera.updateMatrixWorld();
 const g=screen(wristNow());$('grip').style.transform=`translate(${g.x}px,${g.y}px)`;
 const deg=Math.round((theta+rest)*57.3);$('deg').textContent=Math.max(0,deg)+'°';$('word').textContent=f<.12?'straight':f>.8?'fully bent':'bent';words();
 renderer.render(scene,camera);
}
const W=window as unknown as Record<string,unknown>;
W.__move={frame,set:(x:number)=>{want=MIN+(MAX-MIN)*x;},snap:()=>{theta=want;},mode:setMode,view:(y:number,p:number)=>{yaw=y;pitch=p;},grip:(on:boolean)=>$('grip').classList.toggle('on',on),manual:false,stats:()=>({muscles:drawn.filter(d=>d.role).map(d=>d.name),tris:renderer.info.render.triangles})};
want=theta=0;let t0=performance.now();const loop=(t:number)=>{requestAnimationFrame(loop);const dt=Math.min(.05,(t-t0)/1000);t0=t;if(!(W.__move as {manual:boolean}).manual)frame(dt);};requestAnimationFrame(loop);
W.__ready=true;
