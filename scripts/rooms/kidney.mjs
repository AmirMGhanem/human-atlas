// The left kidney (HRA / Visible Human female, CC BY 4.0). Room space: 2.2 units from pole to pole, stood upright, with the
// opening (hilum) at -x and the long cut through both poles and the hilum facing +z.
// The data has only the main vessels, so the branches between and over the pyramids are generated here: original and
// schematic, but laid on the real pyramids (interlobar beside them, arcuate over their bases, interlobular out to the cortex).
import {filter,boxOf,merge,r4,source,withNormals,write} from './lib.mjs';
const s=source('hra'),X=[.70154857,-.04649058,-.71110353],Y=[-.26729698,.9078466,-.32305863],Z=[.66059211,.41671715,.62447169],C=[.07787912,.95027451,.4198171],S=16.45205;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>add(a,b,-1),len=a=>Math.hypot(...a),norm=a=>a.map(v=>v/(len(a)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,b,t)=>add(a,sub(b,a),t);
const M=[X,Y,Z];
const read=id=>{const g=s.read('VH_F_'+id);for(let i=0;i<g.pos.length;i+=3){const p=[g.pos[i],g.pos[i+1],g.pos[i+2]],n=[g.nor[i],g.nor[i+1],g.nor[i+2]];for(let k=0;k<3;k++){g.pos[i+k]=(dot(p,M[k])-C[k])*S;g.nor[i+k]=Math.round(dot(n,M[k]));}}return g;};
const all=re=>s.ids(new RegExp('^VH_F_'+re)).map(i=>read(i.slice(5)));
const centre=g=>{const [a,b]=boxOf(g);return mix(a,b,.5);};
/** One step of Loop subdivision on welded vertices: rounder outlines, same shape. */
function round(g){
 const key=new Map(),P=[],map=[];for(let i=0;i<g.pos.length;i+=3){const p=[g.pos[i],g.pos[i+1],g.pos[i+2]],k=p.map(v=>v.toFixed(5)).join();if(!key.has(k)){key.set(k,P.length);P.push(p);}map.push(key.get(k));}
 const T=[];for(let i=0;i<g.idx.length;i+=3){const t=[map[g.idx[i]],map[g.idx[i+1]],map[g.idx[i+2]]];if(new Set(t).size===3)T.push(t);}
 const edge=new Map(),nb=P.map(()=>new Set());
 for(const t of T)for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],c=t[(i+2)%3],k=Math.min(a,b)+'_'+Math.max(a,b);nb[a].add(b);nb[b].add(a);if(!edge.has(k))edge.set(k,{a,b,o:[]});edge.get(k).o.push(c);}
 const rim=P.map(()=>[]);for(const e of edge.values())if(e.o.length!==2){rim[e.a].push(e.b);rim[e.b].push(e.a);}
 const out=P.map((p,i)=>{if(rim[i].length)return rim[i].length===2?add(add(p.map(v=>v*.75),P[rim[i][0]],.125),P[rim[i][1]],.125):p;const n=nb[i].size,b=n===3?3/16:3/(8*n);let q=p.map(v=>v*(1-n*b));for(const j of nb[i])q=add(q,P[j],b);return q;});
 for(const e of edge.values()){e.i=out.length;out.push(e.o.length===2?add(mix(P[e.a],P[e.b],.5).map(v=>v*.75),mix(P[e.o[0]],P[e.o[1]],.5),.25):mix(P[e.a],P[e.b],.5));}
 const at=(a,b)=>edge.get(Math.min(a,b)+'_'+Math.max(a,b)).i,idx=[];for(const [a,b,c] of T){const x=at(a,b),y=at(b,c),z=at(c,a);idx.push(a,x,z,b,y,x,c,z,y,x,y,z);}
 return filter(withNormals(Float32Array.from(out.flat()),Uint32Array.from(idx)),()=>true);
}
/** Smooth points along a Catmull-Rom curve. */
const curve=(pts,n)=>{const out=[];for(let i=0;i<=n;i++){const u=i/n*(pts.length-1),k=Math.min(pts.length-2,Math.floor(u)),t=u-k,[a,b,c,d]=[pts[k-1]??add(pts[k],sub(pts[k],pts[k+1])),pts[k],pts[k+1],pts[k+2]??add(pts[k+1],sub(pts[k+1],pts[k]))];
 out.push([0,1,2].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)));}return out;};
/** A tapering tube with rounded ends. */
function tube(pts,r0,r1,n,sides){
 const c=curve(pts,n),pos=[],idx=[];let N=norm(cross(norm(sub(c[1],c[0])),[.31,.2,.93]));
 const ring=(p,d,r)=>{N=norm(sub(N,d.map(v=>v*dot(N,d))));const B=cross(d,N);for(let a=0;a<sides;a++){const w=a/sides*2*Math.PI;pos.push(...add(add(p,N,Math.cos(w)*r),B,Math.sin(w)*r));}};
 const D=c.map((_,i)=>norm(sub(c[Math.min(n,i+1)],c[Math.max(0,i-1)])));
 ring(add(c[0],D[0],-r0*.6),D[0],r0*.05);ring(add(c[0],D[0],-r0*.4),D[0],r0*.72);
 c.forEach((p,i)=>ring(p,D[i],r0+(r1-r0)*i/n));ring(add(c[n],D[n],r1*.4),D[n],r1*.72);ring(add(c[n],D[n],r1*.6),D[n],r1*.05);
 for(let i=0;i<n+4;i++)for(let a=0;a<sides;a++){const b=(a+1)%sides,q=i*sides;idx.push(q+a,q+b,q+sides+a,q+b,q+sides+b,q+sides+a);}
 return withNormals(Float32Array.from(pos),Uint32Array.from(idx));
}
/** Farthest hit from inside a mesh. */
function cast(g,o,d){let best=0;const P=i=>[g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]];
 for(let t=0;t<g.idx.length;t+=3){const a=P(g.idx[t]),e=sub(P(g.idx[t+1]),a),f=sub(P(g.idx[t+2]),a),h=cross(d,f),k=dot(e,h);if(Math.abs(k)<1e-9)continue;const q=sub(o,a),u=dot(q,h)/k;if(u<0||u>1)continue;const w=cross(q,e),v=dot(d,w)/k;if(v<0||u+v>1)continue;const x=dot(f,w)/k;if(x>best)best=x;}return best;}
/** Middle line of a long part: averages of its points in slices along `dir`. */
const spine=(g,dir,n)=>{const v=[];for(let i=0;i<g.pos.length;i+=3)v.push([g.pos[i],g.pos[i+1],g.pos[i+2]]);const h=v.map(p=>dot(p,dir)),a=Math.min(...h),b=Math.max(...h),bins=Array.from({length:n},()=>[0,0,0,0]);
 v.forEach((p,i)=>{const k=bins[Math.min(n-1,Math.floor((h[i]-a)/(b-a)*n))];for(let j=0;j<3;j++)k[j]+=p[j];k[3]++;});return bins.filter(k=>k[3]).map(k=>[k[0]/k[3],k[1]/k[3],k[2]/k[3]]);};

const capsule=read('kidney_capsule_L'),pyr=all('renal_pyramid_L'),pap=all('renal_papilla_L'),minor=all('minor_calyx_L'),major=all('major_calyx_L'),pelvis=read('renal_pelvis_L');
// Ureter: the real course, redrawn as an even tube down to where the picture ends.
const ur=spine(read('left_ureter'),[0,-1,0],34).filter(p=>p[1]>-1.5),pc=centre(pelvis);
const ureter=tube(ur,.05,.042,70,14);
// Vein: the data stops short of the kidney; its line is carried on into the opening, in front of the artery.
const door=[-.66,.2,.12],vein=[[-1.36,.86,-.3],[-1.19,.64,-.17],[-1.02,.42,-.04],[-.84,.27,.08],door];
const arteries=[],veins=[],flow=[],back=[];
const tips=[[-.44,.655,.06],[-.6,.3,.06],[-.54,.03,.06],[-.555,-.13,.06]],trunk=[[-1.04,.62,-.1],[-.86,.56,.0],[-.72,.5,.1]];
// Sits every point on the middle line of the real artery.
const main0=read('left_renal_artery');const turn=[[-.62,.6,.08],[-.67,.3,.09]];for(const t of [...tips,...trunk,...turn]){const c=[0,0,0,0];for(let i=0;i<main0.pos.length;i+=3){const p=[main0.pos[i],main0.pos[i+1],main0.pos[i+2]];if(Math.hypot(p[0]-t[0],p[1]-t[1])<.075){for(let k=0;k<3;k++)c[k]+=p[k];c[3]++;}}if(c[3])for(let k=0;k<3;k++)t[k]=c[k]/c[3];}
// The papillae are open caps: turned so that their outside faces the cups.
pap.forEach((g,n)=>{const out=sub(centre(g),centre(pyr[n]));let d=0;for(let i=0;i<g.pos.length;i+=3)d+=dot([g.nor[i],g.nor[i+1],g.nor[i+2]],out);let w=0;for(let t=0;t<g.idx.length;t+=3){const [a,b,c]=[0,1,2].map(k=>{const i=g.idx[t+k]*3;return [g.pos[i],g.pos[i+1],g.pos[i+2]];});w+=dot(cross(sub(b,a),sub(c,a)),out);}
 if(d<0)g.nor=g.nor.map(v=>-v);if(w<0)for(let t=0;t<g.idx.length;t+=3)[g.idx[t],g.idx[t+1]]=[g.idx[t+1],g.idx[t]];});
const axes=[],drains=[];
const near=(list,p)=>list.reduce((b,g)=>len(sub(centre(g),p))<len(sub(centre(b),p))?g:b);
// The vein's own first branches, in front of the drainage tree.
const nodes=[[-.2,.44,.13],[-.16,.1,.17],[-.2,-.4,.13]];for(const [i,q] of nodes.entries())veins.push(tube([add(door,[-.06,.02,-.01]),[-.44,.17+[.12,-.02,-.16][i],.16],q],.075,.042,14,12));
pyr.forEach((g,n)=>{
 const A=centre(pap[n]);let mid=[0,0,0];for(let i=0;i<g.pos.length;i+=3)mid=add(mid,[g.pos[i],g.pos[i+1],g.pos[i+2]],3/g.pos.length);
 const d=norm(sub(mid,A)),U=norm(cross(d,[.13,.27,.95])),V=cross(d,U),reach=cast(g,mid,d);axes.push([r4(A),r4(add(mid,d,reach))]);
 const mc=centre(near(minor,A)),Mj=centre(near(major,mc));drains.push([A,mc,Mj,pc,...ur].map(r4));
 for(const isVein of [false,true])for(let k=0;k<3;k++){
  const ph=k/3*2*Math.PI+n*.7+(isVein?.42:0),side=add(U.map(v=>v*Math.cos(ph)),V,Math.sin(ph)),gap=isVein?.034:.02;
  const on=(deg,twist=0)=>{const a=deg/180*Math.PI,q=norm(add(side,cross(d,side),twist)),dir=norm(add(d.map(v=>v*Math.cos(a)),q,Math.sin(a)));return add(mid,dir,Math.min(cast(g,mid,dir),.5)+gap);};
  const main=[142,122,102,84,66,50,36,24].map(a=>on(a)),z=isVein?.075:.035,start=main[0];
  const out=isVein?veins:arteries,hub=add(add(A,norm(sub(door,A)),.09),[0,0,1],z);
  const from=isVein?nodes.reduce((b,t)=>len(sub(t,hub))<len(sub(b,hub))?t:b):tips.reduce((b,t)=>len(sub(t,hub))<len(sub(b,hub))?t:b),via=add(mix(from,hub,.5),[-.02,0,.03]);
  if(!k)out.push(tube([from,via,hub],isVein?.042:.03,isVein?.028:.02,10,8));
  out.push(tube([hub,add(mix(hub,start,.5),d,-.03),start],isVein?.024:.017,isVein?.017:.0125,6,6));
  out.push(tube(main,isVein?.017:.0125,isVein?.008:.006,14,6));
  let first=null;
  for(const [deg,tw] of [[78,0],[66,.35],[62,-.35],[48,.25],[44,-.4],[30,.3],[26,-.45]]){
   const p=on(deg,tw*.25),r=norm(sub(on(deg,tw),add(A,d,reach*.2))),room=cast(capsule,p,r);if(room<.1)continue;
   const L=Math.min(room*.84,.5),end=add(p,r,L),bend=add(add(p,r,L*.5),cross(d,r),.018*(deg%4-1.5));first??=[p,bend,end];
   out.push(tube([on(deg),p,bend,end].slice(tw?0:1),isVein?.0068:.0052,.0026,4,4));
   if(!isVein){const t2=norm(add(r,cross(r,side),.55));out.push(tube([bend,add(bend,t2,Math.min(L*.36,.13))],.0036,.002,1,3));}
  }
  if(isVein&&first)back.push([...first.slice(1).reverse(),...main.slice(1,5).reverse(),start,hub,from,...vein.slice().reverse()].map(r4));
  if(!isVein&&first)flow.push([...trunk,from[1]>.5?turn[0]:turn[1],from,hub,start,...main.slice(1,5),...first.slice(1)].map(r4));
 }
});
// The cortex is drawn in a little, so the thin capsule always covers it.
const cortex=read('outer_cortex_of_kidney_L');for(let i=0;i<cortex.pos.length;i+=3){const n=[0,1,2].map(k=>cortex.nor[i+k]/32767),p=[0,1,2].map(k=>cortex.pos[i+k]);if(dot(n,norm(p))>.25)for(let k=0;k<3;k++)cortex.pos[i+k]-=n[k]*.007;}
// The capsule is a double shell in the data; its inner side, facing the cortex, is dropped.
const hits=(g,o,d)=>{let n=0;const P=i=>[g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]];for(let t=0;t<g.idx.length;t+=3){const a=P(g.idx[t]),e=sub(P(g.idx[t+1]),a),f=sub(P(g.idx[t+2]),a),h=cross(d,f),k=dot(e,h);if(Math.abs(k)<1e-12)continue;const q=sub(o,a),u=dot(q,h)/k,w=cross(q,e),v=dot(d,w)/k;if(u>=0&&v>=0&&u+v<=1&&dot(f,w)/k>0)n++;}return n;};
const outer={...capsule,idx:Uint32Array.from(Array.from({length:capsule.idx.length/3},(_,t)=>[0,1,2].map(k=>capsule.idx[t*3+k])).filter(t=>{const [a,b,c]=t.map(i=>[0,1,2].map(k=>capsule.pos[i*3+k])),n=norm(cross(sub(b,a),sub(c,a))),m=add(add(a,b),c).map(v=>v/3);return hits(cortex,add(m,n,.035),norm([.31,.52,.79]))%2===0;}).flat())};
const groups={
 capsule:round(outer),cortex,columns:read('renal_column_L'),sinus:read('hilum_of_kidney_L'),
 pyramids:merge(pyr),papillae:merge(pap),'minor-calyces':merge(minor),'major-calyces':merge(major),pelvis,ureter,
 artery:main0,vein:tube(vein,.12,.1,30,20),'artery-branches':merge(arteries),'vein-branches':merge(veins),
};
await write('kidney',groups,{source:'HRA',axes,flow,back,drains});
for(const [k,g] of Object.entries(groups))console.log(k,g.idx.length/3);
