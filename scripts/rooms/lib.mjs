// Shared by the organ-room model builders: read parts from the committed meshes, regroup them into tappable parts, and
// write one compact .glb (one named mesh per part) plus a .json with each part's centre and box.
import fs from 'node:fs';
import {Document,Logger,NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {quantize,reorder} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';

const root=new URL('../../',import.meta.url),at=p=>new URL(p,root);
/** Opens a committed mesh set ('hra' = Visible Human female, 'bp3d' = BodyParts3D male). Positions are metres, y up, z front. */
export function source(set){
 const m=JSON.parse(fs.readFileSync(at(`data/${set}/mesh/manifest.json`),'utf8')),chunks=new Map();
 const chunk=i=>{if(!chunks.has(i))chunks.set(i,fs.readFileSync(at(`data/${set}/mesh/`+m.chunks[i].url.split('/').pop())));return chunks.get(i);};
 const byId=new Map(m.parts.map(p=>[p.id,p]));
 return {parts:m.parts,ids:re=>m.parts.filter(p=>re.test(p.id)).map(p=>p.id),named:re=>m.parts.filter(p=>re.test(p.name)).map(p=>p.id),
  bounds(ids){const b=ids.map(i=>byId.get(i).bounds);return [0,1].map(k=>[0,1,2].map(i=>Math[k?'max':'min'](...b.map(x=>x[k][i]))));},
  /** Geometry of one part moved to room space: (p-center)*scale. */
  read(id,center=[0,0,0],scale=1){
   const p=byId.get(id);if(!p)throw new Error('missing part '+id);const b=chunk(p.chunk),o=b.byteOffset;
   const pos=new Float32Array(b.buffer.slice(o+p.positions,o+p.positions+p.vertexCount*12)),nor=new Int16Array(b.buffer.slice(o+p.normals,o+p.normals+p.vertexCount*6)),idx=new Uint32Array(b.buffer.slice(o+p.indices,o+p.indices+p.indexCount*4));
   for(let i=0;i<pos.length;i++)pos[i]=(pos[i]-center[i%3])*scale;return {pos,nor,idx};}};
}
/** Keeps triangles whose centroid passes `keep([x,y,z])`. */
export function filter(g,keep){
 const map=new Map(),pos=[],nor=[],idx=[];
 for(let t=0;t<g.idx.length;t+=3){
  const v=[g.idx[t],g.idx[t+1],g.idx[t+2]];if(!keep([0,1,2].map(i=>(g.pos[v[0]*3+i]+g.pos[v[1]*3+i]+g.pos[v[2]*3+i])/3)))continue;
  for(const a of v){let n=map.get(a);if(n===undefined){n=map.size;map.set(a,n);for(let i=0;i<3;i++){pos.push(g.pos[a*3+i]);nor.push(g.nor[a*3+i]);}}idx.push(n);}}
 return {pos:Float32Array.from(pos),nor:Int16Array.from(nor),idx:Uint32Array.from(idx)};
}
export function merge(list){
 const n=list.reduce((s,g)=>s+g.pos.length,0),m=list.reduce((s,g)=>s+g.idx.length,0),out={pos:new Float32Array(n),nor:new Int16Array(n),idx:new Uint32Array(m)};
 let v=0,x=0;for(const g of list){out.pos.set(g.pos,v);out.nor.set(g.nor,v);for(let i=0;i<g.idx.length;i++)out.idx[x+i]=g.idx[i]+v/3;v+=g.pos.length;x+=g.idx.length;}return out;
}
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],mix=(a,b,t)=>add(a,add(b,a,-1),t);
/** One step of Loop subdivision on welded vertices: rounder outlines, same shape. */
export function round(g){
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
/** Smooth normals from scratch (for generated or simplified geometry). */
export function withNormals(pos,idx){
 const n=new Float32Array(pos.length),nor=new Int16Array(pos.length);
 for(let t=0;t<idx.length;t+=3){const [a,b,c]=[idx[t]*3,idx[t+1]*3,idx[t+2]*3],u=[0,1,2].map(i=>pos[b+i]-pos[a+i]),w=[0,1,2].map(i=>pos[c+i]-pos[a+i]);
  const x=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];for(const k of [a,b,c])for(let i=0;i<3;i++)n[k+i]+=x[i];}
 for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;for(let k=0;k<3;k++)nor[i+k]=Math.round(n[i+k]/l*32767);}
 return {pos,nor,idx};
}
/** Fewer triangles; `error` is relative to the part's size. */
export async function simplify(g,ratio,error=.005){await MeshoptSimplifier.ready;const [idx]=MeshoptSimplifier.simplify(g.idx,g.pos,3,Math.floor(g.idx.length*ratio/3)*3,error);return filter({...g,idx},()=>true);}
export const mean=g=>{const c=[0,0,0];for(let i=0;i<g.pos.length;i++)c[i%3]+=g.pos[i];return c.map(v=>v/(g.pos.length/3));};
export const r4=v=>v.map(x=>+x.toFixed(4));
export const boxOf=g=>{const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(let i=0;i<g.pos.length;i++){a[i%3]=Math.min(a[i%3],g.pos[i]);b[i%3]=Math.max(b[i%3],g.pos[i]);}return [r4(a),r4(b)];};

export async function write(name,groups,extra={}){
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);await MeshoptEncoder.ready;io.registerDependencies({'meshopt.encoder':MeshoptEncoder});
 const doc=new Document().setLogger(new Logger(Logger.Verbosity.WARN)),buffer=doc.createBuffer(),scene=doc.createScene(name);let tris=0;
 for(const [id,g] of Object.entries(groups)){
  if(!g.idx.length)throw new Error(`empty part ${name}/${id}`);if(!g.pos.every(Number.isFinite))throw new Error(`invalid point in ${name}/${id}`);tris+=g.idx.length/3;
  const acc=(type,array,norm=false)=>doc.createAccessor().setType(type).setArray(array).setNormalized(norm).setBuffer(buffer);
  const prim=doc.createPrimitive().setAttribute('POSITION',acc('VEC3',g.pos)).setAttribute('NORMAL',acc('VEC3',g.nor,true)).setIndices(acc('SCALAR',g.idx));
  // For models that bend: which joints a point follows, how far (0-1), and two numbers about its muscle (body.mjs).
  if(g.j)prim.setAttribute('_J',acc('VEC4',g.j)).setAttribute('_M',acc('VEC2',Uint16Array.from(g.m,v=>Math.round(Math.min(1,Math.max(0,v))*65535)),true));
  if(g.w)prim.setAttribute('_W',acc('VEC4',Uint16Array.from(g.w,v=>Math.round(Math.min(1,Math.max(0,v))*65535)),true));
  scene.addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(prim)));}
 await doc.transform(reorder({encoder:MeshoptEncoder,target:'size'}),quantize({pattern:/^(POSITION|NORMAL)$/,quantizePosition:14,quantizeNormal:10}));
 doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
 const OUT=at('public/atlas/male/rooms/');fs.mkdirSync(OUT,{recursive:true});
 const glb=await io.writeBinary(doc);fs.writeFileSync(new URL(name+'.glb',OUT),glb);
 fs.writeFileSync(new URL(name+'.json',OUT),JSON.stringify({...extra,triangles:tris,groups:Object.fromEntries(Object.entries(groups).map(([k,g])=>[k,{center:r4(mean(g)),box:boxOf(g),triangles:g.idx.length/3}]))}));
 console.log(`${name} room: ${Object.keys(groups).length} parts, ${tris} triangles, ${(glb.length/1e6).toFixed(2)} MB`);
}
