// Builds public/atlas/male/study.json: the ready-made study sets and the "Find it" game data.
//   data/study/ready-sets.json  curated sets (names in every UI language)
//   data/facts, data/about     the daily facts and the longer texts (rules in texts.mjs) → facts.json and about.json
//   data/study/findable.json    how visible each structure is in the game (scripts/measure-findable.mjs, run by hand)
// The game's question pool is the structures students are actually taught: every ready-made set item and every
// muscle with a card (each side), as long as it can be seen and tapped. Obscure FMA nodes ("lateral branch of …")
// are findable too but never asked unprompted.
import fs from 'node:fs';
import {checkAbout,checkFacts,notWritten,readTexts,reportMissing} from './texts.mjs';

const root=new URL('../',import.meta.url),at=p=>new URL(p,root);
const read=p=>JSON.parse(fs.readFileSync(at(p),'utf8'));
const atlas=read('public/atlas/male/atlas.json');
const cards=read('public/atlas/male/cards.json');
const sets=read('data/study/ready-sets.json');
const findable=read('data/study/findable.json');
// STUDY_LANGS=en lets a dev build run before every translation is in; release builds check them all.
const LANGS=process.env.STUDY_LANGS?.split(',')??read('data/i18n/languages.json').map(l=>l.code);

const errors=[],warn=[];
const byId=new Map(atlas.concepts.map(c=>[c.id,c]));
if(findable.atlasParts!==atlas.parts.length)errors.push(`findable.json was measured on an atlas with ${findable.atlasParts} parts; this one has ${atlas.parts.length}. Re-run scripts/measure-findable.mjs.`);
const seen=new Map(findable.items.map(f=>[f.id,f]));
for(const f of findable.items)if(!byId.has(f.id))errors.push(`findable: unknown concept ${f.id}`);

// ---------- ready-made sets ----------
const ids=new Set();
const CATEGORIES=['upper-limb','lower-limb','head-neck','trunk','organs','vessels-nerves'];
for(const s of sets){
 if(ids.has(s.id))errors.push(`set ${s.id}: duplicate id`);ids.add(s.id);
 if(!CATEGORIES.includes(s.category))errors.push(`set ${s.id}: unknown category ${s.category}`);
 for(const L of LANGS){
  if(!s.name?.[L])errors.push(`set ${s.id}: no ${L} name`);
  if(!s.description?.[L])errors.push(`set ${s.id}: no ${L} description`);
  if((s.name?.[L]??'').length>40)errors.push(`set ${s.id}: ${L} name over 40 characters`);
  if((s.description?.[L]??'').length>120)errors.push(`set ${s.id}: ${L} description over 120 characters`);
 }
 if(s.items.length<4||s.items.length>30)errors.push(`set ${s.id}: ${s.items.length} items`);
 if(new Set(s.items).size!==s.items.length)errors.push(`set ${s.id}: duplicate items`);
 for(const i of s.items){
  const c=byId.get(i);
  if(!c){errors.push(`set ${s.id}: unknown concept ${i}`);continue;}
  if(c.parts.some(p=>atlas.parts[p].intimate))errors.push(`set ${s.id}: ${c.name} is intimate anatomy`);
 }
}

// ---------- the game's question pool ----------
const pool=new Set();
for(const s of sets)for(const i of s.items)if(seen.has(i))pool.add(i);
const partsKey=ps=>[...ps].sort((a,b)=>a-b).join(',');
const byParts=new Map(atlas.concepts.map(c=>[partsKey(c.parts),c.id]));
let cardSides=0;
for(const c of cards.cards)for(const sd of c.sides){
 const id=byParts.get(partsKey(sd.parts));if(!id)continue;cardSides++;
 if(seen.has(id))pool.add(id);
}
// Regions with names nobody is taught aren't fair questions.
for(const c of atlas.concepts)if(/chest wall$/.test(c.name))pool.delete(c.id);
const level=s=>s>=8000?'easy':s>=1500?'medium':'hard'; // same as app/study/game.ts
const levels={easy:0,medium:0,hard:0};for(const i of pool)if(seen.get(i).seen>=400)levels[level(seen.get(i).seen)]++;
if(levels.easy<10||levels.medium<10||levels.hard<5)errors.push(`pool too thin for the daily mix: ${JSON.stringify(levels)}`);

// ---------- daily facts and longer texts ----------
const texts=readTexts(root),facts=checkFacts(texts.facts,atlas,errors),about=checkAbout(texts.areas,atlas,sets,errors);

if(errors.length){console.error(errors.join('\n'));process.exit(1);}
const out={version:1,
 sets:sets.map(s=>({id:s.id,category:s.category,name:s.name,description:s.description,items:s.items})),
 findable:findable.items.map(f=>[f.id,f.scene,f.seen]),
 pool:[...pool].sort()};
fs.writeFileSync(at('public/atlas/male/study.json'),JSON.stringify(out));
fs.writeFileSync(at('public/atlas/male/facts.json'),JSON.stringify(facts));
fs.writeFileSync(at('public/atlas/male/about.json'),JSON.stringify(about));
reportMissing('English texts',[...(facts.length?[]:['daily facts']),...notWritten(about,texts.wanted)]);
console.log(JSON.stringify({facts:facts.length,texts:Object.keys(about.structures).length,intros:Object.keys(about.sets).length,sets:sets.length,setItems:sets.reduce((n,s)=>n+s.items.length,0),findable:findable.items.length,pool:pool.size,poolLevels:levels,cardSides,warnings:warn.length}));
