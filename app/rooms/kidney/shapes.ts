import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {std, type MicroWorld} from '../stage';

// Building blocks for the kidney's microscopic worlds.

/** A smooth course through points, with a steady frame at every step, and the step each point falls on. */
export interface Course {p:T.Vector3[];t:T.Vector3[];n:T.Vector3[];b:T.Vector3[];mark:number[];len:number[]}
export function course(pts:number[][],step=.02,up=new T.Vector3(0,0,1)):Course{
 const q=pts.map(a=>new T.Vector3(a[0],a[1],a[2])),p:T.Vector3[]=[],mark:number[]=[];
 const at=(i:number)=>i<0?q[0].clone().multiplyScalar(2).sub(q[1]):i>=q.length?q[q.length-1].clone().multiplyScalar(2).sub(q[q.length-2]):q[i];
 for(let i=0;i<q.length-1;i++){
  const a=at(i-1),b=q[i],c=q[i+1],d=at(i+2),m=Math.max(2,Math.round(b.distanceTo(c)/step));mark.push(p.length);
  for(let k=0;k<m;k++){const u=k/m,u2=u*u,u3=u2*u;p.push(new T.Vector3().addScaledVector(a,.5*(-u+2*u2-u3)).addScaledVector(b,.5*(2-5*u2+3*u3)).addScaledVector(c,.5*(u+4*u2-3*u3)).addScaledVector(d,.5*(u3-u2)));}}
 mark.push(p.length);p.push(q[q.length-1].clone());
 const t=p.map((_,i)=>p[Math.min(p.length-1,i+1)].clone().sub(p[Math.max(0,i-1)]).normalize()),n:T.Vector3[]=[],b:T.Vector3[]=[],len=[0];let N=up.clone();
 p.forEach((_,i)=>{N=N.clone().addScaledVector(t[i],-N.dot(t[i])).normalize();n.push(N);b.push(t[i].clone().cross(N));if(i)len.push(len[i-1]+p[i].distanceTo(p[i-1]));});
 return {p,t,n,b,mark,len};
}
/** Skin over a stretch of a course: whole, or open between two angles (0 = towards `up`). */
export function skin(c:Course,rad:number|((i:number)=>number),o:{from?:number;to?:number;sides?:number;a0?:number;a1?:number;tint?:(i:number)=>T.Color}={}){
 const i0=o.from??0,i1=o.to??c.p.length-1,S=o.sides??14,a0=o.a0??0,a1=o.a1??Math.PI*2,r=typeof rad==='number'?()=>rad:rad,pos:number[]=[],nor:number[]=[],uv:number[]=[],col:number[]=[],idx:number[]=[],v=new T.Vector3();
 for(let i=i0;i<=i1;i++)for(let s=0;s<=S;s++){const a=a0+(a1-a0)*s/S,R=r(i);v.set(0,0,0).addScaledVector(c.n[i],Math.cos(a)).addScaledVector(c.b[i],Math.sin(a));
  nor.push(v.x,v.y,v.z);pos.push(c.p[i].x+v.x*R,c.p[i].y+v.y*R,c.p[i].z+v.z*R);uv.push(c.len[i],a);if(o.tint){const k=o.tint(i);col.push(k.r,k.g,k.b);}}
 for(let i=0;i<i1-i0;i++)for(let s=0;s<S;s++){const q=i*(S+1)+s;idx.push(q,q+1,q+S+1,q+1,q+S+2,q+S+1);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(o.tint)g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);
 return g;
}
/** The cut edge of an opened tube: a strip between two radii along one angle. */
export function lip(c:Course,r0:number,r1:number,angle:number,flip:boolean){
 const pos:number[]=[],idx:number[]=[],v=new T.Vector3();
 c.p.forEach((p,i)=>{v.set(0,0,0).addScaledVector(c.n[i],Math.cos(angle)).addScaledVector(c.b[i],Math.sin(angle));for(const r of [r0,r1])pos.push(p.x+v.x*r,p.y+v.y*r,p.z+v.z*r);
  if(i){const q=i*2;idx.push(...(flip?[q-2,q-1,q,q,q-1,q+1]:[q-2,q,q-1,q-1,q,q+1]));}});
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
/** Clear in the middle, coloured at the edges, like blown glass. */
export function glass(color:string,mid:number,edge:number,o:T.MeshStandardMaterialParameters={}){
 const m=std(color,{transparent:true,depthWrite:false,roughness:.2,...o});
 m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`float gf=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),1.7);diffuseColor.a=clamp(mix(${mid.toFixed(3)},${edge.toFixed(3)},gf)+length(emissive)*.5,0.,1.);\n#include <opaque_fragment>`);};
 m.customProgramCacheKey=()=>`glass-${mid}-${edge}`;return m;
}
/** A cell of a tube's wall: a rounded block, bent so that its flat faces follow a circle of radius `r`. +z is outwards. */
export function brick(w:number,h:number,d:number,r:number,round=.03){
 const g=new RoundedBoxGeometry(w,h,d,4,round),p=g.getAttribute('position') as T.BufferAttribute,n=g.getAttribute('normal') as T.BufferAttribute;
 // Extra columns are not needed: the wall is made of many cells, so each one bends only a little.
 for(let i=0;i<p.count;i++){const a=p.getX(i)/r,R=r+p.getZ(i),x=n.getX(i),z=n.getZ(i);p.setXYZ(i,Math.sin(a)*R,p.getY(i),Math.cos(a)*R);n.setXYZ(i,x*Math.cos(a)+z*Math.sin(a),n.getY(i),z*Math.cos(a)-x*Math.sin(a));}
 return g;
}
/** A smooth closed surface around `f(x,y,z) < 0`, for soft shapes that flow into one another. */
export function blob(f:(x:number,y:number,z:number)=>number,lo:number[],hi:number[],h:number){
 const n=[0,1,2].map(i=>Math.ceil((hi[i]-lo[i])/h)+1),X=n[0],Y=n[1],Z=n[2],v=new Float32Array(X*Y*Z),at=(i:number,j:number,k:number)=>i+X*(j+Y*k);
 for(let k=0;k<Z;k++)for(let j=0;j<Y;j++)for(let i=0;i<X;i++)v[at(i,j,k)]=f(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h);
 const id=new Int32Array(X*Y*Z).fill(-1),pos:number[]=[],nor:number[]=[],idx:number[]=[];
 for(let k=0;k<Z-1;k++)for(let j=0;j<Y-1;j++)for(let i=0;i<X-1;i++){
  let c=0,x=0,y=0,z=0;
  for(let e=0;e<12;e++){const ax=e>>2,a=e&1,b=(e>>1)&1,p=ax===0?[0,a,b]:ax===1?[a,0,b]:[a,b,0],q=p.slice();q[ax]=1;const A=v[at(i+p[0],j+p[1],k+p[2])],B=v[at(i+q[0],j+q[1],k+q[2])];if((A<0)===(B<0))continue;const t=A/(A-B);x+=p[0]+(q[0]-p[0])*t;y+=p[1]+(q[1]-p[1])*t;z+=p[2]+(q[2]-p[2])*t;c++;}
  if(!c)continue;id[at(i,j,k)]=pos.length/3;const px=lo[0]+(i+x/c)*h,py=lo[1]+(j+y/c)*h,pz=lo[2]+(k+z/c)*h,e=h*.6;pos.push(px,py,pz);
  const g=new T.Vector3(f(px+e,py,pz)-f(px-e,py,pz),f(px,py+e,pz)-f(px,py-e,pz),f(px,py,pz+e)-f(px,py,pz-e)).normalize();nor.push(g.x,g.y,g.z);}
 const quad=(a:number,b:number,c:number,d:number,flip:boolean)=>{if(a<0||b<0||c<0||d<0)return;if(flip)idx.push(a,c,b,a,d,c);else idx.push(a,b,c,a,c,d);};
 for(let k=1;k<Z-1;k++)for(let j=1;j<Y-1;j++)for(let i=1;i<X-1;i++){const s=v[at(i,j,k)]<0;
  if(s!==v[at(i+1,j,k)]<0)quad(id[at(i,j-1,k-1)],id[at(i,j,k-1)],id[at(i,j,k)],id[at(i,j-1,k)],!s);
  if(s!==v[at(i,j+1,k)]<0)quad(id[at(i-1,j,k-1)],id[at(i-1,j,k)],id[at(i,j,k)],id[at(i,j,k-1)],!s);
  if(s!==v[at(i,j,k+1)]<0)quad(id[at(i-1,j-1,k)],id[at(i,j-1,k)],id[at(i,j,k)],id[at(i-1,j,k)],!s);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx);return g;
}
/** Soft union of two distances. */
export const melt=(a:number,b:number,k:number)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25;};
/** Distance to a limb that tapers from one end to the other. */
export function limb(a:number[],b:number[],ra:number,rb:number){
 const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];
 return (x:number,y:number,z:number)=>{const t=Math.min(1,Math.max(0,((x-a[0])*d[0]+(y-a[1])*d[1]+(z-a[2])*d[2])/l));return Math.hypot(x-a[0]-d[0]*t,y-a[1]-d[1]*t,z-a[2]-d[2]*t)-(ra+(rb-ra)*t);};
}
/** A crowd of identical small things, placed one by one every frame. */
export class Crowd{
 readonly mesh:T.InstancedMesh;private o=new T.Object3D();
 constructor(group:T.Group,geometry:T.BufferGeometry,material:T.Material,readonly count:number,id?:string){
  this.mesh=new T.InstancedMesh(geometry,material,count);this.mesh.frustumCulled=false;if(id)this.mesh.userData.id=id;group.add(this.mesh);}
 put(i:number,p:T.Vector3,s=1,rx=0,ry=0,rz=0){const o=this.o;o.position.copy(p);o.rotation.set(rx,ry,rz);o.scale.setScalar(Math.max(1e-4,s));o.updateMatrix();this.mesh.setMatrixAt(i,o.matrix);}
 done(){this.mesh.instanceMatrix.needsUpdate=true;this.mesh.boundingSphere=null;}
}
/** A red blood cell: a round disc, dented on both sides. */
export const redCell=(r:number)=>new T.LatheGeometry([[0,-.09],[.3,-.1],[.55,-.19],[.8,-.24],[.95,-.16],[1,0],[.95,.16],[.8,.24],[.55,.19],[.3,.1],[0,.09]].map(a=>new T.Vector2(Math.max(1e-4,a[0])*r,a[1]*r)),18);
/** The camera may only back off so far from a big world, which would crop it on phones; a small one always fits whole. */
export function fitted(w:MicroWorld,k=.36):MicroWorld{w.group.scale.setScalar(k);w.box.min.multiplyScalar(k);w.box.max.multiplyScalar(k);return w;}
/** Tap test that reaches things inside clear ones: `inside` lists, for a clear part, what a tap may find through it. */
export function reach(group:T.Group,inside:Record<string,string[]>){
 return (r:T.Raycaster):string|null=>{
  const list:T.Object3D[]=[];group.traverse(o=>{if((o as T.Mesh).isMesh&&o.userData.id&&o.visible)list.push(o);});
  const ids=r.intersectObjects(list,false).map(h=>h.object.userData.id as string),first=ids[0];if(!first)return null;
  return ids.find(i=>inside[first]?.includes(i))??first;};
}
