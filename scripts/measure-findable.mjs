// Measures which structures a player can actually find and tap in the "Find it" game, and how big they look.
// For each game scene (app/study/game.ts SCENE_LAYERS) the body is drawn with that scene's layers from 24 angles at
// full-body framing into a 2000×4000 id buffer (about a player's view zoomed in 4×); a structure's `seen` is its largest visible area (pixels) over the
// angles. Deep structures hidden by others in every view get 0 and are never asked.
//
// Needs a GPU browser, so it doesn't run in CI: run it after the atlas changes and commit the output.
//   npm run dev  (port 3099)  then  node scripts/measure-findable.mjs
// Writes data/study/findable.json.
import fs from 'node:fs';
import {createRequire} from 'node:module';
// puppeteer-core lives with the store-screenshot tools (app-store/src), not in the app's dependencies.
const puppeteer=createRequire(new URL('../app-store/src/package.json',import.meta.url))('puppeteer-core');

const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL_=process.env.APP_URL??'http://localhost:3099/';
const root=new URL('../',import.meta.url);
const W=2000,H=4000;

const browser=await puppeteer.launch({executablePath:CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
const page=await browser.newPage();
await page.evaluateOnNewDocument(()=>localStorage.setItem('body-explorer.settings',JSON.stringify({state:{settings:{tipsSeen:true,studySeen:true}},version:2})));
await page.setViewport({width:600,height:900,deviceScaleFactor:1});
const ready=new Promise(res=>page.on('console',m=>{if(m.text().startsWith('[ready]'))res();}));
page.on('pageerror',e=>console.error('pageerror',e.message));
await page.goto(URL_,{waitUntil:'domcontentloaded'});
await ready;
await page.evaluate(()=>window.__viewer.setLod('full'));
const gamePath=new URL('app/study/game.ts',root).pathname;

const result=await page.evaluate(async(gamePath,W,H)=>{
 const g=await import('/@fs'+gamePath);
 const v=window.__viewer,atlas=v.atlas,parts=atlas.parts;
 const playable=atlas.concepts.filter(c=>c.parts.length&&c.parts.every(i=>!parts[i].intimate))
  .map(c=>{const sys=c.parts.map(i=>parts[i].system),scene=g.sceneFor(sys);
   return {id:c.id,parts:c.parts,scene,layers:scene&&g.layersFor(scene,sys)};}).filter(c=>c.scene);
 // Questions with the same layers share renders.
 const groups=new Map();for(const c of playable){const k=JSON.stringify(Object.entries(c.layers).sort());groups.set(k,[...(groups.get(k)??[]),c]);}
 const seen=new Map();
 const views=[];for(let k=0;k<8;k++)for(const pitch of [-.35,0,.35])views.push({yaw:k*Math.PI/4,pitch});
 for(const mine of groups.values()){
  const layers=mine[0].layers,scene=mine[0].scene;
  v.setView({layer:s=>layers[s]??'off',selected:null,showIntimate:false});
  for(const view of views){
   const p=v.rig.fit(v.body,view.yaw,view.pitch);
   const ids=v.idFrame({target:[p.target.x,p.target.y,p.target.z],yaw:p.yaw,pitch:p.pitch,distance:p.distance},W,H);
   const count=new Float64Array(parts.length);
   for(const id of ids)if(id)count[id-1]++;
   for(const c of mine){let s=0;for(const i of c.parts)s+=count[i];if(s>(seen.get(c.id)?.seen??-1))seen.set(c.id,{id:c.id,scene,seen:s});}
  }
 }
 return {all:[...seen.values()],groups:groups.size,parts:parts.length,items:[...seen.values()].filter(x=>x.seen>=g.MIN_SEEN).sort((a,b)=>a.id<b.id?-1:1),measured:seen.size};
},gamePath,W,H);
await browser.close();

fs.mkdirSync(new URL('data/study/',root),{recursive:true});
if(process.env.DEBUG_OUT)fs.writeFileSync(process.env.DEBUG_OUT,JSON.stringify(result.all));
fs.writeFileSync(new URL('data/study/findable.json',root),JSON.stringify({version:1,frame:[W,H],atlasParts:result.parts,items:result.items})+'\n');
const lv=s=>s>=40000?'easy':s>=9000?'medium':'hard';
const by={};for(const i of result.items){by[i.scene]??={easy:0,medium:0,hard:0};by[i.scene][lv(i.seen)]++;}
console.log(JSON.stringify({renderGroups:result.groups,measured:result.measured,findable:result.items.length,byScene:by}));
