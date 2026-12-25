// Questions for live rooms ("Play together"), for the room server in the website repo (worker-rooms/pool.json).
//   node scripts/build-live-pool.mjs ../body-explorer-website/worker-rooms/pool.json
// The server picks the questions, so it needs what the app knows: which structures can be asked, how hard they are, which
// parts count as a right tap, and wrong options. Friends may play in different languages, so options of one question never
// read the same in any of the 12. Run again whenever the atlas, study.json or a language pack changes, and deploy the server.
import fs from 'node:fs';import path from 'node:path';import {createServer} from 'vite';
const root=path.dirname(import.meta.dirname),out=path.resolve(process.argv[2]??'live-pool.json'),A=path.join(root,'public/atlas/male');
const vite=await createServer({root,configFile:false,server:{middlewareMode:true},appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true}});
const load=p=>vite.ssrLoadModule(p),json=f=>JSON.parse(fs.readFileSync(path.join(A,f),'utf8'));
const G=await load('/app/study/game.ts'),E=await load('/app/play/engine.ts'),{displayName}=await load('/app/atlas-index.ts'),{LANGUAGES}=await load('/app/languages.ts');
const atlas=json('atlas.json'),study=json('study.json'),byId=new Map(atlas.concepts.map(c=>[c.id,c])),byName=new Map(atlas.concepts.map(c=>[c.name.toLowerCase(),c.id]));
const packs=LANGUAGES.filter(l=>l.code!=='en').map(l=>new Map(Object.entries(json(`i18n/${l.code}.json`).names)));
const nameOf=id=>byId.get(id).name,labels=id=>[displayName(nameOf(id)),...packs.map(m=>m.get(id)??displayName(nameOf(id)))].map(s=>s.trim().toLowerCase());
const center=id=>{const p=[0,0,0],ps=byId.get(id).parts;for(const i of ps){const b=atlas.parts[i].bounds;for(let a=0;a<3;a++)p[a]+=(b[0][a]+b[1][a])/2/ps.length;}return p;};
const world={name:nameOf,label:id=>labels(id)[0],mirror:id=>byName.get(nameOf(id).toLowerCase().replace(/\b(left|right)\b/g,m=>m==='left'?'right':'left')),pos:center,
 overlap:(a,b)=>byId.get(a).parts.some(i=>byId.get(b).parts.includes(i))};
const findable=new Map(study.findable.map(([id,scene,seen])=>[id,{id,scene,seen}])),pool=study.pool.map(id=>findable.get(id)).filter(Boolean);
const topics=E.TOPICS.filter(t=>t!=='all'),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const family=s=>s==='heart'?'organs':s==='veins'?'arteries':s;
function wrongs(t){ // nearest of the same kind and side first, readable apart in every language
 const side=/\bleft\b/i.test(nameOf(t.id))?'left':/\bright\b/i.test(nameOf(t.id))?'right':null,at=center(t.id),taken=[labels(t.id)],seen=new Set([G.sideless(nameOf(t.id))]),out=[];
 const near=pool.filter(f=>family(f.scene)===family(t.scene)).map(f=>{const s=/\bleft\b/i.test(nameOf(f.id))?'left':/\bright\b/i.test(nameOf(f.id))?'right':null;const id=side&&s&&s!==side?world.mirror(f.id)??f.id:f.id;return {id,d:dist(at,center(id))};}).sort((a,b)=>a.d-b.d);
 for(const {id} of near){const k=G.sideless(nameOf(id)),l=labels(id);
  if(seen.has(k)||world.overlap(id,t.id)||taken.some(o=>o.some((x,i)=>x===l[i])))continue;
  seen.add(k);taken.push(l);out.push(id);if(out.length>=9)break;}
 return out;
}
const items=pool.map(f=>({i:f.id,k:G.sideless(nameOf(f.id)),t:topics.findIndex(t=>E.inTopic(t,f)),l:['easy','medium','hard'].indexOf(G.level(f.seen)),p:byId.get(f.id).parts,w:wrongs(f)})).sort((a,b)=>a.i<b.i?-1:1);
const few=items.filter(x=>x.w.length<3);
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify({parts:atlas.parts.length,topics,items}));
console.log(items.length,'structures,',new Set(items.map(x=>x.k)).size,'different;',few.length,'only as "find":',few.map(x=>x.k).join(', '),'| no topic:',items.filter(x=>x.t<0).length,'|',Math.round(fs.statSync(out).size/1024),'KB');
await vite.close();
