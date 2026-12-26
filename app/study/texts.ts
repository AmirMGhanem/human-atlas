import type {Language} from '../languages';

// The daily facts and the longer texts about structures and ready-made sets (scripts/texts.mjs →
// atlas/<body>/facts.json and about.json, translations beside them in i18n/). Loaded once the body is on screen. What a
// language doesn't have yet is said in English and marked, so it can be shown, and read aloud, as English.

/** A text, and whether it is English standing in for a missing translation. */
export interface Said {text:string;en:boolean}
export interface Fact {id:string;title:Said;text:Said;/** Concept id. */concept:string;sources:string[]}
export interface StructureText {about:Said;remember:Said;know?:Said;sources:string[]}
export interface SetIntro {intro:Said;sources:string[]}

export interface RawFact {id:string;title:string;text:string;concept:string;sources:string[]}
export interface RawAbout {structures:Record<string,{about:string;remember:string;know?:string;sources:string[]}>;sets:Record<string,{intro:string;sources:string[]}>}
export type FactPack=Record<string,{title?:string;text?:string}>;
export interface AboutPack {structures?:Record<string,{about?:string;remember?:string;know?:string}>;sets?:Record<string,{intro?:string}>}
/** English and, for any other language, what is translated (null in English). */
export interface About {en:RawAbout;own:AboutPack|null}

const say=(en:string,own:string|undefined,english:boolean):Said=>own&&!english?{text:own,en:false}:{text:en,en:!english};

/** `own` null: the app is in English. */
export const localFacts=(en:readonly RawFact[],own:FactPack|null):Fact[]=>en.map(f=>({...f,title:say(f.title,own?.[f.id]?.title,!own),text:say(f.text,own?.[f.id]?.text,!own)}));

const sideless=(name:string)=>name.toLowerCase().replace(/\b(left|right) /g,'').trim();
/** What is written about a structure: its own text, or the one both sides share. */
export function textOf(about:About|null,name:string):StructureText|null{
 if(!about)return null;
 const {en,own}=about,key=[name.toLowerCase(),sideless(name)].find(k=>Object.hasOwn(en.structures,k));if(!key)return null;
 const s=en.structures[key],t=own?.structures?.[key];
 return {about:say(s.about,t?.about,!own),remember:say(s.remember,t?.remember,!own),...(s.know?{know:say(s.know,t?.know,!own)}:{}),sources:s.sources};
}
export function introOf(about:About|null,set:string|undefined):SetIntro|null{
 if(!about||!set||!Object.hasOwn(about.en.sets,set))return null;
 const s=about.en.sets[set];
 return {intro:say(s.intro,about.own?.sets?.[set]?.intro,!about.own),sources:s.sources};
}

/** Attributes for an element showing the text: English inside another language says so, and reads left to right. */
export const saidIn=(s:Said)=>s.en?{lang:'en',dir:'ltr' as const}:{};

/** A source as a short name and, when it is an address, a link. */
export function sourceOf(s:string):{name:string;url:string|null}{
 if(!/^https:\/\//.test(s))return {name:s,url:null};
 const u=new URL(s),host=u.hostname.replace(/^www\./,'');
 if(host.endsWith('wikipedia.org')){
  const page=u.pathname.split('/').pop()??'';let title=page;try{title=decodeURIComponent(page);}catch{/* shown as it is */}
  return {name:`Wikipedia: ${title.replace(/_/g,' ')}`,url:s};
 }
 if(host==='openstax.org')return {name:'OpenStax',url:s};
 if(host.endsWith('ncbi.nlm.nih.gov'))return {name:u.pathname.startsWith('/books')?'NCBI Bookshelf':'PubMed',url:s};
 return {name:host,url:s};
}

// ---------- one fact a day ----------
const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
/** Day `day`'s fact (a local day number, see leitner.ts): the same for everyone in every language, since it only depends
 *  on the English list. Every fact comes once before any comes again, in steps so neighbours in the list are weeks apart. */
export function factOf<T>(facts:readonly T[],day:number):T|null{
 const n=facts.length;if(!n)return null;
 let step=Math.max(1,Math.round(n*.382));while(gcd(step,n)!==1)step++;
 return facts[((day*step)%n+n)%n];
}
/** The start of a fact for a notification: whole words, and an ellipsis when something was left out. */
export function opening(text:string,max=140):string{
 const all=[...text.trim()];if(all.length<=max)return all.join('');
 const cut=all.slice(0,max-1).join(''),space=cut.lastIndexOf(' ');
 return `${(space>max*.6?cut.slice(0,space):cut).replace(/[\s,;:–—-]+$/,'')}…`;
}

// ---------- loading ----------
const cache=new Map<string,Promise<unknown>>();
function once<T>(file:string):Promise<T>{
 let p=cache.get(file);
 if(!p){
  p=fetch(`atlas/${file}`).then(r=>{if(!r.ok)throw new Error(`${file}: ${r.status}`);return r.json();});
  p.catch(()=>cache.delete(file));cache.set(file,p);
 }
 return p as Promise<T>;
}
const pack=<T extends object>(body:string,lang:Language,kind:string):Promise<T|null>=>lang==='en'?Promise.resolve(null):once<T>(`${body}/i18n/${lang}.${kind}.json`).catch(()=>({} as T));

export async function loadFacts(body:string,lang:Language):Promise<Fact[]>{
 const [en,own]=await Promise.all([once<RawFact[]>(`${body}/facts.json`),pack<FactPack>(body,lang,'facts')]);
 return localFacts(en,own);
}
export async function loadAbout(body:string,lang:Language):Promise<About>{
 const [en,own]=await Promise.all([once<RawAbout>(`${body}/about.json`),pack<AboutPack>(body,lang,'about')]);
 return {en,own};
}
