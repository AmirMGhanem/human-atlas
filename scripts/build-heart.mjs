// Builds the heart room's model: public/atlas/male/rooms/heart.glb (+ heart.json, landmarks for blood flow and wiring).
//   node scripts/build-heart.mjs        committed inputs only (data/bp3d/mesh), deterministic
// One named mesh per tappable group, in heart space: origin at the heart's centre, decimetres (so the heart is ~1 unit),
// x = the body's left, y = up, z = front. The ventricular wall is one mesh in BodyParts3D; it is split into right and
// left by the nearest chamber so each side can be tapped and coloured on its own.
import fs from 'node:fs';
import {Document,Logger,NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {quantize,reorder} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';

const root=new URL('../',import.meta.url),at=p=>new URL(p,root);
const manifest=JSON.parse(fs.readFileSync(at('data/bp3d/mesh/manifest.json'),'utf8'));
const chunks=manifest.chunks.map(c=>fs.readFileSync(at('data/bp3d/mesh/'+c.url.split('/').pop())));
const byId=new Map(manifest.parts.map(p=>[p.id,p]));
const SCALE=10;
const heartIds=['FJ2428','FJ2438','FJ2439'];
const lo=[0,1,2].map(i=>Math.min(...heartIds.map(id=>byId.get(id).bounds[0][i]))),hi=[0,1,2].map(i=>Math.max(...heartIds.map(id=>byId.get(id).bounds[1][i])));
const C=lo.map((v,i)=>(v+hi[i])/2);

const read=id=>{
 const p=byId.get(id);if(!p)throw new Error('missing part '+id);
 const b=chunks[p.chunk],o=b.byteOffset;
 const pos=new Float32Array(b.buffer.slice(o+p.positions,o+p.positions+p.vertexCount*12)),nor=new Int16Array(b.buffer.slice(o+p.normals,o+p.normals+p.vertexCount*6)),idx=new Uint32Array(b.buffer.slice(o+p.indices,o+p.indices+p.indexCount*4));
 for(let i=0;i<pos.length;i++)pos[i]=(pos[i]-C[i%3])*SCALE;
 return {pos,nor,idx};
};
/** Keeps the triangles whose centroid passes `keep`, dropping unused vertices. */
const filter=(g,keep)=>{
 const map=new Map(),pos=[],nor=[],idx=[];
 for(let t=0;t<g.idx.length;t+=3){
  const v=[g.idx[t],g.idx[t+1],g.idx[t+2]],c=[0,1,2].map(i=>(g.pos[v[0]*3+i]+g.pos[v[1]*3+i]+g.pos[v[2]*3+i])/3);
  if(!keep(c))continue;
  for(const a of v){let n=map.get(a);if(n===undefined){n=map.size;map.set(a,n);for(let i=0;i<3;i++){pos.push(g.pos[a*3+i]);nor.push(g.nor[a*3+i]);}}idx.push(n);}
 }
 return {pos:Float32Array.from(pos),nor:Int16Array.from(nor),idx:Uint32Array.from(idx)};
};
const merge=list=>{
 const n=list.reduce((s,g)=>s+g.pos.length,0),m=list.reduce((s,g)=>s+g.idx.length,0),out={pos:new Float32Array(n),nor:new Int16Array(n),idx:new Uint32Array(m)};
 let v=0,x=0;for(const g of list){out.pos.set(g.pos,v);out.nor.set(g.nor,v);for(let i=0;i<g.idx.length;i++)out.idx[x+i]=g.idx[i]+v/3;v+=g.pos.length;x+=g.idx.length;}
 return out;
};
const mean=g=>{const c=[0,0,0];for(let i=0;i<g.pos.length;i++)c[i%3]+=g.pos[i];return c.map(v=>v/(g.pos.length/3));};
const nearest=(g,p)=>{let d=1e9;for(let i=0;i<g.pos.length;i+=9){const x=g.pos[i]-p[0],y=g.pos[i+1]-p[1],z=g.pos[i+2]-p[2],q=x*x+y*y+z*z;if(q<d)d=q;}return d;};
const named=re=>manifest.parts.filter(p=>re.test(p.name)).map(p=>p.id);

const cav={lv:read('FJ2422'),rv:read('FJ2423'),ra:read('FJ2424'),la:read('FJ2425')};
const wall=read('FJ2428'),isLeft=c=>nearest(cav.lv,c)<=nearest(cav.rv,c);
const TOP=(1.402-C[1])*SCALE,BOTTOM=(1.228-C[1])*SCALE; // where the great vessels are trimmed
const groups={
 'right-ventricle':filter(wall,c=>!isLeft(c)),
 'left-ventricle':filter(wall,isLeft),
 'right-atrium':read('FJ2439'),
 'left-atrium':read('FJ2438'),
 'tricuspid-valve':merge(['FJ2421','FJ2433','FJ2436'].map(read)),
 'mitral-valve':merge(['FJ2420','FJ2432'].map(read)),
 'pulmonary-valve':merge(['FJ2417','FJ2427','FJ2434'].map(read)),
 'aortic-valve':merge(['FJ2426','FJ2431','FJ2435'].map(read)),
 'papillary-muscles':merge(named(/papillary muscle/i).map(read)),
 'coronary-arteries':merge(named(/coronary artery|Right conus artery|anterior interventricular artery|posterior interventricular artery/i).map(read)),
 'cardiac-veins':merge(named(/^(Coronary sinus|Great cardiac vein|Anterior interventricular vein|Middle cardiac vein|Posterior vein of left ventricle|Left marginal vein|Small cardiac vein|Anterior cardiac vein|Right marginal vein)$/).map(read)),
 'aorta':filter(merge(['FJ3413','FJ3411'].map(read)),c=>c[1]<TOP),
 'pulmonary-artery':filter(merge(['FJ2966','FJ2924','FJ3019'].map(read)),()=>true),
 'pulmonary-veins':merge(['FJ2925','FJ2933','FJ2944','FJ2950','FJ2955','FJ3020','FJ3040'].map(read)),
 'superior-vena-cava':filter(read('FJ3645'),c=>c[1]<TOP),
 'inferior-vena-cava':filter(read('FJ3441'),c=>c[1]>BOTTOM-.35),
};

const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);await MeshoptEncoder.ready;io.registerDependencies({'meshopt.encoder':MeshoptEncoder});
const doc=new Document().setLogger(new Logger(Logger.Verbosity.WARN)),buffer=doc.createBuffer(),scene=doc.createScene('heart');
let tris=0;
for(const [name,g] of Object.entries(groups)){
 if(!g.idx.length)throw new Error('empty group '+name);tris+=g.idx.length/3;
 const acc=(type,array,norm=false)=>doc.createAccessor().setType(type).setArray(array).setNormalized(norm).setBuffer(buffer);
 scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(doc.createPrimitive().setAttribute('POSITION',acc('VEC3',g.pos)).setAttribute('NORMAL',acc('VEC3',g.nor,true)).setIndices(acc('SCALAR',g.idx)))));
}
await doc.transform(reorder({encoder:MeshoptEncoder,target:'size'}),quantize({pattern:/^(POSITION|NORMAL)$/,quantizePosition:14,quantizeNormal:10}));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
const OUT=at('public/atlas/male/rooms/');fs.mkdirSync(OUT,{recursive:true});
const glb=await io.writeBinary(doc);fs.writeFileSync(new URL('heart.glb',OUT),glb);

const r3=v=>v.map(x=>+x.toFixed(4));
const box=g=>{const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(let i=0;i<g.pos.length;i++){a[i%3]=Math.min(a[i%3],g.pos[i]);b[i%3]=Math.max(b[i%3],g.pos[i]);}return [r3(a),r3(b)];};
// Farthest left-ventricle cavity point from the mitral valve = the apex, for the beat's long axis.
const mitral=mean(groups['mitral-valve']);let apex=mitral,far=0;
for(let i=0;i<cav.lv.pos.length;i+=3){const p=[...cav.lv.pos.subarray(i,i+3)],d=Math.hypot(...p.map((v,k)=>v-mitral[k]));if(d>far){far=d;apex=p;}}
// ---------- landmarks ----------
const V={sub:(a,b)=>a.map((v,i)=>v-b[i]),add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),len:a=>Math.hypot(...a),mix:(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const l=Math.hypot(...a);return a.map(v=>v/l);}};
const verts=g=>Array.from({length:g.pos.length/3},(_,i)=>[g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]]);
/** Middle of the opening between two chambers: the vertices of each nearest to the other. */
const opening=(a,b)=>{const pick=(x,y)=>verts(x).map(p=>[nearest(y,p),p]).sort((m,n)=>m[0]-n[0]).slice(0,40).map(m=>m[1]);const all=[...pick(a,b),...pick(b,a)];return all.reduce((m,p)=>V.add(m,p),[0,0,0]).map(v=>v/all.length);};
const annulus={tricuspid:opening(cav.ra,cav.rv),mitral:opening(cav.la,cav.lv)};
// ---------- electrical system (original, schematic: placed on this heart's own landmarks) ----------
const snap=(g,p)=>{let d=1e9,q=p;for(const v of verts(g)){const e=V.len(V.sub(v,p));if(e<d){d=e;q=v;}}return q;};
const lvc=mean(cav.lv),rvc=mean(cav.rv),rac=mean(cav.ra),lac=mean(cav.la);
const base=V.mix(annulus.tricuspid,annulus.mitral,.5),ax=V.norm(V.sub(apex,base)),L=V.len(V.sub(apex,base));
const svc=box(groups['superior-vena-cava']);
const sa=snap(cav.ra,[svc[0][0],svc[0][1]-.02,(svc[0][2]+svc[1][2])/2]);
const av=V.add(V.mix(annulus.tricuspid,annulus.mitral,.42),ax,-.02);
const line=(a,b,g,n=8,out=0)=>Array.from({length:n+1},(_,i)=>{const p=V.mix(a,b,i/n);if(!g||i===0||i===n)return p;const q=snap(g,p),c=mean(g);return V.add(q,V.norm(V.sub(q,c)),out);});
const his=V.add(av,ax,L*.14);
const septum=(g,o,t)=>snap(g,V.add(V.mix(base,o,.25),ax,L*t));
const lb=[his,septum(cav.lv,rvc,.35),septum(cav.lv,rvc,.6),septum(cav.lv,rvc,.85),apex];
const rvApex=verts(cav.rv).reduce((m,p)=>V.dot(V.sub(p,base),ax)>V.dot(V.sub(m,base),ax)?p:m);
const rb=[his,septum(cav.rv,lvc,.35),septum(cav.rv,lvc,.55),septum(cav.rv,lvc,.75),rvApex];
// Purkinje fibres climb from the apex back up the inside of each ventricle, in fans around the long axis.
const u0=V.norm(V.cross(ax,[0,1,0])),w0=V.cross(ax,u0);
const fan=(g,tip,n)=>Array.from({length:n},(_,k)=>{
 const a=k/n*Math.PI*2,dir=V.add(u0.map(v=>v*Math.cos(a)),w0,Math.sin(a)),c=mean(g),pts=[tip];
 for(const t of [.82,.66,.5,.34]){const on=V.add(base,ax,L*t),mid=V.add(on,V.sub(c,V.add(base,ax,V.dot(V.sub(c,base),ax))));pts.push(snap(g,V.add(mid,dir,.32)));}
 return pts;
});
const wiring={sa:r3(sa),av:r3(av),
 atria:[line(sa,av,cav.ra),line(sa,V.add(rac,[-.1,-.35,.05]),cav.ra),line(sa,V.add(rac,[0,.05,.35]),cav.ra),line(sa,snap(cav.la,V.add(lac,[.3,.15,.05])),cav.la)].map(l=>l.map(r3)),
 his:[av,his].map(r3),bundles:[lb,rb].map(l=>l.map(r3)),purkinje:[...fan(cav.lv,apex,7),...fan(cav.rv,rvApex,6)].map(l=>l.map(r3))};
const json={annulus:{tricuspid:r3(annulus.tricuspid),mitral:r3(annulus.mitral)},wiring,source:'BodyParts3D 4.0',scale:SCALE,center:r3(C),triangles:tris,apex:r3(apex),
 cavities:Object.fromEntries(Object.entries(cav).map(([k,g])=>[k,{center:r3(mean(g)),box:box(g)}])),
 groups:Object.fromEntries(Object.entries(groups).map(([k,g])=>[k,{center:r3(mean(g)),box:box(g),triangles:g.idx.length/3}]))};
fs.writeFileSync(new URL('heart.json',OUT),JSON.stringify(json));
console.log(`heart room: ${Object.keys(groups).length} groups, ${tris} triangles, ${(glb.length/1e6).toFixed(2)} MB`);
