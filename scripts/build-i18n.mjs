// Builds the per-language packs the app loads when the UI language isn't English:
//   public/atlas/male/i18n/<lang>.json = { names: {conceptId: name}, cards: {cardKey: {name, group, origin, …}} }
// Sources (reviewed, committed): data/i18n/names/<lang>.json and data/i18n/cards/<lang>.json. Hebrew card facts come
// from data/muscles/cards.json when there is no separate file. A missing name or fact fails the build: a language
// either ships complete or not at all.
// The daily facts and longer texts are apart, in i18n/<lang>.facts.json and <lang>.about.json: they load later, and what
// isn't translated yet is left out (the app shows the English) and listed.
import fs from 'node:fs';
import {readTexts,reportMissing,translated} from './texts.mjs';

const root=new URL('../',import.meta.url),at=p=>new URL(p,root);
const read=p=>JSON.parse(fs.readFileSync(at(p),'utf8'));
const exists=p=>fs.existsSync(at(p));
const atlas=read('public/atlas/male/atlas.json');
const cards=read('public/atlas/male/cards.json').cards;
const source=read('data/muscles/cards.json');
const langs=read('data/i18n/languages.json').map(l=>l.code).filter(l=>l!=='en');
const FIELDS=['name','group','origin','insertion','nerve','artery','action'];
const ids=atlas.concepts.filter(c=>c.id.startsWith('FMA')).map(c=>c.id);

fs.mkdirSync(at('public/atlas/male/i18n/'),{recursive:true});
const errors=[],report={},untranslated=[];
const texts=readTexts(root),english={facts:read('public/atlas/male/facts.json'),about:read('public/atlas/male/about.json')};
for(const L of langs){
 const {pack,missing:todo}=translated(english,texts.own(L),L,errors);
 fs.writeFileSync(at(`public/atlas/male/i18n/${L}.facts.json`),JSON.stringify(pack.facts));
 fs.writeFileSync(at(`public/atlas/male/i18n/${L}.about.json`),JSON.stringify(pack.about));
 untranslated.push(...todo.map(m=>`${L} ${m}`));
 const names=exists(`data/i18n/names/${L}.json`)?read(`data/i18n/names/${L}.json`):null;
 if(!names){errors.push(`${L}: no data/i18n/names/${L}.json`);continue;}
 const missing=ids.filter(i=>typeof names[i]!=='string'||!names[i].trim());
 if(missing.length)errors.push(`${L}: ${missing.length} structures without a name (e.g. ${missing.slice(0,3).join(', ')})`);
 let facts=exists(`data/i18n/cards/${L}.json`)?read(`data/i18n/cards/${L}.json`):null;
 if(!facts&&L==='he')facts=Object.fromEntries(source.map(c=>[c.key,Object.fromEntries(FIELDS.map(f=>[f,c[f]?.he]))]));
 if(!facts){errors.push(`${L}: no data/i18n/cards/${L}.json`);continue;}
 for(const c of cards)for(const f of FIELDS){
  if(f==='group'||f==='artery'){if(c[f]&&!facts[c.key]?.[f])errors.push(`${L}: card ${c.key} has no ${f}`);continue;}
  if(!facts[c.key]?.[f])errors.push(`${L}: card ${c.key} has no ${f}`);
 }
 const out={names:Object.fromEntries(ids.map(i=>[i,names[i]])),cards:Object.fromEntries(cards.map(c=>[c.key,Object.fromEntries(FIELDS.filter(f=>facts[c.key]?.[f]).map(f=>[f,facts[c.key][f]]))]))};
 const json=JSON.stringify(out);
 fs.writeFileSync(at(`public/atlas/male/i18n/${L}.json`),json);
 report[L]=Math.round(json.length/1024)+'KB';
}
if(errors.length){console.error(errors.slice(0,40).join('\n'));process.exit(1);}
reportMissing('translations of facts and texts',untranslated);
console.log(JSON.stringify(report));
