// Builds the muscle cards the app shows: data/muscles/cards.json (authored facts) + the built atlas + the source meshes
//   → public/atlas/male/cards.json
// For each muscle and side it also finds where the muscle actually touches its origin and insertion bones (muscle
// vertices within a few millimetres of the bone surface) and stores one pin per attachment, so the app can mark them.
// Fails the build on any card that names a structure the model doesn't have, misses a required fact, or runs too long.
// Only cards whose review status is "verified" ship; CARDS_ALL=1 includes the rest (development only).
//   node scripts/build-cards.mjs
import fs from 'node:fs';

const root=new URL('../',import.meta.url),at=p=>new URL(p,root);
const read=p=>JSON.parse(fs.readFileSync(at(p),'utf8'));
const ALL=process.env.CARDS_ALL==='1';
const FACTS=['origin','insertion','nerve','action'],OPTIONAL=['artery','group'];
const LIMIT={origin:140,insertion:140,nerve:110,artery:110,action:170,group:60,name:50};

const atlas=read('public/atlas/male/atlas.json');
const source=JSON.parse(fs.readFileSync(at('data/muscles/cards.json'),'utf8'));
const manifest=read('data/bp3d/mesh/manifest.json');
const chunks=manifest.chunks.map(c=>fs.readFileSync(at('data/bp3d/mesh/'+c.url.split('/').pop())));
const srcById=new Map(manifest.parts.map(p=>[p.id,p]));

// Same grouping as the card roster: sides, heads and parts of one muscle share a card.
export const cardKey=name=>name.toLowerCase().trim().replace(/^set of /,'').replace(/^((?:[a-z-]+ ){0,3}?(?:head|part|belly|portion) of )/,'')
 .replace(/\b(right|left) /g,'').replace(/ muscle$/,'').trim();
const sideOf=name=>/\bright\b/i.test(name)?'R':/\bleft\b/i.test(name)?'L':'M';
const plain=name=>name.toLowerCase().replace(/\b(right|left) /g,'').trim();

const errors=[],warnings=[];
const fail=(key,msg)=>errors.push(`${key}: ${msg}`);

// ---------- geometry ----------
const posCache=new Map();
function positions(i){
 if(posCache.has(i))return posCache.get(i);
 const m=srcById.get(atlas.parts[i].id);if(!m)throw new Error('no source mesh for '+atlas.parts[i].id);
 const b=chunks[m.chunk],start=b.byteOffset+m.positions;
 const out=new Float32Array(b.buffer.slice(start,start+m.vertexCount*12));posCache.set(i,out);return out;
}
/** Muscle vertices within `thr` metres of any vertex of the bone. */
function contacts(muscle,bone,thr){
 const cell=thr,grid=new Map(),k=(x,y,z)=>`${x},${y},${z}`;
 for(let v=0;v<bone.length;v+=3){const key=k(Math.floor(bone[v]/cell),Math.floor(bone[v+1]/cell),Math.floor(bone[v+2]/cell));let a=grid.get(key);if(!a)grid.set(key,a=[]);a.push(v);}
 const out=[],t2=thr*thr;
 for(let v=0;v<muscle.length;v+=3){
  const x=muscle[v],y=muscle[v+1],z=muscle[v+2],cx=Math.floor(x/cell),cy=Math.floor(y/cell),cz=Math.floor(z/cell);
  let hit=false;
  for(let dx=-1;dx<=1&&!hit;dx++)for(let dy=-1;dy<=1&&!hit;dy++)for(let dz=-1;dz<=1&&!hit;dz++){
   const a=grid.get(k(cx+dx,cy+dy,cz+dz));if(!a)continue;
   for(const w of a){const ex=bone[w]-x,ey=bone[w+1]-y,ez=bone[w+2]-z;if(ex*ex+ey*ey+ez*ez<=t2){hit=true;break;}}
  }
  if(hit)out.push([x,y,z]);
 }
 return out;
}
const THRESHOLDS=[.002,.004,.007,.012,.02];
const mean=pts=>{const c=[0,0,0];for(const p of pts)for(let a=0;a<3;a++)c[a]+=p[a]/pts.length;return c;};
const d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
/** Principal axis of a point cloud (power iteration on the covariance). */
function axisOf(pos){
 const n=pos.length/3,c=[0,0,0];for(let v=0;v<pos.length;v+=3)for(let a=0;a<3;a++)c[a]+=pos[v+a]/n;
 const C=[[0,0,0],[0,0,0],[0,0,0]];
 for(let v=0;v<pos.length;v+=3)for(let a=0;a<3;a++)for(let b=0;b<3;b++)C[a][b]+=(pos[v+a]-c[a])*(pos[v+b]-c[b]);
 let x=[.3,.9,.2];for(let it=0;it<40;it++){const y=[0,1,2].map(a=>C[a][0]*x[0]+C[a][1]*x[1]+C[a][2]*x[2]);const l=Math.hypot(...y)||1;x=y.map(q=>q/l);}
 return {c,x};
}
const proj=(p,ax)=>(p[0]-ax.c[0])*ax.x[0]+(p[1]-ax.c[1])*ax.x[1]+(p[2]-ax.c[2])*ax.x[2];
/** The contact closest to the centroid, so the pin sits on the actual surface. */
const pinOf=pts=>{if(!pts.length)return null;const c=mean(pts);let best=pts[0];for(const p of pts)if(d2(p,c)<d2(best,c))best=p;return best.map(v=>+v.toFixed(4));};

// ---------- name resolution ----------
const byPlain=new Map();
atlas.parts.forEach((p,i)=>{const n=plain(p.name);let a=byPlain.get(n);if(!a)byPlain.set(n,a=[]);a.push(i);});
/** Parts named `name` in the given systems, on the muscle's side or the midline (both sides for a midline muscle). */
function resolve(name,systems,side){
 const all=(byPlain.get(name)??[]).filter(i=>systems.includes(atlas.parts[i].system));
 if(side==='M')return all;
 const same=all.filter(i=>{const s=sideOf(atlas.parts[i].name);return s===side||s==='M';});
 return same.length?same:all;
}
const BONE_SYSTEMS=['skeletal','connective','respiratory','digestive','sensory','cardiac','muscular'];

// ---------- cards ----------
const muscleParts=new Map();
atlas.parts.forEach((p,i)=>{if(p.system!=='muscular')return;const k=cardKey(p.name);let a=muscleParts.get(k);if(!a)muscleParts.set(k,a=[]);a.push(i);});

const out=[];const seen=new Set();let shipped=0,held=0,pins=0,fallbacks=0;
for(const c of source){
 const key=c.key;
 if(seen.has(key)){fail(key,'duplicate card');continue;}seen.add(key);
 const parts=muscleParts.get(key);if(!parts){fail(key,'no muscle in the model has this card key');continue;}
 for(const f of ['name',...FACTS]){for(const l of ['en','he'])if(!c[f]?.[l]?.trim())fail(key,`missing ${f}.${l}`);}
 for(const f of [...FACTS,...OPTIONAL,'name'])for(const l of ['en','he']){const s=c[f]?.[l]??'';if(s.length>LIMIT[f])fail(key,`${f}.${l} is ${s.length} characters (max ${LIMIT[f]})`);}
 for(const f of ['origin','insertion'])for(const b of c[f]?.bones??[])if(!(byPlain.get(b)??[]).some(i=>BONE_SYSTEMS.includes(atlas.parts[i].system)))fail(key,`${f} bone "${b}" is not in the model`);
 for(const [f,sys] of [['nerve','nervous'],['artery','arterial']])for(const n of c[f]?.model??[])if(!(byPlain.get(n)??[]).some(i=>atlas.parts[i].system===sys))fail(key,`${f} "${n}" is not in the model`);
 const status=c.review?.status??'pending';
 if(status!=='verified'&&!ALL){held++;continue;}

 const sides=[];
 for(const side of ['R','L','M']){
  const sp=parts.filter(i=>sideOf(atlas.parts[i].name)===side);if(!sp.length)continue;
  const mpos=Float32Array.from(sp.flatMap(i=>[...positions(i)]));
  const ax=axisOf(mpos);
  let tmin=Infinity,tmax=-Infinity;for(let v=0;v<mpos.length;v+=3){const t=proj([mpos[v],mpos[v+1],mpos[v+2]],ax);tmin=Math.min(tmin,t);tmax=Math.max(tmax,t);}
  const mid=(tmin+tmax)/2;
  const oBones=new Set((c.origin.bones??[]).flatMap(n=>resolve(n,BONE_SYSTEMS,side)));
  const iBones=new Set((c.insertion.bones??[]).flatMap(n=>resolve(n,BONE_SYSTEMS,side)));
  // Contacts per bone, at the smallest distance that finds a few (meshes are separate surfaces, not glued).
  const hits=[];
  for(const b of new Set([...oBones,...iBones])){
   const bp=positions(b);let found=[];
   for(const thr of THRESHOLDS){found=contacts(mpos,bp,thr);if(found.length>=6)break;}
   for(const p of found)hits.push({p,b,t:proj(p,ax)});
  }
  const O=hits.filter(h=>oBones.has(h.b)&&!iBones.has(h.b)),I=hits.filter(h=>iBones.has(h.b)&&!oBones.has(h.b)),S=hits.filter(h=>oBones.has(h.b)&&iBones.has(h.b));
  // A bone named for both ends (e.g. an intrinsic muscle of one bone): split its contacts at the muscle's midpoint along its axis.
  if(S.length){
   const tO=O.length?mean(O.map(h=>[h.t,0,0]))[0]:null,tI=I.length?mean(I.map(h=>[h.t,0,0]))[0]:null;
   let originHigh;// does the origin lie at the high-t end?
   if(tO!==null)originHigh=tO>mid;else if(tI!==null)originHigh=tI<mid;
   else{const hi=S.filter(h=>h.t>mid),lo=S.filter(h=>h.t<=mid);const y=a=>a.length?mean(a.map(h=>h.p))[1]:-Infinity;originHigh=y(hi)>=y(lo);
    warnings.push(`${key} ${side}: origin and insertion on the same bone; origin taken as the upper end`);}
   for(const h of S)(((h.t>mid)===originHigh)?O:I).push(h);
  }
  const end=(list,boneSet)=>{
   const pin=pinOf(list.map(h=>h.p));if(pin)pins++;else if(boneSet.size)fallbacks++;
   const touched=[...new Set(list.map(h=>h.b))];
   return {bones:(touched.length?touched:[...boneSet]).sort((a,b)=>a-b),pin};
  };
  const nerve=(c.nerve?.model??[]).flatMap(n=>resolve(n,['nervous'],side)),artery=(c.artery?.model??[]).flatMap(n=>resolve(n,['arterial'],side));
  sides.push({side,parts:sp,origin:end(O,oBones),insertion:end(I,iBones),nerve:[...new Set(nerve)],artery:[...new Set(artery)]});
 }
 const fact=f=>c[f]?.en?{en:c[f].en.trim(),he:c[f].he.trim()}:undefined;
 out.push({key,name:fact('name'),group:fact('group'),origin:fact('origin'),insertion:fact('insertion'),nerve:fact('nerve'),artery:fact('artery'),action:fact('action'),sides});
 shipped++;
}
for(const key of muscleParts.keys())if(!seen.has(key))warnings.push(`${key}: no card written`);

if(errors.length){console.error(`cards: ${errors.length} error(s)\n `+errors.join('\n '));process.exit(1);}
for(const w of warnings)console.warn('cards warning:',w);
fs.writeFileSync(at('public/atlas/male/cards.json'),JSON.stringify({version:1,cards:out}));
console.log(JSON.stringify({cards:shipped,heldForReview:held,muscles:muscleParts.size,pins,noContactFallbacks:fallbacks,bytes:fs.statSync(at('public/atlas/male/cards.json')).size}));
