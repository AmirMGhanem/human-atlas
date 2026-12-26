// Shared by the Move section's region builders (arm, leg, hand, shoulder, gaze, neck, breath). A region is a few joints and
// the parts around them. Everything that needs whole parts at once is worked out here, so the phone only turns points:
//   j  per point: up to four joints it follows, the outermost first (the order the turns are applied in)
//   w  per point: how far it follows each of them, 0-1
//   m  per point: tendon (1) or belly (0) · place along its muscle, 0 = where it begins, 1 = where it moves something
// The meshes are BodyParts3D (CC BY 4.0) in the body's own space: metres, y up, z front, the right side at negative x.
import {filter,merge,r4,round,simplify,source,withNormals} from './lib.mjs';

export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l];},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const clamp=v=>Math.min(1,Math.max(0,v)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export const turn=(p,o,n,a)=>{const v=sub(p,o),c=Math.cos(a),s=Math.sin(a),x=cross(n,v),d=dot(n,v)*(1-c);return [0,1,2].map(i=>o[i]+v[i]*c+x[i]*s+n[i]*d);};
export const points=g=>Array.from({length:g.pos.length/3},(_,i)=>[g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]]);
export const mean=(pts,f=()=>true)=>{const l=pts.filter(f);if(!l.length)throw new Error('no points');return l.reduce((a,p)=>add(a,p,1/l.length),[0,0,0]);};
export const lowest=(l,k=1)=>l.reduce((m,p)=>Math.min(m,p[k]),1e9),highest=(l,k=1)=>l.reduce((m,p)=>Math.max(m,p[k]),-1e9);

/** Joins points that share a place (the source splits them at every fold), so a part can be thinned out. */
export function weld(g){const at=new Map(),pos=[],map=[];for(let i=0;i<g.pos.length;i+=3){const p=g.pos.slice(i,i+3),k=Array.from(p,v=>v.toFixed(4)).join();if(!at.has(k)){at.set(k,at.size);pos.push(...p);}map.push(at.get(k));}
 const idx=[];for(let i=0;i<g.idx.length;i+=3){const t=[0,1,2].map(k=>map[g.idx[i+k]]);if(new Set(t).size===3)idx.push(...t);}return withNormals(Float32Array.from(pos),Uint32Array.from(idx));}

/** Distance to the nearest of many points. */
export function nearest(pts,cell=.012){
 const grid=new Map(),k=(x,y,z)=>x*73856093^y*19349663^z*83492791,c=v=>Math.floor(v/cell);
 pts.forEach((p,i)=>{const key=k(c(p[0]),c(p[1]),c(p[2]));let l=grid.get(key);if(!l)grid.set(key,l=[]);l.push(i);});
 return (p,max=.4)=>{
  const x=c(p[0]),y=c(p[1]),z=c(p[2]);let best=max,at=-1;
  for(let r=0;r*cell<best+cell&&r<max/cell+2;r++)for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let d=-r;d<=r;d++){if(Math.max(Math.abs(a),Math.abs(b),Math.abs(d))!==r)continue;const l=grid.get(k(x+a,y+b,z+d));if(l)for(const i of l){const q=pts[i],e=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);if(e<best){best=e;at=i;}}}
  return {d:best,i:at};};
}
/** Points spread over a bone's surface, close enough together to measure distances from. */
export function skin(g,step=.004){const out=points(g);for(let t=0;t<g.idx.length;t+=3){const [a,b,c]=[0,1,2].map(k=>{const i=g.idx[t+k]*3;return [g.pos[i],g.pos[i+1],g.pos[i+2]];}),n=Math.min(12,Math.ceil(Math.max(len(sub(b,a)),len(sub(c,a)),len(sub(c,b)))/step));for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++)out.push(add(add(a,sub(b,a),i/n),sub(c,a),j/n));}
 const seen=new Set();return out.filter(p=>{const k=p.map(v=>Math.round(v/step*1.4)).join();if(seen.has(k))return false;seen.add(k);return true;});}

/** Evens a value out over a mesh, so nothing tears; `keep` (0-1 per point) says how firmly each point holds its own. */
export function even(g,v,keep,times){
 const key=new Map(),id=points(g).map(p=>{const k=p.map(x=>x.toFixed(5)).join();if(!key.has(k))key.set(k,key.size);return key.get(k);}),n=key.size,nb=Array.from({length:n},()=>new Set()),x=new Float64Array(n),k=new Float64Array(n);
 id.forEach((j,i)=>{x[j]=v[i];k[j]=keep[i];});for(let i=0;i<g.idx.length;i+=3)for(let a=0;a<3;a++){const p=id[g.idx[i+a]],q=id[g.idx[i+(a+1)%3]];if(p!==q){nb[p].add(q);nb[q].add(p);}}
 const near=nb.map(s=>[...s]),own=x.slice();let cur=x;for(let t=0;t<times;t++){const next=new Float64Array(n);for(let i=0;i<n;i++){let a=0;for(const j of near[i])a+=cur[j];next[i]=near[i].length?own[i]*k[i]+(a/near[i].length)*(1-k[i]):cur[i];}cur=next;}
 return id.map(j=>cur[j]);
}
/** 0 on the first bones, 1 on the second, and an even way across in between: for broad muscles. */
export function across(g,from,to,{hold=.006,times=220}={}){
 const pts=points(g),a=pts.map(p=>from(p).d),b=pts.map(p=>to(p).d),raw=a.map((d,i)=>d/(d+b[i]||1)),keep=a.map((d,i)=>{const m=Math.min(d,b[i]);return m<hold&&Math.abs(d-b[i])>hold*.5?.9:.004;});
 return even(g,raw.map((v,i)=>keep[i]>.5?(a[i]<b[i]?0:1):v),keep,times);
}

export const SLOTS=4;
const pad=(l,fill=0)=>[...l,...new Array(SLOTS-l.length).fill(fill)];
/** A part that follows its joints as one stiff piece (or only partly: `w`). */
export const stiff=(g,joints,w=joints.map(()=>1))=>{const n=g.pos.length/3,J=pad(joints),W=pad(w);return {...g,j:Uint8Array.from({length:n*4},(_,i)=>J[i%4]),w:Float32Array.from({length:n*4},(_,i)=>W[i%4]),m:new Float32Array(n*2)};};
/** `of(point, index)` → [joints, shares]. */
export const soft=(g,of,m)=>{const n=g.pos.length/3,j=new Uint8Array(n*4),w=new Float32Array(n*4);points(g).forEach((p,i)=>{const [J,W]=of(p,i);for(let k=0;k<J.length;k++){j[i*4+k]=J[k];w[i*4+k]=clamp(W[k]);}});return {...g,j,w,m:m??new Float32Array(n*2)};};
export function fuse(list){const g=merge(list),n=g.pos.length/3,out={...g,j:new Uint8Array(n*4),w:new Float32Array(n*4),m:new Float32Array(n*2)};let o=0;for(const l of list){out.j.set(l.j,o*4);out.w.set(l.w,o*4);out.m.set(l.m,o*2);o+=l.pos.length/3;}return out;}
export const placed=(joints,p,j,w,angles)=>{for(let k=0;k<SLOTS;k++)if(w[k]){const J=joints[j[k]];p=turn(p,J.pivot,J.axis,(angles[j[k]]??0)*w[k]);}return p;};

const SLICES=28;
/** Reads one muscle: its middle line, belly and tendon, and how its length depends on the joints it crosses.
 *  `share(points, place along)` gives each point's part in `joints` (one list per joint); `along` measures the way from its
 *  beginning to its end. A muscle that runs over a joint like a rope over a wheel gets a lever per joint (metres it
 *  shortens per radian, never less than `atLeast`); a `cord` slides as a whole; `direct` ones are measured from end to end instead. */
export function muscle(joints,g,{name,role=null,on,share,along,direct=false,atLeast=[],levers:given,cord=false,flags={}}){
 const pts=points(g),n=pts.length,S=pts.map(along),s0=Math.min(...S),s1=Math.max(...S),L=Math.max(.004,s1-s0),t=S.map(v=>(v-s0)/L),B=SLICES;
 const mid=Array.from({length:B+1},()=>[0,0,0]),count=new Array(B+1).fill(0),thick=new Array(B+1).fill(0),slot=t.map(v=>Math.round(v*B));
 pts.forEach((q,i)=>{mid[slot[i]]=add(mid[slot[i]],q);count[slot[i]]++;});const full=mid.map((m,b)=>count[b]?m.map(v=>v/count[b]):null);
 for(let b=0;b<=B;b++)if(!full[b]){let a=b,c=b;while(a>0&&!full[a])a--;while(c<B&&!full[c])c++;full[b]=full[a]&&full[c]?add(full[a],sub(full[c],full[a]),(b-a)/(c-a)):[...(full[a]??full[c])];}
 for(let k=0;k<3;k++)for(let b=1;b<B;b++)full[b]=full[b].map((v,i)=>v/2+(full[b-1][i]+full[b+1][i])/4);
 pts.forEach((q,i)=>{thick[slot[i]]+=len(sub(q,full[slot[i]]))/count[slot[i]];});const most=Math.max(...thick);
 const W=share(pts,t).map(l=>Array.from(l,clamp)),thin=t.map(v=>{const x=v*B,b=Math.min(B-1,Math.floor(x));return 1-smooth(.28,.62,(thick[b]+(thick[b+1]-thick[b])*(x-b))/most);});
 const lineW=full.map((_,b)=>{const a=new Array(on.length).fill(0);let k=0;t.forEach((v,i)=>{if(Math.abs(v*B-b)<1.2){W.forEach((l,j)=>{a[j]+=l[i];});k++;}});return k?a.map(v=>v/k):null;});for(let b=0;b<=B;b++)lineW[b]??=lineW[b-1]??new Array(on.length).fill(0);
 let length=0;for(let b=1;b<=B;b++)length+=len(sub(full[b],full[b-1]));if(direct)length=len(sub(full[B],full[0]));
 // Lever of a joint: where the muscle passes it, how fast the far part runs back along the muscle as the joint turns.
 const levers=on.map((id,k)=>{if(given&&given[k]!=null)return given[k];if(direct||Math.abs(lineW[B][k]-lineW[0][k])<.5)return atLeast[k]??0;let b=1;while(b<B&&(lineW[b][k]-.5)*(lineW[0][k]-.5)>0)b++;const J=joints[id],d=norm(sub(full[Math.min(B,b+1)],full[Math.max(0,b-2)]));const v=-dot(cross(J.axis,sub(full[b],J.pivot)),d)*Math.sign(lineW[B][k]-lineW[0][k]),m=atLeast[k]??0;return m>0?Math.max(v,m):m<0?Math.min(v,m):v;});
 const geo=soft(g,(_,i)=>[on,W.map(l=>l[i])],Float32Array.from(pts.flatMap((_,i)=>cord?[1,1]:[thin[i],t[i]])));
 return {geo,info:{name,role,on:pad(on),levers:pad(levers.map(v=>+v.toFixed(5))),length:+length.toFixed(5),mid:full.map(r4),share:lineW.map(v=>pad(v.map(x=>+x.toFixed(3)))),...(direct?{direct:true}:{}),...flags}};
}

/** The source body, with what every region needs from it. */
export function open(){
 const s=source('bp3d'),cache=new Map(),byName=new Map(s.parts.map(p=>[p.name,p])),byId=new Map(s.parts.map(p=>[p.id,p]));
 const part=n=>{const p=byName.get(n)??byId.get(n);if(!p)throw new Error('no part '+n);return p;};
 const read=n=>{const p=typeof n==='string'?part(n):n;if(!cache.has(p.id))cache.set(p.id,s.read(p.id));return cache.get(p.id);};
 const centre=p=>[0,1,2].map(k=>(p.bounds[0][k]+p.bounds[1][k])/2);
 /** The rest of the skeleton, light and quiet, behind the region. */
 const behind=async(skip,want=()=>true,tris=110)=>{const out=[];for(const p of s.parts){if(p.system!=='skeletal'||skip.has(p.id)||/cartilage|iliotibial|gingiva|tooth|teeth|tibialis/i.test(p.name)||!want(centre(p),p))continue;const g=read(p),r=await simplify(weld(g),Math.min(1,Math.max(.08,tris/(g.idx.length/3))),.4);if(r.idx.length)out.push(r);}return stiff(merge(out),[]);};
 /** A smooth copy: rounder where the source is coarse, lighter where it is very fine. */
 const fine=async(n,{max=6000,rounded=1400}={})=>{const g=read(n),t=g.idx.length/3;return t<rounded?round(g):t>max?simplify(weld(g),max/t,.02):g;};
 const light=async(n,tris=900)=>{const g=read(n),t=g.idx.length/3;return t<=tris?g:simplify(weld(g),tris/t,.03);};
 return {parts:s.parts,part,read,centre,behind,fine,light,pts:n=>points(read(n)),surface:(...ns)=>nearest(ns.flatMap(n=>skin(read(n))))};
}
/** The line through a vessel's middle, top to bottom, with each point's part in its joints. */
export function vesselLine(body,names,share,step=.004){
 const out=[];for(const n of names){const pts=body.pts(n),a=lowest(pts),b=highest(pts),N=Math.max(6,Math.round((b-a)/.009)),bin=Array.from({length:N},()=>[]);for(const p of pts)bin[Math.min(N-1,Math.floor((b-p[1])/(b-a)*N))].push(p);for(const l of bin)if(l.length>2)out.push(mean(l));}
 return out.sort((a,b)=>b[1]-a[1]).filter((p,i,l)=>!i||len(sub(p,l[i-1]))>step).map(p=>[...r4(p),...pad(share(p).map(v=>+clamp(v).toFixed(4)))]);
}
/** The other side's copy of a part. */
export const mirror=g=>{const idx=g.idx.slice();for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];return withNormals(Float32Array.from(g.pos,(v,i)=>i%3?v:-v),idx);};
/** Only the triangles on one side of the body, for parts with stray pieces on the other. */
export const sided=(g,right)=>filter(g,c=>right?c[0]<0:c[0]>0);
/** Middle and radius of the ball that fits a set of points best. */
export function ball(pts){
 let c=mean(pts),r=0;for(let i=0;i<400;i++){r=pts.reduce((s,p)=>s+len(sub(p,c)),0)/pts.length;let g=[0,0,0];for(const p of pts){const v=sub(p,c),d=len(v)||1;g=add(g,v,(d-r)/d/pts.length);}c=add(c,g,1.6);}
 return {c,r};
}
