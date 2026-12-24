// The lungs. The airways, blood vessels, diaphragm and voice box are one body (BodyParts3D, CC BY 4.0). It has no lung
// surface, so the five lobes come from HRA / Visible Human female (CC BY 4.0), fitted to that body: stretched to hold its
// airways, resting on its diaphragm, and remade as smooth closed surfaces. The finest branches are grown here (original):
// they fill each lobe the way a cast of a real lung does. Room space: the fork of the windpipe ≈ 0, 8 units per metre.
import {filter,merge,r4,simplify,source,withNormals,write} from './lib.mjs';
const C=[0,1.33,0],S=8,b=source('bp3d'),h=source('hra');
const read=id=>{const g=b.read(id,C,S);
 // This body's right medial basal bronchus points out towards the heart: keep it beside the lung it belongs to.
 if(id==='FJ2456'||id==='FJ2488')for(let i=0;i<g.pos.length;i+=3)if(g.pos[i]>-.3)g.pos[i]=-.3+(g.pos[i]+.3)*.2;return g;};
const range=(a,z)=>b.parts.filter(p=>/^FJ\d+$/.test(p.id)&&+p.id.slice(2)>=a&&+p.id.slice(2)<=z),geo=list=>merge(list.map(p=>read(p.id??p)));
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const sub=(a,c)=>[a[0]-c[0],a[1]-c[1],a[2]-c[2]],add=(a,c,k=1)=>[a[0]+c[0]*k,a[1]+c[1]*k,a[2]+c[2]*k],len=a=>Math.hypot(a[0],a[1],a[2]),dist=(a,c)=>Math.hypot(a[0]-c[0],a[1]-c[1],a[2]-c[2]),unit=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
const cross=(a,c)=>[a[1]*c[2]-a[2]*c[1],a[2]*c[0]-a[0]*c[2],a[0]*c[1]-a[1]*c[0]];

// ---------- the five lobes, as a solid on a grid ----------
const V=.019,LO=[-1.15,-1.3,-.85],N=[122,126,92],at=(i,j,k)=>i+N[0]*(j+N[1]*k),SIZE=N[0]*N[1]*N[2];
const LOBES={'right-upper':/right_(anterior|apical|posterior)_bronchop/,'right-middle':/right_(medial|lateral)_bronchop/,'right-lower':/right_(superior|.*basal)_bronchop/,'left-upper':/lingula|left_(anterior|apical|posterior)_bronchop/,'left-lower':/left_(superior|.*basal)_bronchop/};
const fitted=id=>{const g=h.read(id,[-.005,1.27,-.08],S);for(let i=0;i<g.pos.length;i+=3){g.pos[i]*=1.075;g.pos[i+1]=g.pos[i+1]*1.13-.03;g.pos[i+2]=g.pos[i+2]*1.13+.0;}return g;};
/** Where vertical or sideways lines cross a mesh, per grid column. */
function crossings(g,axis){
 const [u,v]=axis===1?[0,2]:[1,2],out=new Map();
 for(let t=0;t<g.idx.length;t+=3){
  const p=[0,1,2].map(i=>{const o=g.idx[t+i]*3;return [g.pos[o],g.pos[o+1],g.pos[o+2]];}),mn=q=>Math.min(p[0][q],p[1][q],p[2][q]),mx=q=>Math.max(p[0][q],p[1][q],p[2][q]);
  const d=(p[1][u]-p[0][u])*(p[2][v]-p[0][v])-(p[2][u]-p[0][u])*(p[1][v]-p[0][v]);if(Math.abs(d)<1e-12)continue;
  for(let a=Math.max(0,Math.ceil((mn(u)-LO[u])/V-1e-3));a<=Math.min(N[u]-1,(mx(u)-LO[u])/V);a++)for(let c=Math.max(0,Math.ceil((mn(v)-LO[v])/V-1e-3));c<=Math.min(N[v]-1,(mx(v)-LO[v])/V);c++){
   const x=LO[u]+a*V+1.7e-5,y=LO[v]+c*V+2.3e-5,w1=((x-p[0][u])*(p[2][v]-p[0][v])-(p[2][u]-p[0][u])*(y-p[0][v]))/d,w2=((p[1][u]-p[0][u])*(y-p[0][v])-(x-p[0][u])*(p[1][v]-p[0][v]))/d;
   if(w1<0||w2<0||w1+w2>1)continue;const key=a+1000*c;if(!out.has(key))out.set(key,[]);out.get(key).push(p[0][axis]+w1*(p[1][axis]-p[0][axis])+w2*(p[2][axis]-p[0][axis]));}}
 for(const l of out.values())l.sort((x,y)=>x-y);return out;
}
/** How far around each grid point the (not quite closed) segment surfaces wrap: 1 inside, 0 outside. Every other point is
 *  computed and the rest filled in. */
const label=new Uint8Array(SIZE),most=new Float32Array(SIZE).fill(.5),names=Object.keys(LOBES);
names.forEach((name,n)=>{
 const g=merge(h.ids(LOBES[name]).map(id=>{const g=fitted(id);let vol=0;const m=[0,0,0];for(let i=0;i<g.pos.length;i++)m[i%3]+=g.pos[i]/(g.pos.length/3);
  for(let t=0;t<g.idx.length;t+=3){const [p,q,r]=[0,1,2].map(i=>[0,1,2].map(c=>g.pos[g.idx[t+i]*3+c]-m[c])),x=cross(q,r);vol+=p[0]*x[0]+p[1]*x[1]+p[2]*x[2];}
  if(vol<0)for(let t=0;t<g.idx.length;t+=3)[g.idx[t],g.idx[t+1]]=[g.idx[t+1],g.idx[t]];return g;}));
 const T=g.idx.length/3,tri=new Float64Array(T*9);for(let t=0;t<T*3;t++)for(let c=0;c<3;c++)tri[t*3+c]=g.pos[g.idx[t]*3+c];
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<g.pos.length;i++){lo[i%3]=Math.min(lo[i%3],g.pos[i]);hi[i%3]=Math.max(hi[i%3],g.pos[i]);}
 const a=[0,1,2].map(q=>Math.max(0,Math.floor((lo[q]-LO[q])/V/2)*2-2)),z=[0,1,2].map(q=>Math.min(N[q]-1,Math.ceil((hi[q]-LO[q])/V)+3)),w=new Float32Array(SIZE);
 for(let k=a[2];k<=z[2];k+=2)for(let j=a[1];j<=z[1];j+=2)for(let i=a[0];i<=z[0];i+=2){
  const x=LO[0]+i*V,y=LO[1]+j*V,q=LO[2]+k*V;let sum=0;
  for(let t=0;t<T*9;t+=9){const ax=tri[t]-x,ay=tri[t+1]-y,az=tri[t+2]-q,bx=tri[t+3]-x,by=tri[t+4]-y,bz=tri[t+5]-q,cx=tri[t+6]-x,cy=tri[t+7]-y,cz=tri[t+8]-q,la=Math.sqrt(ax*ax+ay*ay+az*az),lb=Math.sqrt(bx*bx+by*by+bz*bz),lc=Math.sqrt(cx*cx+cy*cy+cz*cz);
   sum+=Math.atan2(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx),la*lb*lc+(ax*bx+ay*by+az*bz)*lc+(bx*cx+by*cy+bz*cz)*la+(cx*ax+cy*ay+cz*az)*lb);}
  w[at(i,j,k)]=sum/(2*Math.PI);}
 for(let k=a[2];k<z[2]-1;k++)for(let j=a[1];j<z[1]-1;j++)for(let i=a[0];i<z[0]-1;i++){let v=0;const I=i&~1,J=j&~1,K=k&~1;for(let c=0;c<8;c++){const f=(c&1?(i&1)/2:1-(i&1)/2)*(c&2?(j&1)/2:1-(j&1)/2)*(c&4?(k&1)/2:1-(k&1)/2);if(f)v+=f*w[at(I+(c&1?2:0),J+(c&2?2:0),K+(c&4?2:0))];}
  const o=at(i,j,k);if(v>most[o]){most[o]=v;label[o]=n+1;}}
});
// Rest them on this body's diaphragm. The base of each lung is moved to meet it, most at the bottom and not at all above
// the root of the lung. At the sides and the back, where the diaphragm falls away, it reaches a rim, lower behind than in front.
const dia=filter(b.read('FJ3131',C,S),c=>c[1]>-1.95),floor=crossings(dia,1),COL=N[0]*N[2];
{const target=new Float32Array(COL),base=new Float32Array(COL).fill(NaN);let D=new Float32Array(COL).fill(NaN);const low=n=>n===2||n===3||n===5;
 for(let k=0;k<N[2];k++)for(let i=0;i<N[0];i++){const o=i+N[0]*k,l=floor.get(i+1000*k),z=LO[2]+k*V;target[o]=Math.max(l?l[l.length-1]+.02:-9,-.92+.28*z);
  let j=0;while(j<N[1]&&!label[at(i,j,k)])j++;if(j<N[1]&&low(label[at(i,j,k)])){base[o]=LO[1]+j*V;D[o]=Math.max(-.6,Math.min(.4,target[o]-base[o]));}}
 // Spread to the columns in between, then even it out.
 const step=fill=>{const n=D.slice();for(let k=1;k<N[2]-1;k++)for(let i=1;i<N[0]-1;i++){const o=i+N[0]*k;if(fill&&!isNaN(D[o]))continue;let m=0,c=0;for(const q of [o,o-1,o+1,o-N[0],o+N[0]])if(!isNaN(D[q])){m+=D[q];c++;}if(c)n[o]=m/c;}D=n;};
 for(let r=0;r<130;r++)step(true);for(let r=0;r<34;r++)step(false);
 let B=base.slice();for(let r=0;r<130;r++){const n=B.slice();for(let k=1;k<N[2]-1;k++)for(let i=1;i<N[0]-1;i++){const o=i+N[0]*k;if(!isNaN(B[o]))continue;let m=0,c=0;for(const q of [o-1,o+1,o-N[0],o+N[0]])if(!isNaN(B[q])){m+=B[q];c++;}if(c)n[o]=m/c;}B=n;}
 const old=label.slice(),TOP=.3;label.fill(0);
 for(let k=0;k<N[2];k++)for(let i=0;i<N[0];i++){const o=i+N[0]*k,d=isNaN(D[o])?0:D[o],b0=isNaN(B[o])?-1:B[o];let j=0;
  for(let q=0;q<N[1];q++){const y=LO[1]+q*V;if(target[o]>y)continue;
   // The source height that lands here.
   while(j<N[1]-1){const s=LO[1]+j*V,t=Math.min(1,Math.max(0,(TOP-s)/(TOP-b0))),w=t*t*(3-2*t)*.35+t*.65;if(s+d*w>=y)break;j++;}
   label[at(i,q,k)]=old[at(i,j,k)];}
  // What little gap is left closes.
  if(isNaN(base[o]))continue;let q=Math.max(0,Math.ceil((target[o]-LO[1])/V));const from=q;while(q<N[1]&&!label[at(i,q,k)])q++;if(q<N[1]&&q-from<8&&low(label[at(i,q,k)]))for(let r=from;r<q;r++)label[at(i,r,k)]=label[at(i,q,k)];}
}
const cell=p=>{const i=Math.round((p[0]-LO[0])/V),j=Math.round((p[1]-LO[1])/V),k=Math.round((p[2]-LO[2])/V);return i<0||j<0||k<0||i>=N[0]||j>=N[1]||k>=N[2]?-1:at(i,j,k);},lobeAt=p=>{const c=cell(p);return c<0?0:label[c];};

// ---------- the real trees, and the middle of their tubes ----------
const AIR=range(2442,2541).concat(range(2441,2441)).filter(p=>/bronch|trachea/i.test(p.name)),ART=b.parts.filter(p=>/^FJ\d+$/.test(p.id)&&+p.id.slice(2)>=2881&&+p.id.slice(2)<=3019&&/artery|trunk/i.test(p.name)),VEIN=b.parts.filter(p=>/^FJ\d+$/.test(p.id)&&+p.id.slice(2)>=2925&&+p.id.slice(2)<=3070&&/vein/i.test(p.name));
/** Points on the centre line with the tube's radius: half way to the opposite wall. */
function middle(list){
 const out=[];
 for(const part of list){const g=read(part.id),n=g.pos.length/3,T=g.idx.length/3,step=Math.max(1,Math.floor(n/260));
  for(let q=0;q<n;q+=step){
   const p=[g.pos[q*3],g.pos[q*3+1],g.pos[q*3+2]],d=unit([-g.nor[q*3],-g.nor[q*3+1],-g.nor[q*3+2]]),o=add(p,d,1e-4);let best=1e9;
   for(let t=0;t<T;t++){const a=g.idx[t*3]*3,e=g.idx[t*3+1]*3,f=g.idx[t*3+2]*3,A=[g.pos[a],g.pos[a+1],g.pos[a+2]],e1=sub([g.pos[e],g.pos[e+1],g.pos[e+2]],A),e2=sub([g.pos[f],g.pos[f+1],g.pos[f+2]],A),P=cross(d,e2),det=e1[0]*P[0]+e1[1]*P[1]+e1[2]*P[2];if(Math.abs(det)<1e-12)continue;
    const s=sub(o,A),u=(s[0]*P[0]+s[1]*P[1]+s[2]*P[2])/det;if(u<0||u>1)continue;const Q=cross(s,e1),v=(d[0]*Q[0]+d[1]*Q[1]+d[2]*Q[2])/det;if(v<0||u+v>1)continue;const w=(e2[0]*Q[0]+e2[1]*Q[1]+e2[2]*Q[2])/det;if(w>2e-3&&w<best)best=w;}
   if(best<.3)out.push({p:add(o,d,best/2),r:best/2,part:part.id});}}
 // End caps and walls seen at a slant give radii that are too large: keep the smallest around.
 return out.filter(x=>!out.some(y=>y!==x&&y.r<x.r*.7&&dist(x.p,y.p)<x.r*.7));
}
const airMid=middle(AIR),artMid=middle(ART),veinMid=middle(VEIN);
// Where the airways stick out of the fitted lobes, the lobe grows to hold them.
let out=0;for(const {p,r} of [...airMid,...artMid,...veinMid]){if(Math.abs(p[0])<.3&&p[1]>-.45||p[1]>.2&&Math.abs(p[0])<.16)continue;
 const R=r+.02,q=Math.ceil(R/V),[i,j,k]=[0,1,2].map(n=>Math.round((p[n]-LO[n])/V));let near=lobeAt(p);if(!near){out++;let bd=1e9;for(let a=-9;a<=9;a++)for(let c=-9;c<=9;c++)for(let e=-9;e<=9;e++){const d=a*a+c*c+e*e,m=label[at(i+a,j+c,k+e)];if(m&&d<bd){bd=d;near=m;}}}
 if(!near)continue;const inside=lobeAt(p);if(inside)continue;
 for(let a=-q;a<=q;a++)for(let c=-q;c<=q;c++)for(let e=-q;e<=q;e++)if(a*a+c*c+e*e<=q*q){const t=at(i+a,j+c,k+e);if(!label[t])label[t]=near;}}
console.log('tree points',airMid.length,artMid.length,veinMid.length,'outside the lobes',out);

/** Smooth closed surface around one lobe (surface nets on a softened grid). */
function skin(n){
 let f=new Float32Array(SIZE);for(let i=0;i<SIZE;i++)f[i]=label[i]===n?1:0;
 const D=[1,N[0],N[0]*N[1]];for(let pass=0;pass<8;pass++)for(const d of D){const g=new Float32Array(SIZE);for(let i=d;i<SIZE-d;i++)g[i]=f[i]*.5+(f[i-d]+f[i+d])*.25;f=g;}
 const ISO=.53,ids=new Int32Array(SIZE).fill(-1),pos=[],idx=[];
 for(let k=1;k<N[2]-2;k++)for(let j=1;j<N[1]-2;j++)for(let i=1;i<N[0]-2;i++){
  let m=0,x=0,y=0,z=0;const v=(a,c,e)=>f[at(i+a,j+c,k+e)]-ISO;
  for(const [A,B] of EDGES){const p=v(...A),q=v(...B);if((p>0)!==(q>0)){const t=p/(p-q);x+=A[0]+(B[0]-A[0])*t;y+=A[1]+(B[1]-A[1])*t;z+=A[2]+(B[2]-A[2])*t;m++;}}
  if(m){ids[at(i,j,k)]=pos.length/3;pos.push(LO[0]+(i+x/m)*V,LO[1]+(j+y/m)*V,LO[2]+(k+z/m)*V);}}
 for(let k=2;k<N[2]-2;k++)for(let j=2;j<N[1]-2;j++)for(let i=2;i<N[0]-2;i++){const a=f[at(i,j,k)]>ISO;
  for(let q=0;q<3;q++){const c=f[at(i,j,k)+D[q]]>ISO;if(a===c)continue;const u=D[(q+1)%3],w=D[(q+2)%3],o=at(i,j,k),s=[ids[o-u-w],ids[o-w],ids[o],ids[o-u]];if(s.includes(-1))continue;const t=a?[s[0],s[1],s[2],s[0],s[2],s[3]]:[s[0],s[2],s[1],s[0],s[3],s[2]];idx.push(...t);}}
 // A few rounds of smoothing that don't shrink it.
 const P=Float32Array.from(pos),nb=Array.from({length:P.length/3},()=>new Set());for(let t=0;t<idx.length;t+=3)for(let q=0;q<3;q++){nb[idx[t+q]].add(idx[t+(q+1)%3]);nb[idx[t+(q+1)%3]].add(idx[t+q]);}
 for(let r=0;r<30;r++){const L=r%2?-.53:.5,old=P.slice();nb.forEach((s,i)=>{for(let q=0;q<3;q++){let m=0;for(const o of s)m+=old[o*3+q];P[i*3+q]+=(m/s.size-old[i*3+q])*L;}});}
 return withNormals(P,Uint32Array.from(idx));
}
const EDGES=[];for(let a=0;a<8;a++)for(const q of [1,2,4])if(!(a&q))EDGES.push([[a&1,a>>1&1,a>>2&1],[(a|q)&1,(a|q)>>1&1,(a|q)>>2&1]]);
const lobes={};for(let n=0;n<5;n++)lobes[names[n]]=await simplify(skin(n+1),.15,.002);

// ---------- the finest branches, grown to fill every lobe ----------
/** Space colonisation: each spot in the lobe that still needs air pulls the nearest twig towards it. */
function grow(mid,count,{step=.034,leaf=.0042,cap=.02,reach=.012}){
 const nodes=mid.map(m=>({p:m.p,r:m.r,kids:[],up:null,root:true,lobe:lobeAt(m.p)})),rootsN=nodes.length,want=[];
 const cells=[];for(let i=0;i<SIZE;i++)if(label[i])cells.push(i);
 const deep=c=>{const d=3;return [1,-1,N[0],-N[0],N[0]*N[1],-N[0]*N[1]].every(s=>label[c+s*d]);};
 let guard=0;while(want.length<count&&guard++<count*60){const c=cells[Math.floor(rnd()*cells.length)];if(!deep(c))continue;const p=[LO[0]+(c%N[0]+rnd()-.5)*V,LO[1]+(Math.floor(c/N[0])%N[1]+rnd()-.5)*V,LO[2]+(Math.floor(c/N[0]/N[1])+rnd()-.5)*V],gap=.62*Math.cbrt(cells.length*V*V*V/count);if(want.every(w=>dist(w.p,p)>gap))want.push({p,lobe:label[c]});}
 const near=want.map(w=>{let d=1e9,n=null;for(const x of nodes)if(x.lobe===w.lobe){const e=dist(x.p,w.p)+x.r*3.5;if(e<d){d=e;n=x;}}return {w,d:n?dist(n.p,w.p):0,n};}).filter(x=>x.n);
 let live=near;
 for(let round=0;round<70&&live.length;round++){
  const pull=new Map();for(const x of live){const v=unit(sub(x.w.p,x.n.p)),q=pull.get(x.n);if(q){q.v=add(q.v,v);q.n++;}else pull.set(x.n,{v,n:1});}
  const fresh=[];for(const [n,{v}] of pull){let dir=unit(v);if(n.dir)dir=unit(add(add(dir,n.dir,.55),[rnd()-.5,rnd()-.5,rnd()-.5],.25));if(n.kids.length>3)continue;const p=add(n.p,dir,step);const m={p,dir,kids:[],up:n,lobe:n.lobe,r:0};n.kids.push(m);nodes.push(m);fresh.push(m);}
  if(!fresh.length)break;for(const x of live)for(const m of fresh)if(m.lobe===x.w.lobe){const e=dist(m.p,x.w.p);if(e<x.d){x.d=e;x.n=m;}}
  live=live.filter(x=>x.d>step*.75);
 }
 const grown=nodes.slice(rootsN);
 for(let i=grown.length-1;i>=0;i--){const n=grown[i];n.r=n.kids.length?Math.min(cap,Math.cbrt(n.kids.reduce((s,k)=>s+k.r**3,0))+.00012):leaf;}
 for(const n of grown)if(n.up.root)n.r=Math.min(n.r,n.up.r*.8);
 for(let r=0;r<3;r++)for(const q of grown.map(n=>{const k=n.kids.length?n.kids.reduce((a,c)=>c.r>a.r?c:a):null;return k?[0,1,2].map(i=>(n.up.p[i]+n.p[i]*2+k.p[i])/4):n.p;}).entries())grown[q[0]].p=q[1];
 // Chains from a fork to the next, following the thickest child.
 const chains=[];const walk=(from,first)=>{const c=[from,first];let n=first;while(n.kids.length){const k=[...n.kids].sort((a,b)=>b.r-a.r);for(const o of k.slice(1))walk(n,o);n=k[0];c.push(n);}chains.push(c);};
 for(const n of grown)if(n.up.root)walk(n.up,n);
 return {chains,grown};
}
/** Tapered tubes along the chains; every other point is enough for the eye. */
function tubes(chains,sides,every=2){
 const pos=[],idx=[];
 for(const c of chains){const pts=c.filter((_,i)=>i<2||i===c.length-1||i%every===0);if(pts.length<2)continue;let u=null;const base=pos.length/3;
  pts.forEach((n,i)=>{const d=unit(sub((pts[i+1]??n).p,(pts[i-1]??n).p));u=u?unit(add(u,d,-(u[0]*d[0]+u[1]*d[1]+u[2]*d[2]))):unit(cross(d,Math.abs(d[1])<.8?[0,1,0]:[1,0,0]));const w=cross(d,u),r=i===0?pts[1].r:n.r;
   for(let s=0;s<sides;s++){const a=s/sides*Math.PI*2;pos.push(...add(add(n.p,u,Math.cos(a)*r),w,Math.sin(a)*r));}
   if(i)for(let s=0;s<sides;s++){const e=(s+1)%sides,p=base+(i-1)*sides,q=base+i*sides;idx.push(p+s,p+e,q+s,p+e,q+e,q+s);}});
  const tip=pos.length/3,l=pts[pts.length-1],pv=pts[pts.length-2];pos.push(...add(l.p,unit(sub(l.p,pv.p)),l.r));for(let s=0;s<sides;s++)idx.push(tip-sides+s,tip-sides+(s+1)%sides,tip);}
 return withNormals(Float32Array.from(pos),Uint32Array.from(idx));
}
const fineAir=grow(airMid,1350,{}),fineArt=grow(artMid,420,{step:.045,leaf:.0046}),fineVein=grow(veinMid,420,{step:.045,leaf:.0046});

// ---------- paths for the moving air: windpipe to a far twig, along the middle of the tubes ----------
const thin=[];for(const m of airMid)if(!thin.some(t=>dist(t.p,m.p)<Math.max(.012,m.r*.35)))thin.push(m);
const link=thin.map((a,i)=>thin.map((c,j)=>[dist(a.p,c.p),j]).filter(([d,j])=>j!==i&&d<Math.max(.09,a.r*1.6)).sort((x,y)=>x[0]-y[0]).slice(0,14));
const start=thin.reduce((m,x,i)=>x.p[1]>thin[m].p[1]?i:m,0),cost=thin.map(()=>1e9),prev=thin.map(()=>-1),open=new Set([start]);cost[start]=0;
while(open.size){let i=-1;for(const o of open)if(i<0||cost[o]<cost[i])i=o;open.delete(i);for(const [d,j] of link[i]){const c=cost[i]+d*d+d*.01;if(c<cost[j]-1e-9){cost[j]=c;prev[j]=i;open.add(j);}}}
const ends=[];for(const c of fineAir.chains.filter(c=>c.length>3).sort((a,b)=>b.length-a.length)){const e=c[c.length-1].p;if(ends.every(x=>dist(x.e,e)>.17))ends.push({e,c});if(ends.length>=64)break;}
const paths=[];for(const {c} of ends){
 const fine=[...c];while(fine[0].up)fine.unshift(fine[0].up);let i=thin.reduce((m,x,k)=>dist(x.p,fine[0].p)<dist(thin[m].p,fine[0].p)?k:m,0);if(cost[i]>1e8)continue;
 const main=[];while(i>=0){main.unshift(thin[i]);i=prev[i];}let pts=[...main,...fine.slice(1)].map(x=>({p:x.p,r:x.r}));
 for(let r=0;r<6;r++)pts=pts.map((x,k)=>k&&k<pts.length-1?{r:(pts[k-1].r+x.r*2+pts[k+1].r)/4,p:[0,1,2].map(q=>(pts[k-1].p[q]+x.p[q]*2+pts[k+1].p[q])/4)}:x);
 const run=[0];pts.forEach((x,k)=>{if(k)run.push(run[k-1]+dist(x.p,pts[k-1].p));});const M=40,total=run[run.length-1],row=[];
 for(let q=0,k=0;q<M;q++){const s=total*q/(M-1);while(k<pts.length-2&&run[k+1]<s)k++;const t=(s-run[k])/((run[k+1]-run[k])||1),A=pts[k],B=pts[k+1];row.push(...[0,1,2].map(n=>A.p[n]+(B.p[n]-A.p[n])*t),A.r+(B.r-A.r)*t);}
 paths.push(r4(row).map(v=>+v.toFixed(3)));}

// ---------- parts ----------
/** The part of a mesh where f(point) > 0, with triangles cut cleanly along the edge. */
function clip(g,f){
 const pos=[...g.pos],nor=[...g.nor],idx=[],val=[];for(let i=0;i<g.pos.length;i+=3)val.push(f([g.pos[i],g.pos[i+1],g.pos[i+2]]));const made=new Map();
 const mid=(a,c)=>{const key=a<c?a+'_'+c:c+'_'+a;let m=made.get(key);if(m===undefined){const t=val[a]/(val[a]-val[c]);m=pos.length/3;made.set(key,m);for(let i=0;i<3;i++){pos.push(pos[a*3+i]+(pos[c*3+i]-pos[a*3+i])*t);nor.push(Math.round(nor[a*3+i]+(nor[c*3+i]-nor[a*3+i])*t));}}return m;};
 for(let t=0;t<g.idx.length;t+=3){const v=[g.idx[t],g.idx[t+1],g.idx[t+2]],poly=[];for(let i=0;i<3;i++){const a=v[i],c=v[(i+1)%3];if(val[a]>0)poly.push(a);if(val[a]>0!==val[c]>0)poly.push(mid(a,c));}for(let i=1;i+1<poly.length;i++)idx.push(poly[0],poly[i],poly[i+1]);}
 return filter({pos,nor,idx},()=>true);
}
const tree=geo(AIR.filter(p=>!/trachea|main bronchus/i.test(p.name))),pipe=geo(AIR.filter(p=>/trachea/i.test(p.name))),mains=geo(AIR.filter(p=>/main bronchus/i.test(p.name)));
const FORK=[0,.36,-.12],fork=p=>.12-dist(p,FORK);
/** The first stretch of each main bronchus, up to about its first side branch. */
const near=p=>(p[0]<0?.31:.52)-dist(p,FORK);
/** The pale sheet in the middle of the diaphragm: three leaves, meeting under the heart. */
const leaf=(p,x,z,a,rx,rz)=>{const dx=p[0]-x,dz=p[2]-z,u=dx*Math.cos(a)+dz*Math.sin(a),v=dz*Math.cos(a)-dx*Math.sin(a);return 1-Math.hypot(u/rx,v/rz);};
const tendon=p=>p[1]<-.95?-1:Math.max(leaf(p,0,.3,0,.36,.2),leaf(p,-.33,.16,.55,.36,.17),leaf(p,.33,.16,-.55,.36,.17)),belly=await simplify(dia,.4,.003);
const groups={...lobes,
 larynx:await simplify(geo(['FJ2440','FJ2770','FJ2808']),.55,.004),
 trachea:clip(pipe,p=>-fork(p)),carina:clip(merge([pipe,mains]),fork),
 'main-bronchi':clip(mains,p=>Math.min(-fork(p),near(p))),
 bronchi:await simplify(merge([tree,clip(mains,p=>-near(p))]),.55,.002),
 bronchioles:tubes(fineAir.chains,4),
 arteries:merge([await simplify(geo(ART),.42,.002),tubes(fineArt.chains,4)]),
 veins:merge([await simplify(geo(VEIN),.42,.002),tubes(fineVein.chains,4)]),
 diaphragm:clip(belly,p=>-tendon(p)),tendon:clip(belly,tendon),
};
for(const [k,g] of Object.entries(groups))console.log(k,g.idx.length/3);
console.log('fine chains',fineAir.chains.length,'nodes',fineAir.grown.length,'paths',paths.length);
await write('lungs',groups,{source:'BodyParts3D + HRA',paths});
export {groups,paths};
