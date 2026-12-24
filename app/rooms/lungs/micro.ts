import * as T from 'three';
import {seeded, smooth, std, tagged, tube, type Frame, type MicroWorld} from '../stage';

// The lungs' three microscopic levels: air sacs in bunches, one sac, and the thin wall where air meets blood. Original and
// schematic: real sacs are far more numerous, and the wall between air and blood is far thinner than it is drawn here.

/** One breath drives everything: the lungs, the diaphragm, the moving air and the microscopic worlds. */
export const breath={/** 0 = breathed out, 1 = full. */ v:0,/** How big the breaths are, 0–1. */ depth:.5,phase:0,rate:12,share:.4,/** +1 in, −1 out, 0 = the pause. */ dir:0};
export const OXYGEN='#a8fff0',CARBON='#ffb04a';
const DARK=new T.Color('#5f3f8c'),BRIGHT=new T.Color('#f0382c');

// ---------- soft shapes: balls and rods melted together on a grid, then given a skin ----------
type V=readonly [number,number,number];
class Clay {
 readonly n:number[];readonly f:Float32Array;/** The two nearest shapes, for walls between neighbours. */ readonly g:Float32Array;private lo:T.Vector3;
 constructor(box:T.Box3,readonly h:number){const s=box.getSize(new T.Vector3());this.lo=box.min;this.n=[s.x,s.y,s.z].map(v=>Math.ceil(v/h)+1);const c=this.n[0]*this.n[1]*this.n[2];this.f=new Float32Array(c).fill(9);this.g=new Float32Array(c).fill(9);}
 /** Visits the grid points within `r` of the rod a–b. */
 private near(a:V,b:V,r:number,f:(i:number,d:number)=>void){
  const {n,h,lo}=this,l=[lo.x,lo.y,lo.z],A=[0,1,2].map(q=>Math.max(0,Math.floor((Math.min(a[q],b[q])-r-l[q])/h))),B=[0,1,2].map(q=>Math.min(n[q]-1,Math.ceil((Math.max(a[q],b[q])+r-l[q])/h)));
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],L=dx*dx+dy*dy+dz*dz||1;
  for(let k=A[2];k<=B[2];k++)for(let j=A[1];j<=B[1];j++)for(let i=A[0];i<=B[0];i++){const x=l[0]+i*h-a[0],y=l[1]+j*h-a[1],z=l[2]+k*h-a[2],t=Math.min(1,Math.max(0,(x*dx+y*dy+z*dz)/L));f(i+n[0]*(j+n[1]*k),Math.hypot(x-dx*t,y-dy*t,z-dz*t));}
 }
 rod(a:V,b:V,r:number,k=.05){this.near(a,b,r+k+this.h*4,(i,d)=>{const o=this.f[i],v=d-r,h=Math.max(k-Math.abs(o-v),0)/k;this.f[i]=Math.min(o,v)-h*h*k*.25;});return this;}
 ball(c:V,r:number,k=.05){return this.rod(c,c,r,k);}
 carve(a:V,b:V,r:number,k=.001){this.near(a,b,r+k+this.h*4,(i,d)=>{const o=this.f[i],v=r-d,h=Math.max(k-Math.abs(o-v),0)/k;if(o<8)this.f[i]=Math.max(o,v)+h*h*k*.25;});return this;}
 /** A bunch of hollow bubbles sharing thin walls. */
 bubbles(list:{c:V;r:number}[],wall:number,hollow:boolean){
  for(const {c,r} of list)this.near(c,c,r+this.h*5,(i,d)=>{const v=d-r;if(v<this.f[i]){this.g[i]=this.f[i];this.f[i]=v;}else if(v<this.g[i])this.g[i]=v;});
  if(hollow)for(let i=0;i<this.f.length;i++){const a=this.f[i];if(a<8)this.f[i]=Math.max(a,-Math.max(a+wall,(a-this.g[i])*.5+wall*.5));}return this;}
 /** Skin the clay. `keep` drops what will never be seen. */
 mesh(keep?:(x:number,y:number,z:number)=>boolean,relax=2):T.BufferGeometry{
  const {n,h,f,lo}=this,X=1,Y=n[0],Z=n[0]*n[1],ids=new Int32Array(f.length).fill(-1),pos:number[]=[],idx:number[]=[],D=[X,Y,Z];
  for(let k=0;k<n[2]-1;k++)for(let j=0;j<n[1]-1;j++)for(let i=0;i<n[0]-1;i++){
   const o=i+Y*j+Z*k;let any=0;for(let c=0;c<8;c++)if(f[o+(c&1)+(c>>1&1)*Y+(c>>2)*Z]<0)any++;if(!any||any===8)continue;if(keep&&!keep(lo.x+i*h,lo.y+j*h,lo.z+k*h))continue;
   let m=0,x=0,y=0,z=0;
   for(let c=0;c<8;c++)for(let q=0;q<3;q++){const bit=1<<q;if(c&bit)continue;const e=c|bit,p=f[o+(c&1)+(c>>1&1)*Y+(c>>2)*Z],r=f[o+(e&1)+(e>>1&1)*Y+(e>>2)*Z];if((p<0)===(r<0))continue;const t=p/(p-r);x+=(c&1)+(q===0?t:0);y+=(c>>1&1)+(q===1?t:0);z+=(c>>2)+(q===2?t:0);m++;}
   ids[o]=pos.length/3;pos.push(lo.x+(i+x/m)*h,lo.y+(j+y/m)*h,lo.z+(k+z/m)*h);}
  for(let k=1;k<n[2]-1;k++)for(let j=1;j<n[1]-1;j++)for(let i=1;i<n[0]-1;i++){const o=i+Y*j+Z*k,a=f[o]<0;
   for(let q=0;q<3;q++){if(a===(f[o+D[q]]<0))continue;const u=D[(q+1)%3],w=D[(q+2)%3],s0=ids[o-u-w],s1=ids[o-w],s2=ids[o],s3=ids[o-u];if(s0<0||s1<0||s2<0||s3<0)continue;if(a)idx.push(s0,s1,s2,s0,s2,s3);else idx.push(s0,s2,s1,s0,s3,s2);}}
  for(let r=0;r<relax;r++){const s=new Float32Array(pos.length),c=new Float32Array(pos.length/3);for(let t=0;t<idx.length;t+=3)for(let q=0;q<3;q++){const a=idx[t+q],b=idx[t+(q+1)%3];for(let e=0;e<3;e++){s[a*3+e]+=pos[b*3+e];s[b*3+e]+=pos[a*3+e];}c[a]++;c[b]++;}for(let i=0;i<pos.length;i++){const m=c[Math.floor(i/3)];if(m)pos[i]+=(s[i]/m-pos[i])*.5;}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
 }
}
/** Cuts a material along a plane (keeping n·p < d) and paints the cut face flat, so thin walls look solid. */
function sliced(m:T.MeshStandardMaterial,n:T.Vector3,d:number,flesh:string,top=9){
 m.side=T.DoubleSide;const u={uN:{value:n},uD:{value:d},uF:{value:new T.Color(flesh)},uTop:{value:top}};
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader='varying vec3 vP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;');
  s.fragmentShader='varying vec3 vP;uniform vec3 uN,uF;uniform float uD,uTop;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','if(dot(vP,uN)>uD||vP.y>uTop)discard;').replace('#include <opaque_fragment>','if(!gl_FrontFacing)outgoingLight=uF*.95+totalEmissiveRadiance;\n#include <opaque_fragment>');};
 m.customProgramCacheKey=()=>'lungs-sliced';return m;
}
const dots=(group:T.Group,g:T.BufferGeometry,color:string,n:number,onTop=true)=>{const m=new T.InstancedMesh(g,new T.MeshBasicMaterial({color,transparent:true,depthTest:!onTop}),n);m.renderOrder=8;m.frustumCulled=false;group.add(m);return m;};
/** Moving crowds: their bounds would go stale, and taps would miss them. */
const EVERYWHERE=new T.Sphere(new T.Vector3(),4);
const M=new T.Matrix4(),Q=new T.Quaternion(),P=new T.Vector3(),S=new T.Vector3(),UP=new T.Vector3(0,1,0),A=new T.Vector3(),B=new T.Vector3(),COL=new T.Color();
const put=(m:T.InstancedMesh,i:number,p:T.Vector3,s:number,q:T.Quaternion=Q.identity())=>m.setMatrixAt(i,M.compose(p,q,S.setScalar(s)));
/** Which gas is on show: both, except on the journey steps about one of them. */
const gases=(f:Frame)=>({oxygen:f.step===null||f.step<6,carbon:f.step===null||f.step>=6});
/** A red blood cell: a disc, dented on both sides. */
function redCell(r:number,seg=28){const p:T.Vector2[]=[];const n=9;for(let i=0;i<=n;i++){const x=i/n;p.push(new T.Vector2(x*r,-r*(.115+.42*x*x-.4*x**4)*Math.sqrt(Math.max(0,1-x*x))*1.15));}for(let i=n-1;i>=0;i--)p.push(new T.Vector2(p[i].x,-p[i].y));return new T.LatheGeometry(p,seg);}
/** A net of six- and five-sided meshes on a ball, like the capillaries around an air sac. */
function net(){
 const ico=new T.IcosahedronGeometry(1,1).getAttribute('position'),key=(v:T.Vector3)=>v.toArray().map(x=>Math.round(x*500)).join(),faces:T.Vector3[]=[],edge=new Map<string,number[]>();
 for(let i=0;i<ico.count;i+=3){const v=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(ico,i+k));faces.push(v[0].clone().add(v[1]).add(v[2]).normalize());for(let k=0;k<3;k++){const e=[key(v[k]),key(v[(k+1)%3])].sort().join('|');(edge.get(e)??edge.set(e,[]).get(e)!).push(i/3);}}
 return {nodes:faces,edges:[...edge.values()].filter(e=>e.length===2) as [number,number][]};
}

// ---------- level 5: bunches of air sacs ----------
/** The last twig of the airways ends in bunches of sacs. One bunch wears its net of blood vessels; the other is cut open. */
export function buildSacs():MicroWorld{
 const rnd=seeded(19),group=new T.Group(),swell:T.Object3D[]=[];
 const add=(g:T.BufferGeometry,m:T.Material,id:string,to:T.Object3D=group)=>{const o=new T.Mesh(g,m);o.userData.id=id;to.add(o);return o;};
 const bunch=(path:V[],count:number)=>{
  const list:{c:V;r:number}[]=[];const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));let guard=0;
  while(list.length<count&&guard++<20000){const s=.1+.92*rnd(),c=curve.getPoint(Math.min(1,s)),r=.112+.035*rnd(),d=new T.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).normalize(),o=c.addScaledVector(d,(.1+r*.72)*(guard>3000?1.7*rnd()+.4:1));
   if(o.y<.36&&list.every(b=>Math.hypot(b.c[0]-o.x,b.c[1]-o.y,b.c[2]-o.z)>(b.r+r)*.62))list.push({c:[o.x,o.y,o.z],r});}
  return list;};
 const box=(list:{c:V;r:number}[],extra:V[]=[])=>{const b=new T.Box3();for(const {c,r} of list)b.union(new T.Box3(new T.Vector3(c[0]-r,c[1]-r,c[2]-r),new T.Vector3(c[0]+r,c[1]+r,c[2]+r)));for(const e of extra)b.expandByPoint(new T.Vector3(...e));return b.expandByScalar(.06);};
 // The twig comes down and splits in two.
 const stem:V[]=[[.06,1.12,-.02],[.04,.86,0],[.02,.62,0]],leftDuct:V[]=[[.02,.62,0],[-.16,.42,.02],[-.38,.2,.03],[-.5,-.08,.04]],rightDuct:V[]=[[.02,.62,0],[.18,.4,0],[.34,.14,0],[.42,-.16,0],[.36,-.4,0]];
 const left=bunch([[-.36,.22,.03],[-.5,.0,.04],[-.46,-.3,.05]],40),right=bunch([[.3,.2,0],[.42,-.1,0],[.36,-.38,0]],50);
 const N=new T.Vector3(.06,.05,1).normalize(),CUT=.015;
 // Left: whole.
 const whole=new T.Group();group.add(whole);swell.push(whole);whole.position.set(...leftDuct[1]);
 const sac=std('#e79a92',{roughness:.42});const inner=new T.Group();inner.position.set(-leftDuct[1][0],-leftDuct[1][1],-leftDuct[1][2]);whole.add(inner);
 const lg=new Clay(box(left),.021);lg.bubbles(left,0,false);add(lg.mesh(undefined,1),sac,'alveoli',inner);
 // Right: cut open, so the sacs show as rooms around a corridor.
 const open=new T.Group();group.add(open);swell.push(open);open.position.set(...rightDuct[1]);const openIn=new T.Group();openIn.position.set(-rightDuct[1][0],-rightDuct[1][1],-rightDuct[1][2]);open.add(openIn);
 const rg=new Clay(box(right),.0145);rg.bubbles(right,.03,true);for(let i=0;i<rightDuct.length-1;i++)rg.carve(rightDuct[i],rightDuct[i+1],.108-.008*i,.09);
 add(rg.mesh((x,y,z)=>x*N.x+y*N.y+z*N.z<CUT+.05,1),sliced(std('#dd8f88',{roughness:.5}),N,CUT,'#f7b8a4'),'alveoli',openIn);
 // The twig itself: a tube with a wall, opened along its front.
 const pipe=new Clay(new T.Box3(new T.Vector3(-.42,.02,-.25),new T.Vector3(.5,1.2,.25)),.017);
 for(let i=0;i<2;i++)pipe.rod(stem[i],stem[i+1],.135-.012*i,.03);pipe.rod(rightDuct[0],rightDuct[1],.122,.05).rod(rightDuct[1],[.215,.33,0],.12,.03);pipe.rod(leftDuct[0],leftDuct[1],.115,.05).rod(leftDuct[1],[-.25,.32,.02],.1,.03);
 for(let i=0;i<2;i++)pipe.carve(i?stem[i]:[.07,1.3,-.03],stem[i+1],.098-.008*i);pipe.carve(rightDuct[0],rightDuct[1],.086).carve(rightDuct[1],rightDuct[2],.084).carve(leftDuct[0],leftDuct[1],.086).carve(leftDuct[1],leftDuct[2],.08);
 const twig=sliced(std('#efc3a8',{roughness:.45}),N,CUT,'#fbd2b8',1.1);add(pipe.mesh((x,y,z)=>z<.08,1),twig,'bronchioles');
 // Bands of muscle that can narrow it.
 const band=sliced(std('#b4483e',{roughness:.45}),N,CUT,'#d9766a');
 for(let i=0;i<7;i++){const t=i/7,c=new T.CatmullRomCurve3(stem.map(p=>new T.Vector3(...p))).getPoint(.12+t*.78),r=.137-.02*t,pts:number[][]=[];for(let a=0;a<=20;a++){const w=a/20*6.283;pts.push([c.x+Math.cos(w)*r,c.y+Math.sin(w+i)*.018,c.z+Math.sin(w)*r]);}add(tube(pts,.0135,40,7),band,'muscle');}
 // The blood's side: a dark branch arrives, a bright one leaves, and a fine net joins them around every sac.
 const artery=std('#5a63b8',{roughness:.35}),vein=std('#dc3b30',{roughness:.35});
 const aPath=[[-.2,1.1,-.1],[-.21,.8,-.07],[-.33,.5,.0],[-.62,.33,.1],[-.72,.1,.16]],vPath=[[-.86,1.06,-.12],[-.84,.72,-.06],[-.87,.36,-.02],[-.83,.05,.06],[-.72,-.22,.16],[-.52,-.42,.2]];
 add(tube(aPath,.042,60,14),artery,'arteries');add(tube([[-.33,.5,0],[-.3,.3,.17],[-.24,.1,.24]],.024,30,10),artery,'arteries',group);add(tube(vPath,.047,60,14),vein,'veins');add(tube([[-.85,.2,.02],[-.74,.0,.18],[-.62,-.06,.25]],.022,30,10),vein,'veins');
 const {nodes,edges}=net(),cyl=new T.CylinderGeometry(1,1,1,6,1,true),links:{a:T.Vector3;b:T.Vector3}[]=[];
 const wrap=(list:{c:V;r:number}[],keep:(p:T.Vector3)=>boolean)=>{for(const s of list){const spin=new T.Quaternion().setFromEuler(new T.Euler(rnd()*6,rnd()*6,0)),C=new T.Vector3(...s.c),at=nodes.map(n=>n.clone().applyQuaternion(spin).multiplyScalar(s.r+.006).add(C)),free=at.map(p=>keep(p)&&list.every(o=>o===s||p.distanceTo(A.set(...o.c))>o.r+.004));
  for(const [i,j] of edges)if(free[i]&&free[j])links.push({a:at[i],b:at[j]});}};
 const mesh=(to:T.Group)=>{const m=new T.InstancedMesh(cyl,std('#ffffff',{roughness:.35}),links.length);links.forEach(({a,b},i)=>{const d=A.copy(b).sub(a),l=d.length();m.setMatrixAt(i,M.compose(P.copy(a).add(b).multiplyScalar(.5),Q.setFromUnitVectors(UP,d.divideScalar(l)),S.set(.0085,l*1.12,.0085)));
   const f=smooth(-.16,.2,P.y*-.9+(-P.x-.45)*.35+.02+(rnd()-.5)*.12);m.setColorAt(i,COL.copy(DARK).lerp(BRIGHT,f));});m.userData.id='capillary';m.frustumCulled=false;to.add(m);links.length=0;};
 wrap(left,p=>p.z>-.4);mesh(inner);wrap(right,p=>p.dot(N)<CUT-.01&&p.x>.45);mesh(openIn);
 // Air going down the twig and into the rooms, blood cells riding past.
 const curve=new T.CatmullRomCurve3([...stem.slice(0,2),...rightDuct].map(p=>new T.Vector3(...p))),ends=right.filter(s=>{const d=P.set(...s.c).dot(N);return d<.08&&d>-.14;}),bead=new T.SphereGeometry(1,8,6);
 const air=dots(group,bead,OXYGEN,34),waste=dots(group,bead,CARBON,22),seeds=Array.from({length:34},()=>[rnd(),rnd()]);
 
 const flow=(m:T.InstancedMesh,out:boolean,t:number,show:boolean)=>{m.visible=show;if(!show)return;for(let i=0;i<m.count;i++){const [k,j]=seeds[i],s0=(t*.16+k)%1,s=out?1-s0:s0,e=ends[(i*7+(out?3:0))%ends.length],turn=.42+.5*((i*13)%10)/10;
   if(s<.72)curve.getPoint(s/.72*turn,P);else{curve.getPoint(turn,P);P.lerp(A.set(...e.c),smooth(.72,1,s));}
   P.x+=Math.sin(i*4+t*.7)*.022;P.y+=(j-.5)*.05;P.z=Math.max(P.z,0)+.02;put(m,i,P,.0145*Math.min(1,s0*9,(1-s0)*7));}m.instanceMatrix.needsUpdate=true;};
 // The branch the air takes ends in rooms close to the corridor's turn.
 for(const e of ends)e.c=[e.c[0],e.c[1],0.01];
 return {group,box:new T.Box3(new T.Vector3(-.92,-.62,-.3),new T.Vector3(.72,1.1,.3)),yaw:.12,pitch:.05,margin:.96,...picker(group,(m,p)=>m.userData.clip&&p.dot(N)>CUT),
  update(f){const s=1+(f.reduced?.02:.085)*breath.v*(.5+breath.depth);for(const g of swell)g.scale.setScalar(s);const g=gases(f),t=f.reduced?.6:f.t;flow(air,false,t,g.oxygen);flow(waste,true,t,g.carbon);}};
}
/** Taps that ignore whatever the cut has taken away. What is seen through a clear wall wins over the wall. */
function picker(group:T.Group,gone:(m:T.Object3D,p:T.Vector3)=>boolean,through:string[]=[]){
 const base=tagged(group);group.traverse(o=>{const m=o as T.Mesh;if(m.isMesh&&(m.material as T.Material).customProgramCacheKey?.()==='lungs-sliced')m.userData.clip=true;});
 return {focus:base.focus,pick:(r:T.Raycaster)=>{const list:T.Object3D[]=[];group.traverse(o=>{if((o as T.Mesh).isMesh&&o.userData.id&&o.visible)list.push(o);});const hits=r.intersectObjects(list,false).filter(h=>!gone(h.object,h.object.worldToLocal(P.copy(h.point)))).map(h=>h.object.userData.id as string);return hits.find(id=>through.includes(id))??hits[0]??null;}};
}

// ---------- level 6: one air sac ----------
/** One sac, opened. Its wall is so thin that the blood shows through. */
export function buildAlveolus():MicroWorld{
 const rnd=seeded(41),group=new T.Group(),all=new T.Group();group.add(all);const N=new T.Vector3(.1,.16,1).normalize(),CUT=.3;
 const add=(g:T.BufferGeometry,m:T.Material,id:string,o=0)=>{const x=new T.Mesh(g,m);x.userData.id=id;x.renderOrder=o;all.add(x);return x;};
 const lim=new T.Box3(new T.Vector3(-1.2,-1.2,-1.2),new T.Vector3(1.2,1.62,.75));
 // Flask shape: the sac, and its mouth towards the corridor above. The wall is one skin; the rim makes it look thick.
 const skin=new Clay(lim,.045).ball([0,0,0],1,.2).rod([0,1,-.05],[0,1.9,-.08],.44,.32).mesh((x,y,z)=>z<.72&&y<1.5,3);
 const cells=Array.from({length:26},(_,i)=>{const y=1-2*(i+.5)/26,r=Math.sqrt(1-y*y),a=i*2.39996;return new T.Vector3(Math.cos(a)*r+(rnd()-.5)*.25,y+(rnd()-.5)*.2,Math.sin(a)*r+(rnd()-.5)*.25).normalize();});
 // The flat cells' borders are drawn by the material: near the line between two centres.
 const paint=(m:T.MeshStandardMaterial)=>{m.side=T.DoubleSide;m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uN:{value:N},uD:{value:CUT},uC:{value:cells}});s.vertexShader='varying vec3 vP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;');
  s.fragmentShader='varying vec3 vP;uniform vec3 uN;uniform float uD;uniform vec3 uC[26];\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','if(dot(vP,uN)>uD||vP.y>1.4)discard;')
   .replace('#include <color_fragment>','#include <color_fragment>\nvec3 q=normalize(vP);q=normalize(q+.05*vec3(sin(q.y*11.+q.z*5.),sin(q.z*9.+q.x*6.),sin(q.x*10.+q.y*4.)));float a=-1.,b=-1.;for(int i=0;i<26;i++){float d=dot(q,uC[i]);if(d>a){b=a;a=d;}else if(d>b)b=d;}float e=smoothstep(.0,.035,a-b);diffuseColor.rgb=mix(vec3(.62,.24,.24),diffuseColor.rgb,e);diffuseColor.a*=mix(1.5,1.-.2*smoothstep(.7,1.,a),e);');};m.customProgramCacheKey=()=>'lungs-cells';return m;};
 add(skin,paint(std('#f0a596',{transparent:true,opacity:.6,roughness:.35,depthWrite:false})),'type1',3).userData.clip=true;
 // The cut edge, as a soft lip.
 const rim:number[][]=[],R=Math.sqrt(1-CUT*CUT),U=new T.Vector3(1,0,0).addScaledVector(N,-N.x).normalize(),W=N.clone().cross(U),mid=N.clone().multiplyScalar(CUT);
 const on=(x:number,y:number)=>mid.clone().addScaledVector(U,x).addScaledVector(W,y).toArray();
 rim.push(on(.33,1.36),on(.33,1.2),on(.36,1.04),on(.47,.88));for(let i=0;i<=40;i++){const a=.98-(i/40)*(2*.98+Math.PI);rim.push(on(Math.cos(a)*R,Math.sin(a)*R));}rim.push(on(-.47,.88),on(-.36,1.04),on(-.33,1.2),on(-.33,1.36));
 add(tube(rim,.036,220,12),std('#f6c3b2',{roughness:.4}),'type1');
 // Nuclei: each flat cell has one, a low bump.
 const flat=new T.SphereGeometry(1,18,12),nuc=std('#a06a9c',{roughness:.45});for(const c of cells){if(c.dot(N)>CUT-.16||c.y>.72)continue;const o=add(flat,nuc,'type1');o.position.copy(c).multiplyScalar(.985);o.quaternion.setFromUnitVectors(UP,c);o.scale.set(.085,.022,.062);}
 // The capillary net outside, melted into one smooth mesh, with red cells riding through it.
 const {nodes,edges}=net(),spin=new T.Quaternion().setFromEuler(new T.Euler(.35,.2,.1)),at=nodes.map(n=>n.clone().applyQuaternion(spin)),ok=at.map(p=>p.dot(N)<CUT-.05&&!(p.y>.84)),out=1.085,links=edges.filter(([i,j])=>ok[i]&&ok[j]);
 const clay=new Clay(new T.Box3(new T.Vector3(-1.3,-1.3,-1.3),new T.Vector3(1.3,1.1,.6)),.034);
 for(const [i,j] of links){let a=at[i].clone().multiplyScalar(out);for(let s=1;s<=4;s++){const b=at[i].clone().lerp(at[j],s/4).normalize().multiplyScalar(out);clay.rod(a.toArray() as unknown as V,b.toArray() as unknown as V,.076,.05);a=b;}}
 add(clay.mesh(undefined,2),std('#ff6d5c',{transparent:true,opacity:.55,roughness:.25,depthWrite:false}),'capillary',1);
 const rc=new T.InstancedMesh(redCell(.062,16),std('#ffffff',{roughness:.4}),84);rc.userData.id='red-cells';rc.frustumCulled=false;rc.boundingSphere=EVERYWHERE;all.add(rc);
 const next=at.map((_,i)=>links.filter(e=>e.includes(i)).map(e=>e[0]===i?e[1]:e[0]).filter(j=>at[j].x>at[i].x+.02)),starts=at.map((_,i)=>i).filter(i=>next[i].length&&at[i].x<-.35);
 const riders=Array.from({length:84},()=>{const a=starts[Math.floor(rnd()*starts.length)];return {a,b:next[a][0],s:rnd(),age:0};});
 const hop=(r:typeof riders[number])=>{const n=next[r.b];if(n.length){r.a=r.b;r.b=n[Math.floor(rnd()*n.length)];}else{r.a=starts[Math.floor(rnd()*starts.length)];r.b=next[r.a][Math.floor(rnd()*next[r.a].length)];r.age=0;}};
 for(let k=0;k<9;k++)for(const r of riders)if(rnd()<.6)hop(r);
 // Plump cells that make surfactant, with its droplets on their surface.
 const t2=std('#e6b04e',{roughness:.4}),drop=std('#fff0b8',{roughness:.2}),homes=[new T.Vector3(-.62,-.52,-.58),new T.Vector3(.58,-.2,-.78),new T.Vector3(-.3,.5,-.82),new T.Vector3(.72,-.62,-.18)].map(v=>v.normalize());
 const body=new Clay(new T.Box3(new T.Vector3(-.3,-.1,-.3),new T.Vector3(.3,.3,.3)),.022);for(let i=0;i<6;i++){const a=i/6*6.283;body.ball([Math.cos(a)*.075,.055,Math.sin(a)*.07],.075,.06);}body.ball([0,.1,0],.085,.07);const bg=body.mesh(undefined,2);
 const hair=new T.CylinderGeometry(.0045,.0045,.03,5),grain=new T.SphereGeometry(.019,10,8);
 for(const h of homes){const g=new T.Group();g.position.copy(h).multiplyScalar(.99);g.quaternion.setFromUnitVectors(UP,h.clone().negate());all.add(g);const o=(ge:T.BufferGeometry,m:T.Material,x=0,y=0,z=0)=>{const q=new T.Mesh(ge,m);q.position.set(x,y,z);q.userData.id='type2';g.add(q);return q;};o(bg,t2);
  for(let i=0;i<22;i++){const a=i*2.4,r=.021*Math.sqrt(i);const q=o(hair,t2,Math.cos(a)*r,.19-r*r*2.6,Math.sin(a)*r);q.rotation.set(Math.sin(a)*r*3,0,-Math.cos(a)*r*3);}
  for(let i=0;i<7;i++){const a=i*.9+.3;o(grain,drop,Math.cos(a)*.128,.075+.03*Math.sin(i*2),Math.sin(a)*.122);}}
 // The wet film with surfactant, just inside the wall.
 const film=add(new T.SphereGeometry(.945,64,40),new T.MeshStandardMaterial({color:'#bfeaff',transparent:true,opacity:.08,roughness:.04,metalness:.1,envMapIntensity:2.2,depthWrite:false,side:T.BackSide}),'surfactant',4);
 (film.material as T.MeshStandardMaterial).onBeforeCompile=s=>{Object.assign(s.uniforms,{uN:{value:N}});s.vertexShader='varying vec3 vP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;');s.fragmentShader='varying vec3 vP;uniform vec3 uN;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','if(dot(vP,uN)>.3||vP.y>.86)discard;');};film.userData.clip=true;
 // The cleaner: it creeps over the wall, swallowing dust.
 const mac=new T.Group();all.add(mac);const mb=new Clay(new T.Box3(new T.Vector3(-.4,-.16,-.4),new T.Vector3(.4,.32,.4)),.024).ball([0,.07,0],.135,.05).ball([.08,.06,.05],.1,.08);for(let i=0;i<7;i++){const a=i*.9+.4*Math.sin(i*5),l=.2+.09*Math.sin(i*3.3);mb.rod([Math.cos(a)*.08,.04,Math.sin(a)*.08],[Math.cos(a)*l,.012,Math.sin(a)*l],.034,.07);}
 const mm=std('#9fc6a4',{roughness:.45}),part=(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.userData.id='macrophage';mac.add(o);return o;};part(mb.mesh(undefined,2),mm);
 const dust=std('#4a4038',{roughness:.8});for(let i=0;i<8;i++)part(new T.IcosahedronGeometry(.016+.008*rnd(),0),dust,Math.cos(i*2.1)*.09,.16+.02*Math.sin(i*3),Math.sin(i*2.1)*.08);
 // Air in, waste out.
 const bead=new T.SphereGeometry(1,8,6),air=dots(all,bead,OXYGEN,44),waste=dots(all,bead,CARBON,30);air.renderOrder=waste.renderOrder=9;
 const goals=Array.from({length:44},()=>{let v:T.Vector3;do v=new T.Vector3(rnd()*2-1,rnd()*1.7-1,-rnd()).normalize();while(v.dot(N)>-.05);return {v,k:rnd(),x:(rnd()-.5)*.5};});
 const stream=(m:T.InstancedMesh,outwards:boolean,t:number)=>{for(let i=0;i<m.count;i++){const g=goals[(i+(outwards?9:0))%44],s0=(t*.13+g.k)%1,s=outwards?1-s0:s0;A.set(g.x,1.45-s*.9,.02);B.copy(g.v).multiplyScalar(1.09);const k=smooth(.12,1,s);P.copy(A).lerp(B,k*k);P.x+=Math.sin(t*.8+i)*.03*(1-k);put(m,i,P,.021*Math.min(1,s0*8,(1-s0)*8));}m.instanceMatrix.needsUpdate=true;};
 const mp=new T.Vector3(),mq=new T.Quaternion();
 return {group,box:new T.Box3(new T.Vector3(-1.12,-1.12,-1),new T.Vector3(1.12,1.36,.3)),yaw:.1,pitch:.14,margin:.93,...picker(group,(m,p)=>m.userData.clip&&p.dot(N)>CUT,['red-cells']),
  update(f){
   const t=f.reduced?.8:f.t,dt=f.reduced?0:f.dt;all.scale.setScalar(1+(f.reduced?.015:.06)*breath.v*(.5+breath.depth));
   riders.forEach((r,i)=>{r.s+=dt*.85;r.age+=dt;if(r.s>1){r.s-=1;hop(r);}A.copy(at[r.a]);B.copy(at[r.b]);P.copy(A).lerp(B,r.s).normalize();const bright=smooth(-.55,.35,P.x);Q.setFromUnitVectors(UP,S.copy(P));P.multiplyScalar(out);put(rc,i,P,Math.min(1,.25+r.age*3),Q);rc.setColorAt(i,COL.copy(DARK).lerp(BRIGHT,bright));});rc.instanceMatrix.needsUpdate=true;rc.instanceColor!.needsUpdate=true;
   const g=gases(f);air.visible=g.oxygen;waste.visible=g.carbon;if(g.oxygen)stream(air,false,t);if(g.carbon)stream(waste,true,t);
   mp.set(.16+.16*Math.sin(t*.11),-.5+.07*Math.cos(t*.17),-.62).normalize();mac.position.copy(mp).multiplyScalar(.965);mac.quaternion.copy(mq.setFromUnitVectors(UP,mp.negate()));mac.scale.set(1+.07*Math.sin(t*.9),1+.05*Math.sin(t*.7+1),1+.07*Math.cos(t*.8));
  }};
}

// ---------- level 7: where air meets blood ----------
const RY=.52,RZ=.66,LONG=1.75;
/** One layer of the wall: an arch that follows the vessel, from angle t0 (front) over the top to t1. */
function arch(o1:number,o2:number,t0:number,t1:number,bump?:(x:number,a:number)=>number){
 const X=72,N=40,pos:number[]=[],idx:number[]=[],ring=(N+1)*2;
 for(let i=0;i<=X;i++){const x=(i/X*2-1)*LONG;for(let side=0;side<2;side++)for(let j=0;j<=N;j++){const k=side?1-j/N:j/N,a=t0+(t1-t0)*k,e=Math.min(k,1-k)*(t1-t0),thin=Math.sqrt(Math.min(1,e/.07)),w=.016*Math.sin(x*2.3+a*2)+.01*Math.sin(x*4.1-a*3),c=(o1+o2)/2,o=c+(side?-1:1)*(o2-o1)/2*thin+w+(bump?(side?bump(x,a)*-.4:bump(x,a)):0);pos.push(x,Math.cos(a)*(RY+o),-Math.sin(a)*(RZ+o));}
  if(i)for(let j=0;j<ring;j++){const n=(j+1)%ring,p=(i-1)*ring,q=i*ring;idx.push(p+j,q+j,p+n,p+n,q+j,q+n);}}
 // Closed ends.
 for(const end of [0,X])for(let j=0;j<N;j++){const b=end*ring,a=b+j,c=b+j+1,d=b+ring-1-j,e=b+ring-2-j;if(end)idx.push(a,d,c,c,d,e);else idx.push(a,c,d,c,e,d);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
/** The wall between air (above) and blood (below), stretched about ten times thicker than life so its layers can be seen. */
export function buildBarrier():MicroWorld{
 const rnd=seeded(77),group=new T.Group();
 const add=(g:T.BufferGeometry,m:T.Material,id:string,o=0)=>{const x=new T.Mesh(g,m);x.userData.id=id;x.renderOrder=o;group.add(x);return x;};
 const hill=(x0:number,a0:number,h:number)=>(x:number,a:number)=>h*Math.exp(-(((x-x0)/.2)**2)-(((a-a0)/.3)**2)),hump=hill(-.55,.0,.085);
 add(arch(0,.055,-1.02,4.3),std('#dc6352',{roughness:.42}),'capillary');
 add(arch(.04,.092,-.86,1.45),std('#dfab3e',{roughness:.6}),'membrane');
 add(arch(.085,.172,-.7,1.45,hump),std('#ee9f8d',{roughness:.4}),'type1');
 add(arch(.165,.235,-.54,1.45,(x,a)=>hump(x,a)*1.05),std('#6fc8ee',{transparent:true,opacity:.5,roughness:.05,envMapIntensity:1.6,depthWrite:false}),'surfactant',3);
 // Nuclei: one in the flat cell, one in the vessel's lining below.
 const nu=std('#8d5c9e',{roughness:.4}),n1=add(new T.SphereGeometry(1,28,18),nu,'type1');n1.scale.set(.17,.05,.12);n1.position.set(-.55,RY+.155,.12);
 const n2=add(new T.SphereGeometry(1,28,18),nu.clone(),'capillary');n2.scale.set(.2,.045,.13);n2.position.set(.42,-RY+.12,-.3);n2.rotation.x=.75;
 // Surfactant: little two-tailed molecules standing on the film, tails to the air.
 const head=new T.SphereGeometry(1,8,6),lip=new T.InstancedMesh(head,std('#e8f8ff',{roughness:.25}),300),tails=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,5),std('#f5d58a',{roughness:.5}),600);
 const spots=Array.from({length:300},(_,i)=>{const row=i%6,x=(Math.floor(i/6)/49*2-1)*LONG*.99+(rnd()-.5)*.03+(row%2)*.03,a=-.46+row*.19+(rnd()-.5)*.03;return {x,a,k:rnd()};});
 for(const m of [lip,tails]){m.userData.id='surfactant';m.frustumCulled=false;group.add(m);}
 const place=()=>{spots.forEach(({x,a,k},i)=>{const w=.016*Math.sin(x*2.3+a*2)+.01*Math.sin(x*4.1-a*3)+hump(x,a)*1.05,o=.247+w,sway=Math.sin(k*6)*.12;A.set(0,Math.cos(a)/RY,-Math.sin(a)/RZ).normalize();P.set(x,Math.cos(a)*(RY+o),-Math.sin(a)*(RZ+o));put(lip,i,P,.0165);
   for(let q=0;q<2;q++){B.copy(A);B.x+=sway+(q?.12:-.12);B.normalize();Q.setFromUnitVectors(UP,B);tails.setMatrixAt(i*2+q,M.compose(S.copy(P).addScaledVector(B,.043).clone(),Q,new T.Vector3(.0042,.062,.0042)));}});lip.instanceMatrix.needsUpdate=tails.instanceMatrix.needsUpdate=true;};
 place();
 // Red cells file through the vessel, one behind the other, and brighten as they fill up.
 const COUNT=6,GAP=.66,cell=new T.InstancedMesh(redCell(.36,44),std('#ffffff',{roughness:.38}),COUNT);cell.userData.id='red-cells';cell.frustumCulled=false;cell.boundingSphere=EVERYWHERE;group.add(cell);
 const cellAt=(i:number,t:number)=>((i*GAP+t*.15)%(COUNT*GAP))-COUNT*GAP/2,E=new T.Euler();
 // Molecules: two balls for oxygen, three in a row for carbon dioxide.
 const chain=(n:number)=>{const g=new T.SphereGeometry(1,12,9),p=g.getAttribute('position'),nn=g.getAttribute('normal'),ix=g.getIndex()!,pos:number[]=[],nor:number[]=[],idx:number[]=[];for(let k=0;k<n;k++){const s=n===3&&k===1?1.12:1,b=pos.length/3;for(let i=0;i<p.count;i++){pos.push(p.getX(i)*s+(k-(n-1)/2)*1.25,p.getY(i)*s,p.getZ(i)*s);nor.push(nn.getX(i),nn.getY(i),nn.getZ(i));}for(let i=0;i<ix.count;i++)idx.push(ix.getX(i)+b);}const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(pos,3));o.setAttribute('normal',new T.Float32BufferAttribute(nor,3));o.setIndex(idx);return o;};
 const gas=(n:number,color:string,count:number,id:string)=>{const m=new T.InstancedMesh(chain(n),std(color,{roughness:.25,emissive:color,emissiveIntensity:.45,depthTest:false,transparent:true}),count);m.renderOrder=8;m.frustumCulled=false;m.boundingSphere=EVERYWHERE;m.userData.id=id;group.add(m);return m;};
 const o2=gas(2,OXYGEN,30,'oxygen'),co2=gas(3,CARBON,22,'carbon-dioxide'),seeds=Array.from({length:30},()=>[rnd(),rnd(),rnd()]);
 const base=tagged(group);
 return {group,box:new T.Box3(new T.Vector3(-1.02,-.62,-.5),new T.Vector3(1.02,1.12,.6)),yaw:.2,pitch:.27,margin:.9,pick:base.pick,
  focus(id){base.focus(id);for(const [m,c,k] of [[o2,OXYGEN,'oxygen'],[co2,CARBON,'carbon-dioxide']] as const){const x=m.material as T.MeshStandardMaterial;x.emissive.set(c);x.emissiveIntensity=id===k?.9:.45;}},
  update(f){
   const t=f.reduced?1.3:f.t,g=gases(f);
   for(let i=0;i<COUNT;i++){const x=cellAt(i,t);P.set(x,-.02+.03*Math.sin(t*.5+i),.06);Q.setFromEuler(E.set(1.0+.2*Math.sin(t*.3+i*2),0,.45+.22*Math.sin(t*.27+i*1.7),'ZXY'));put(cell,i,P,1,Q);cell.setColorAt(i,COL.copy(DARK).lerp(BRIGHT,smooth(-.75,.55,x)));}
   cell.instanceMatrix.needsUpdate=true;cell.instanceColor!.needsUpdate=true;
   o2.visible=g.oxygen;co2.visible=g.carbon;
   // Oxygen sinks through the wall and rides off inside a red cell.
   if(g.oxygen){for(let i=0;i<o2.count;i++){const [a,b,c]=seeds[i],s=(t*.11+a)%1,k=smooth(.05,.72,s),x0=b*2.2-1.35;P.set(x0+.5*s+.05*Math.sin(t+i*2),1.22-k*(1.12+c*.22),.42-.2*k+(c-.5)*.2);P.x+=Math.max(0,s-.72)*.6;Q.setFromEuler(E.set(0,0,t*.7+i));put(o2,i,P,.026*Math.min(1,s*9,(1-s)*9),Q);}o2.instanceMatrix.needsUpdate=true;}
   // Carbon dioxide leaves the blood and rises into the air.
   if(g.carbon){for(let i=0;i<co2.count;i++){const [a,b,c]=seeds[29-i],s=(t*.12+a)%1,k=smooth(.2,1,s),x0=b*2.1-1.15;P.set(x0+.22*s+.05*Math.sin(t*1.1+i),-.18+c*.2+k*1.36,.3+.16*k+(c-.5)*.16);Q.setFromEuler(E.set(0,0,Math.sin(t*.5+i)*1.4));put(co2,i,P,.0225*Math.min(1,s*9,(1-s)*9),Q);}co2.instanceMatrix.needsUpdate=true;}
  }};
}
