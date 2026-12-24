// The right ear. The inner ear is a real scan (data/ear, Wimmer et al., CC BY 4.0); everything else is original, sculpted
// here from smooth distance fields. Worked out in millimetres: x towards the middle of the head, y up, z to the front, the
// tip of the hammer's handle at 0. The middle and inner ear are drawn 1.5 times life size.
import fs from 'node:fs';
import {boxOf,merge,simplify,withNormals,write} from './lib.mjs';

const S=.05,E=1.5;
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const unit=a=>mul(a,1/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};

// ---------- distance fields ----------
/** Smooth union: blends within k. */
const smin=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k/4;},smax=(a,b,k)=>-smin(-a,-b,k);
/** A smooth curve through points [x,y,z,radius], as many short pieces. */
function path(pts,n=40){
 const at=i=>pts[clamp(i,0,pts.length-1)],out=[];
 for(let i=0;i<=n;i++){const u=i/n*(pts.length-1),k=Math.min(pts.length-2,Math.floor(u)),t=u-k,[a,b,c,d]=[at(k-1),at(k),at(k+1),at(k+2)];
  out.push(b.map((_,j)=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)));}
 return out;
}
/** Distance to a chain of balls whose radius changes along it. */
function chain(c){return p=>{let m=1e9;for(let i=0;i<c.length-1;i++){const a=c[i],b=c[i+1],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],x=p[0]-a[0],y=p[1]-a[1],z=p[2]-a[2],t=clamp((x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1)),d=Math.hypot(x-dx*t,y-dy*t,z-dz*t)-a[3]-(b[3]-a[3])*t;if(d<m)m=d;}return m;};}
const blob=(c,r)=>p=>{const x=(p[0]-c[0])/r[0],y=(p[1]-c[1])/r[1],z=(p[2]-c[2])/r[2],l=Math.hypot(x,y,z);return l<1e-6?-Math.min(...r):l*(l-1)/Math.hypot(x/r[0],y/r[1],z/r[2]);};

/** The surface where f = 0 (surface nets), with normals taken from the field itself. */
function surface(f,lo,hi,h){
 const n=lo.map((v,i)=>Math.ceil((hi[i]-v)/h)+1),[nx,ny,nz]=n,V=new Float32Array(nx*ny*nz),id=(i,j,k)=>i+nx*(j+ny*k);
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)V[id(i,j,k)]=(!i||!j||!k||i===nx-1||j===ny-1||k===nz-1)?Math.max(.01,f([lo[0]+i*h,lo[1]+j*h,lo[2]+k*h])):f([lo[0]+i*h,lo[1]+j*h,lo[2]+k*h]);
 const cell=new Int32Array(nx*ny*nz).fill(-1),pos=[],idx=[];
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const c=[];for(let q=0;q<8;q++)c.push(V[id(i+(q&1),j+(q>>1&1),k+(q>>2))]);
  let x=0,y=0,z=0,m=0;
  for(let a=0;a<8;a++)for(const b of [1,2,4])if(!(a&b)&&(c[a]<0)!==(c[a|b]<0)){const t=c[a]/(c[a]-c[a|b]);x+=(a&1)+(b===1?t:0);y+=(a>>1&1)+(b===2?t:0);z+=(a>>2)+(b===4?t:0);m++;}
  if(!m)continue;cell[id(i,j,k)]=pos.length/3;pos.push(lo[0]+(i+x/m)*h,lo[1]+(j+y/m)*h,lo[2]+(k+z/m)*h);}
 const quad=(a,b,c,d,flip)=>flip?idx.push(a,c,b,b,c,d):idx.push(a,b,c,b,d,c);
 for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const v=V[id(i,j,k)]<0;
  if(v!==V[id(i+1,j,k)]<0)quad(cell[id(i,j-1,k-1)],cell[id(i,j,k-1)],cell[id(i,j-1,k)],cell[id(i,j,k)],!v);
  if(v!==V[id(i,j+1,k)]<0)quad(cell[id(i-1,j,k-1)],cell[id(i-1,j,k)],cell[id(i,j,k-1)],cell[id(i,j,k)],!v);
  if(v!==V[id(i,j,k+1)]<0)quad(cell[id(i-1,j-1,k)],cell[id(i,j-1,k)],cell[id(i-1,j,k)],cell[id(i,j,k)],!v);}
 const g={pos:Float32Array.from(pos),nor:new Int16Array(pos.length),idx:Uint32Array.from(idx)},e=h*.6;
 for(let i=0;i<g.pos.length;i+=3){const p=[g.pos[i],g.pos[i+1],g.pos[i+2]],d=[0,1,2].map(a=>{const u=[...p],w=[...p];u[a]+=e;w[a]-=e;return f(u)-f(w);}),l=Math.hypot(...d)||1;
  for(let a=0;a<3;a++)g.nor[i+a]=Math.round(d[a]/l*32767);}
 return g;
}
/** A round tube along a path of [x,y,z,radius], closed at both ends. */
function tube(c,seg=14){
 const pos=[],idx=[];let u=[0,1,0];
 c.forEach((p,i)=>{const d=unit(sub(c[Math.min(i+1,c.length-1)],c[Math.max(0,i-1)]).slice(0,3));u=unit(add(u,d,-dot(u,d)));const v=cross(d,u);
  for(let a=0;a<seg;a++){const w=a/seg*2*Math.PI;pos.push(...add(add(p,u,Math.cos(w)*p[3]),v,Math.sin(w)*p[3]).slice(0,3));}});
 for(let i=0;i<c.length-1;i++)for(let a=0;a<seg;a++){const b=(a+1)%seg,p=i*seg;idx.push(p+a,p+b,p+seg+a,p+b,p+seg+b,p+seg+a);}
 for(const [r,flip] of [[0,false],[c.length-1,true]]){const m=pos.length/3;pos.push(...c[r].slice(0,3));for(let a=0;a<seg;a++){const p=r*seg+a,q=r*seg+(a+1)%seg;flip?idx.push(m,p,q):idx.push(m,q,p);}}
 return withNormals(Float32Array.from(pos),Uint32Array.from(idx));
}
const real=(...p)=>p.map(q=>q.map((v,i)=>v*E));

// ---------- eardrum: a shallow cone, its point drawn inwards by the hammer ----------
const nLat=unit([-.87,-.42,.26]),R=6.3,DEEP=1.8,drum=mul(nLat,DEEP),e1=unit(sub([0,1,0],mul(nLat,nLat[1]))),e2=cross(e1,nLat);
function eardrum(){
 const pos=[],idx=[],nr=18,na=56,cone=r=>-DEEP*(1-r)**1.15; // 0 at the rim
 pos.push(0,0,0);
 for(let i=1;i<=nr;i++)for(let a=0;a<na;a++){const r=i/nr,w=a/na*2*Math.PI;pos.push(...add(add(add(drum,nLat,cone(r)),e1,Math.cos(w)*r*R),e2,Math.sin(w)*r*R));}
 for(let a=0;a<na;a++){idx.push(0,1+(a+1)%na,1+a);for(let i=0;i<nr-1;i++){const p=1+i*na+a,q=1+i*na+(a+1)%na;idx.push(p,q,p+na,q,q+na,p+na);}}
 const ring=[];for(let a=0;a<=64;a++){const w=a/64*2*Math.PI;ring.push([...add(add(drum,e1,Math.cos(w)*R),e2,Math.sin(w)*R),.42]);}
 return merge([withNormals(Float32Array.from(pos),Uint32Array.from(idx)),tube(ring,10)]);
}

// ---------- the ear canal ----------
const bore=path([[...drum,R],[...add(drum,nLat,3.2),5.6],[-10.5,-2.0,.9,3.9],[-17,.2,.1,3.8],[-23,.4,0,4.2],[-29,-.6,0,4.7],[-36,-1.5,.4,6]],60),boreD=chain(bore);
const lateral=p=>dot(sub(p,drum),nLat);
/** Ends flush with the skin of the bowl. */
const flush=p=>{const q=flat(p);return q[2]-dish(q[0],q[1])-.9;};
const canalD=p=>smax(smax(boreD(p)-1.5,-boreD(p),.5),Math.max(-lateral(p)-.25,flush(p)),.5);

// ---------- the outer ear ----------
// Sculpted flat: u to the front, v up, w outwards from the head; then leaned back and turned out a little.
const RIM=[[-6,.2,-6.6,1.7],[-1.5,2.2,-5.2,2.1],[4,4.8,-2,2.1],[9,9,1.4,2.2],[11.2,15,2.6,2.4],[9.5,22.5,3.4,2.7],[3.5,28.6,4,2.9],[-5,30.6,4.3,3.0],[-13.5,27.6,4.5,3.0],[-19.6,20,4.6,2.8],[-21.8,10.5,4.4,2.6],[-20.6,1,3.9,2.4],[-17.2,-8,3,2.2],[-13,-15.5,2,2],[-9.5,-21,1.2,1.8]];
const helix=chain(path(RIM,90));
const anti=chain(path([[-3.2,-14.5,3.1,2.1],[-8.8,-12.2,3.2,2.3],[-12.6,-5.5,3.6,2.5],[-13.6,2,3.8,2.6],[-11.8,9.5,3.4,2.6],[-8.6,15,2.6,2.4]],40));
const crusUp=chain(path([[-8.6,15,2.6,2.4],[-5.6,20,2.2,2.2],[-2.6,24.4,1.7,1.9]],16)),crusLow=chain(path([[-9.6,13.6,2.8,2.3],[-4.5,14.6,2.2,1.8],[1,14.2,1.6,1.5],[6.5,14.4,1.4,1.2]],20));
const outline=chain([[-5.5,13,0,14.6],[-5.6,6,0,14.4],[-4.4,-4,0,13],[-3,-13,0,10.9],[-2.2,-20,0,9]]);
/** Height of the middle of the plate: a dish, dipping into the bowl beside the canal. */
const dish=(u,v)=>{const deep=8.5*(1-ease(.35,1.06,Math.hypot((u+2.2)/9.6,(v+2.4)/11.6))),front=ease(3,12,u);return 1.4-deep-1.2*front+.0045*(u+5)**2*(1-front);};
const cheek=chain(path([[8.8,9.5,-.4,2.3],[9.6,2,-.6,2.6],[8.9,-7,-.6,2.6],[5.4,-16.5,0,2.4]],20));
function auricleFlat(q){
 const [u,v,w]=q,b=[u,v,0];
 const mid=dish(u,v),thick=1.55+1.3*ease(-12,-22,v)+.6*ease(3,12,u);
 let d=smax(Math.abs(w-mid)*.86-thick,outline(b)-.4,2.4);
 // Lobe: soft and plump.
 d=smin(d,blob([-2.6,-22.4,1.3],[8.3,8.4,2.9])(q),3.5);
 d=smin(d,cheek(q),4);d=smin(d,helix(q),1.9);d=smin(d,anti(q),2.6);d=smin(d,crusUp(q),2.2);d=smin(d,crusLow(q),2);
 // The flap in front of the canal, and the bump across from it.
 d=smin(d,blob([8,-3.6,2.9],[2.4,4.9,3])(q),2.6);d=smin(d,blob([-1.8,-13.9,3.2],[3.2,2.5,2.5])(q),2);
 return d;
}
const tilt=-.26,turn=.36,MEATUS=[-29.6,-.5,0];
const flat=p=>{const x=-(p[0]-MEATUS[0]),y=p[1]-MEATUS[1],z=p[2]-MEATUS[2],ct=Math.cos(turn),st=Math.sin(turn),w=x*ct+z*st,u=-x*st+z*ct,c=Math.cos(tilt),s=Math.sin(tilt);return [u*c+y*s+1.6,-u*s+y*c-3.2,w-5.6];};
const auricleD=p=>smax(auricleFlat(flat(p)),-(boreD(p)-.05),1.1);

// ---------- hammer, anvil, stirrup ----------
const handle=path(real([.05,-.1,0,.46],[-.75,1.05,.2,.36],[-1.5,2.05,.42,.38],[-2.1,2.85,.6,.5],[-1.75,3.9,.55,.52],[-1.25,4.8,.4,.75]),30),headM=blob([-.86*E,5.72*E,.25*E],[1*E,1.3*E,1.1*E]);
const hammer=(()=>{const h=chain(handle),l=chain(real([-2.1,2.9,.6,.46],[-2.62,3.05,.78,.28])),a=chain(path(real([-1.7,3.95,.7,.36],[-1.6,3.75,1.7,.22],[-1.5,3.35,2.9,.12]),14));
 return p=>smin(smin(smin(h(p),headM(p),1),l(p),.6),a(p),.6);})();
const anvil=(()=>{const body=blob([-.62*E,5.55*E,-1.75*E],[.98*E,1.22*E,1.2*E]),short=chain(path(real([-.65,5.6,-1.9,.95],[-.75,5.65,-3.3,.66],[-.95,5.55,-4.7,.34]),16)),long=chain(path(real([-.55,5.1,-2.15,.75],[-.42,3.9,-2.55,.48],[-.22,2.6,-2.6,.38],[.1,1.65,-2.42,.35],[.45,1.24,-2.28,.33]),30)),foot=blob([.78*E,1.16*E,-2.2*E],[.24*E,.42*E,.42*E]);
 return p=>smin(smax(smin(smin(body(p),short(p),1.6),long(p),1.3),-(hammer(p)-.16),.35),foot(p),.5);})();
const OW=[4.32*E,1.35*E,-2.2*E],LEAN=.55; // the stirrup is leaned a little so its arch shows from the front
const stirrup=(()=>{
 const c=Math.cos(LEAN),s=Math.sin(LEAN),loc=p=>{const y=p[1]-1.2*E,z=p[2]+2.2*E;return [p[0],y*c+z*s,-y*s+z*c];};
 const head=blob([1.32*E,0,0],[.36*E,.44*E,.44*E]),neck=chain(real([1.32,0,0,.33],[1.85,.02,0,.27])),front=chain(path(real([1.8,.02,.05,.25],[2.25,.03,.72,.2],[3.1,.05,1.15,.19],[4.2,.1,1.2,.25]),24)),back=chain(path(real([1.8,.02,-.05,.25],[2.15,.03,-.8,.22],[3.0,.05,-1.32,.22],[4.2,.1,-1.28,.27]),24)),plate=blob([4.28*E,.1*E,-.02*E],[.2*E,.78*E,1.58*E]);
 return w=>{const p=loc(w);return smin(smin(smin(head(p),neck(p),.3),smin(front(p),back(p),.35),.35),plate(p),.4);};})();

// ---------- inner ear: the scan ----------
const scan=(()=>{
 const b=fs.readFileSync(new URL('../../data/ear/labyrinth.bin',import.meta.url)),n=b.readUInt32LE(0),h=JSON.parse(b.subarray(4,4+n)),cut=(o,l)=>b.buffer.slice(b.byteOffset+o,b.byteOffset+o+l),i0=4+n,p0=i0+h.triangles*6,n0=p0+h.vertices*6;
 const raw=Float64Array.from(new Int16Array(cut(p0,h.vertices*6)),(v,i)=>v*h.scale+h.center[i%3]),nor=new Int8Array(cut(n0,h.vertices*3)),src=new Uint16Array(cut(i0,h.triangles*6)),L=h.landmarks;
 // Stand it up: the lateral canal's front edge 25° above level, the cochlea pointing forwards and outwards. A left ear, so mirrored.
 const up=unit([.73,.6,.3]),apex=unit(sub(L.A,L.C)),Y=unit([0,Math.cos(.44),-Math.sin(.44)]),want=unit([.68,-.2,.7]);
 const frame=(y,a)=>{const z=unit(sub(a,mul(y,dot(a,y)))),x=cross(y,z);return [x,y,z];},A=frame(up,apex),B=frame(Y,want);
 const turnTo=v=>{const c=A.map(a=>dot(a,v)),o=[0,1,2].map(i=>B[0][i]*c[0]+B[1][i]*c[1]+B[2][i]*c[2]);return [-o[0],o[1],o[2]];};
 const ow=turnTo(L.OW),place=v=>add(add(mul(turnTo(v),E),mul(ow,-E)),add(OW,[.45,0,0]));
 const pos=new Float32Array(raw.length),N=new Int16Array(raw.length),idx=new Uint32Array(src.length);
 for(let i=0;i<raw.length;i+=3){place([raw[i],raw[i+1],raw[i+2]]).forEach((v,k)=>pos[i+k]=v);unit(turnTo([nor[i],nor[i+1],nor[i+2]])).forEach((v,k)=>N[i+k]=Math.round(v*32767));}
 for(let t=0;t<src.length;t+=3){idx[t]=src[t];idx[t+1]=src[t+2];idx[t+2]=src[t+1];}
 const mark=Object.fromEntries(Object.entries(L).map(([k,v])=>[k,place(v)]));
 const Z=unit(sub(mark.A,mark.C)),r=sub(mark.RW,mark.C),X=unit(sub(r,mul(Z,dot(r,Z)))),W=mul(unit(turnTo(cross(unit(sub(L.A,L.C)),unit(sub(L.RW,L.C))))),1);
 return {g:{pos,nor:N,idx},mark,axes:{C:mark.C,X,Y:W,Z}};
})();
/** Splits a mesh cleanly where field(p) = 0; returns [below, above]. */
function split(g,field){
 const out=[0,1].map(()=>({pos:[],nor:[],idx:[],map:new Map()})),f=new Float32Array(g.pos.length/3);for(let i=0;i<f.length;i++)f[i]=field([g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]])||1e-6;
 const vert=(o,a,b)=>{const key=b===undefined?a:a<b?`${a}_${b}`:`${b}_${a}`;let n=o.map.get(key);if(n!==undefined)return n;n=o.pos.length/3;o.map.set(key,n);const t=b===undefined?0:f[a]/(f[a]-f[b]);for(let i=0;i<3;i++){o.pos.push(b===undefined?g.pos[a*3+i]:mix(g.pos[a*3+i],g.pos[b*3+i],t));o.nor.push(b===undefined?g.nor[a*3+i]:Math.round(mix(g.nor[a*3+i],g.nor[b*3+i],t)));}return n;};
 for(let t=0;t<g.idx.length;t+=3){const v=[g.idx[t],g.idx[t+1],g.idx[t+2]];
  for(const s of [0,1]){const o=out[s],inside=i=>(f[i]>0)===!!s,poly=[];for(let k=0;k<3;k++){const a=v[k],b=v[(k+1)%3];if(inside(a))poly.push(vert(o,a));if(inside(a)!==inside(b))poly.push(vert(o,a,b));}for(let k=1;k+1<poly.length;k++)o.idx.push(poly[0],poly[k],poly[k+1]);}}
 return out.map(o=>({pos:Float32Array.from(o.pos),nor:Int16Array.from(o.nor),idx:Uint32Array.from(o.idx)}));
}
const {axes,mark}=scan,local=p=>{const d=sub(p,axes.C);return [dot(d,axes.X)/E,dot(d,axes.Y)/E,dot(d,axes.Z)/E];};
/** The middle of the cochlea's tube, from the round window to the tip: turned so far (degrees), distance from the axis, height. */
const SPIRAL=[[-14,5.0,0],[0,4.7,.1],[22,3.95,.15],[45,3.65,.05],[67,3.4,0],[90,3.1,.1],[112,2.9,.15],[135,2.6,.1],[180,2.15,.1],[225,1.85,.15],[270,1.7,.15],[315,1.55,.25],[360,1.35,.6],[405,1.2,1.0],[450,1.1,1.25],[495,1.0,1.5],[540,.98,1.7],[585,.97,1.8],[630,.95,2],[675,.88,2.2],[720,.78,2.35],[765,.68,2.6],[810,.58,2.7],[855,.5,2.75],[900,.4,2.8],[945,.3,2.85]];
const spiral=SPIRAL.map(([a,r,z])=>{const w=-a*Math.PI/180;return add(add(add(axes.C,axes.X,r*Math.cos(w)*E),axes.Y,r*Math.sin(w)*E),axes.Z,z*E);});
/** Below 0 in the cochlea (close to its spiral), above in the rest: sliced flat across the first turn, by the round window. */
const isRest=p=>{const [x,y,z]=local(p),r=Math.hypot(x,y),a=Math.atan2(y,x);let m=9;for(const c of spiral)m=Math.min(m,Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2])/E);
 return m>2.15?1:r>2.95&&a>-.2&&a<1.7?y-x*Math.tan(.24):-1;};
const [cochlea,rest]=split(scan.g,isRest);
const vest=p=>{const q=sub(p,mark.V);return Math.hypot(q[0],q[1]*.86,q[2]*.8)/E-3.25;};
const [vestibule,canals]=split(rest,vest);
// ---------- nerve, window, muscles, tube to the throat ----------
const inward=add(axes.C,axes.Z,-1.2*E),trunk=[inward[0]+15,inward[1]+2.4,inward[2]-7];
const strands=(from,to,spread,n,r)=>merge(Array.from({length:n},(_,i)=>{const a=i*2.4,k=Math.sqrt((i+.5)/n),o=[0,Math.cos(a)*k,Math.sin(a)*k],pts=from.map((p,j)=>{const t=j/(from.length-1);return [...add(p,o,mix(spread[0],spread[1],t)),r*(j===0?.75:1)];});return tube(path([...pts,...to.map(p=>[...add(p,o,spread[1]),r])],30),9);}));
const nerve=strands([add(axes.C,axes.Z,.4*E),inward,add(add(inward,[4.4,.4,-1.5]),axes.Z,-.6)],[trunk,add(trunk,[9,.6,-2.6])],[1.5,1.25],12,.62);
const vin=add(mark.V,[2.2,1.2,.2]),balanceNerve=strands([vin,add(vin,[4.5,1.4,-.2])],[add(trunk,[-1,2.7,-1.2]),add(trunk,[9,2.9,-3.6])],[1.3,1.05],8,.58);
const rw=add(mark.RW,axes.X,.15),roundWindow=(()=>{const n=axes.X,a=unit(cross(n,[0,1,0])),b=cross(n,a),pos=[],idx=[],na=28;for(let i=0;i<=5;i++)for(let k=0;k<na;k++){const r=i/5*1.75,w=k/na*2*Math.PI;pos.push(...add(add(add(rw,n,.45*(1-(i/5)**2)),a,Math.cos(w)*r),b,Math.sin(w)*r*.85));}for(let i=0;i<5;i++)for(let k=0;k<na;k++){const p=i*na+k,q=i*na+(k+1)%na;idx.push(p,p+na,q,q,p+na,q+na);}return withNormals(Float32Array.from(pos),Uint32Array.from(idx));})();
const muscles=merge([tube(path([[-2.7,5.0,.9,.34],[.2,6.2,1,.32],[2.6,6.9,1.8,.4],[4.0,7.0,3.6,.68],[5.4,6.6,6.4,.95],[7.0,5.8,9.4,.88],[8.2,5.0,11.6,.38]],40),14),tube(path([[2.75,1.75,-3.7,.26],[2.7,1.6,-6,.26],[2.7,.8,-7.9,.5],[2.9,-1.2,-8.9,.8],[3.1,-3.4,-9.4,.7],[3.2,-5,-9.5,.3]],34),14)]);
const throat=path([[1.4,-4.2,1.6,2.1],[3.6,-6.6,4.4,1.5],[7,-9.8,7.8,1.15],[11.4,-13.2,11.4,1.4],[16,-16.6,15,2.4]],40),throatD=chain(throat);
const throatEnd=p=>dot(sub(p,[16,-16.6,15]),unit([4.6,-3.4,3.6])),throatTube=p=>smax(smax(throatD(p)-.95,-throatD(p),.4),Math.max(throatEnd(p),2.6-p[0]),.5);

// ---------- the bone around ----------
const near=(()=>{ // distance to the scanned surface, within a few millimetres
 const h=.6,box=boxOf(scan.g),lo=box[0].map(v=>v-4),n=box[1].map((v,i)=>Math.ceil((v+4-lo[i])/h)+1),G=new Float32Array(n[0]*n[1]*n[2]).fill(3),P=scan.g.pos,r=4;
 for(let i=0;i<P.length;i+=3){const c=[0,1,2].map(k=>Math.round((P[i+k]-lo[k])/h));for(let z=-r;z<=r;z++)for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const a=c[0]+x,b=c[1]+y,d=c[2]+z;if(a<0||b<0||d<0||a>=n[0]||b>=n[1]||d>=n[2])continue;const e=Math.hypot(lo[0]+a*h-P[i],lo[1]+b*h-P[i+1],lo[2]+d*h-P[i+2]),q=a+n[0]*(b+n[1]*d);if(e<G[q])G[q]=e;}}
 return p=>{const g=p.map((v,k)=>(v-lo[k])/h),c=g.map(Math.floor);if(c.some((v,k)=>v<0||v>=n[k]-1))return 3;const t=g.map((v,k)=>v-c[k]);let s=0;for(let q=0;q<8;q++){const a=q&1,b=q>>1&1,d=q>>2;s+=G[c[0]+a+n[0]*(c[1]+b+n[1]*(c[2]+d))]*(a?t[0]:1-t[0])*(b?t[1]:1-t[1])*(d?t[2]:1-t[2]);}return s;};
})();
const middle=(()=>{const a=chain([[1.8,-4,.4,4.6],[2.2,2,-2,5],[-.6,8.3,-2.2,4.6]]),b=chain([[-.8,8.3,-3,4],[-1.6,8.6,-9,3.2]]);return p=>smax(smin(a(p),b(p),2),lateral(p)-.6*(p[1]<5?1:0)-(p[1]<5?0:8),.6);})();
const meatus=chain([[...inward,3.2],[...add(trunk,[-3,1.4,.6]),4.6],[...add(trunk,[14,2,-3]),6.4]]);
const cells=(()=>{let s=91;const rnd=()=>(s=s*16807%2147483647)/2147483647,o=[];for(let n=0;n<9000&&o.length<230;n++){const p=[mix(-15,5,rnd()),mix(4,20,rnd()),mix(-9,3,rnd())],q=rnd();if(q<.42)p[1]=mix(-14,-5,rnd());if(q>.8)p[0]=mix(18,31,rnd());const r=mix(.55,1.6,rnd()**1.8);if(o.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])<q[3]+r+.35))continue;o.push([...p,r]);}return o;})();
const cellsD=p=>{let m=9;for(const c of cells){const d=Math.hypot(p[0]-c[0],(p[1]-c[1])*1.15,p[2]-c[2])-c[3];if(d<m)m=d;}return m;};
function boneD(p){
 const q=[p[0]-8.5,p[1]-3.4,p[2]+4.5],w=Math.sin(p[0]*.23+1)*1.1+Math.sin(p[1]*.29+p[0]*.12)*1+Math.cos(p[2]*.27+p[1]*.1)*.9,h=[24,17.5,18.5],r=11,d=q.map((v,i)=>Math.abs(v)-h[i]+r);
 let b=Math.hypot(...d.map(v=>Math.max(v,0)))+Math.min(0,Math.max(...d))-r+w;
 const body=b,shell=smax(boreD(p)-1.2,-lateral(p)-1,.4);
 b=smax(b,-shell,.5);b=smax(b,-middle(p),.7);b=smax(b,-(near(p)-.55),.6);b=smax(b,-meatus(p),.8);b=smax(b,-(throatD(p)-.75),.5);
 return smax(b,-Math.max(cellsD(p),body+1.6,1.3-Math.min(boreD(p)-1.2,middle(p),near(p)+1)),.35);
}

const box=(c,r)=>[c.map((v,i)=>v-r[i]),c.map((v,i)=>v+r[i])];
const mesh=async(f,[lo,hi],h,ratio=1,err=.004)=>{const g=surface(f,lo,hi,h);return ratio<1?simplify(g,ratio,err):g;};
const groups={
 auricle:await mesh(auricleD,[[-53,-38,-30],[-16,39,26]],.5,.3,.002),
 canal:await mesh(canalD,[[-38,-12,-9],[2,10,11]],.42,.4,.002),
 eardrum:eardrum(),
 malleus:await mesh(hammer,[[-5.5,-1.6,-3],[2,12,6]],.17,.45,.002),incus:await mesh(anvil,[[-4,.4,-8.5],[2.6,12,1.5]],.17,.45,.002),stapes:await mesh(stirrup,[[1,-2,-7],[7.6,6,1]],.13,.4,.002),
 cochlea,vestibule,canals,'round-window':roundWindow,nerve,'balance-nerve':balanceNerve,'tiny-muscles':muscles,
 eustachian:await mesh(throatTube,[[0,-23,-2],[22,0,21]],.42,.5,.002),
 bone:await mesh(boneD,[[-20,-18,-28],[37,25,17]],.56,.24,.003),
};
for(const g of Object.values(groups))for(let i=0;i<g.pos.length;i++)g.pos[i]*=S;
const s4=v=>v.map(x=>+(x*S).toFixed(4)),u4=v=>v.map(x=>+x.toFixed(4));
await write('ear',groups,{source:'Wimmer et al. bony labyrinth scan + original sculpting',
 spiral:spiral.map(s4),turns:SPIRAL.map(t=>[t[0],+(t[1]*E*S).toFixed(4),+(t[2]*E*S).toFixed(4)]),axis:{C:s4(axes.C),X:u4(axes.X),Y:u4(axes.Y),Z:u4(axes.Z)},
 bore:bore.filter((_,i)=>i%4===0).map(s4),nerve:[inward,trunk,add(trunk,[9,.6,-2.6])].map(s4),drum:{c:s4(drum),n:u4(nLat),r:R*S},ow:s4(OW)});
