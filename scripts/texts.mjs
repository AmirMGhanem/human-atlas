// The app's longer texts: the daily facts (data/facts/facts.json) and what each structure and ready-made set is about
// (data/about/<area>.json). build-study.mjs checks and writes the English, build-i18n.mjs the translations
// (data/facts/i18n/<lang>.json, data/about/i18n/<lang>.json: same keys, no sources). A text that isn't translated yet
// shows in English, marked as English, so a translation may be missing; an unknown key never is.
import fs from 'node:fs';

/** Structures share one text for both sides: the concept's name in lower case without "left " and "right ". */
export const aboutKey=name=>name.toLowerCase().replace(/\b(left|right) /g,'').trim();
export const FACT_FIELDS=['title','text'],ABOUT_FIELDS=['about','remember','know'];

const full=v=>typeof v==='string'&&!!v.trim();
const sourced=v=>Array.isArray(v)&&v.length>0&&v.every(full);
const readIf=url=>fs.existsSync(url)?JSON.parse(fs.readFileSync(url,'utf8')):null;

/** The facts, with their concept's name replaced by its id. `errors` collects what makes the build fail. */
export function checkFacts(facts,atlas,errors){
 const byName=new Map(atlas.concepts.map(c=>[c.name.toLowerCase(),c])),ids=new Set();
 return facts.map((f,i)=>{
  const at=`fact ${f.id??`number ${i+1}`}`;
  if(!full(f.id))errors.push(`${at}: no id`);else if(ids.has(f.id))errors.push(`${at}: duplicate id`);ids.add(f.id);
  for(const k of FACT_FIELDS)if(!full(f[k]))errors.push(`${at}: no ${k}`);
  if(!sourced(f.sources))errors.push(`${at}: no sources`);
  const c=byName.get(String(f.concept??'').toLowerCase());
  if(!c)errors.push(`${at}: the model has no "${f.concept}"`);
  else if(c.parts.every(p=>atlas.parts[p].intimate==='hide'))errors.push(`${at}: ${c.name} is hidden unless intimate anatomy is shown`);
  return {id:f.id,title:f.title?.trim(),text:f.text?.trim(),concept:c?.id,sources:f.sources};
 });
}

/** All areas in one: {structures,sets}. */
export function checkAbout(areas,atlas,sets,errors){
 const keys=new Set(atlas.concepts.flatMap(c=>[c.name.toLowerCase(),aboutKey(c.name)])),setIds=new Set(sets.map(s=>s.id));
 const out={structures:{},sets:{}};
 for(const [area,d] of Object.entries(areas)){
  for(const [key,s] of Object.entries(d.structures??{})){
   const at=`about/${area}: ${key}`;
   if(!keys.has(key))errors.push(`${at}: not a structure in the model`);
   for(const k of ['about','remember'])if(!full(s[k]))errors.push(`${at}: no ${k}`);
   if(s.know!==undefined&&!full(s.know))errors.push(`${at}: empty know`);
   if(!sourced(s.sources))errors.push(`${at}: no sources`);
   if(!out.structures[key])out.structures[key]=s;
   else if(JSON.stringify(out.structures[key])!==JSON.stringify(s))errors.push(`${at}: written twice, differently`);
  }
  for(const [id,s] of Object.entries(d.sets??{})){
   const at=`about/${area}: set ${id}`;
   if(!setIds.has(id))errors.push(`${at}: no such set`);
   if(!full(s.intro))errors.push(`${at}: no intro`);
   if(!sourced(s.sources))errors.push(`${at}: no sources`);
   if(out.sets[id])errors.push(`${at}: written twice`);
   out.sets[id]=s;
  }
 }
 return out;
}

/** What data/about/wanted.json asks for and nobody has written yet. */
export function notWritten(about,wanted){
 const out=[];
 for(const sets of Object.values(wanted))for(const [id,keys] of Object.entries(sets)){
  if(!about.sets[id])out.push(`set ${id}`);
  for(const k of keys)if(!about.structures[k])out.push(k);
 }
 return [...new Set(out)];
}

/** One language's pack, holding only what is translated, and the list of what isn't. */
export function translated(english,own,lang,errors){
 const missing=[],facts={},structures={},sets={};
 const take=(from,to,key,fields,en,label)=>{
  const t=from?.[key];
  for(const f of fields){
   if(!full(en[f]))continue;
   if(full(t?.[f]))(to[key]??={})[f]=t[f].trim();else missing.push(`${label} ${key}: ${f}`);
  }
 };
 const known=(from,has,label)=>{for(const k of Object.keys(from??{}))if(!has(k))errors.push(`${lang}: ${label} ${k} is not in the English`);};
 // Facts may be written like the English, as a list with ids, or by id.
 const ownFacts=Array.isArray(own.facts)?Object.fromEntries(own.facts.map(f=>[f.id,f])):own.facts;
 const ids=new Set(english.facts.map(f=>f.id));
 known(ownFacts,k=>ids.has(k),'fact');known(own.about?.structures,k=>k in english.about.structures,'text');known(own.about?.sets,k=>k in english.about.sets,'set');
 for(const f of english.facts)take(ownFacts,facts,f.id,FACT_FIELDS,f,'fact');
 for(const [k,s] of Object.entries(english.about.structures))take(own.about?.structures,structures,k,ABOUT_FIELDS,s,'text');
 for(const [k,s] of Object.entries(english.about.sets))take(own.about?.sets,sets,k,['intro'],s,'set');
 return {pack:{facts,about:{structures,sets}},missing};
}

/** English sources as committed. TEXTS_DIR points at other ones (small samples while the real ones are written). */
export function readTexts(root){
 const base=process.env.TEXTS_DIR?new URL(`file://${process.env.TEXTS_DIR.replace(/\/?$/,'/')}`):new URL('data/',root);
 const wanted=readIf(new URL('data/about/wanted.json',root))??{},areas={};
 for(const a of Object.keys(wanted)){const d=readIf(new URL(`about/${a}.json`,base));if(d)areas[a]=d;}
 return {facts:readIf(new URL('facts/facts.json',base))??[],areas,wanted,
  own:lang=>({facts:readIf(new URL(`facts/i18n/${lang}.json`,base)),about:readIf(new URL(`about/i18n/${lang}.json`,base))})};
}

/** Says what is missing: a line, or everything in a release build (CAP_RELEASE=1 or TEXTS_STRICT=1). With TEXTS_STRICT=1
 *  a missing text also fails the build. */
export function reportMissing(what,list){
 if(!list.length)return;
 const strict=process.env.TEXTS_STRICT==='1',all=strict||process.env.CAP_RELEASE==='1';
 console.warn(`${strict?'ERROR':'warning'}: ${what}: ${list.length} missing${all?'\n  '+list.join('\n  '):` (e.g. ${list.slice(0,3).join(' · ')}; all of them with TEXTS_STRICT=1)`}`);
 if(strict)process.exitCode=1;
}
