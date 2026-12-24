import {useCallback} from 'react';
import {useAtlas, type LayerGroupId} from './store';
import {displayName, type Explanation} from './atlas-index';
import type {SystemId} from './anatomy';
import {setText, type ReadySet} from './study/data';
import {dirOf, localeOf, type Language} from './languages';
import {EN, type Key, type Locale, type Plural} from './locales/en';
import {HE} from './locales/he';
import {ES} from './locales/es';
import {PT} from './locales/pt';
import {FR} from './locales/fr';
import {DE} from './locales/de';
import {IT} from './locales/it';
import {RU} from './locales/ru';
import {TR} from './locales/tr';
import {AR} from './locales/ar';
import {ZH} from './locales/zh';
import {JA} from './locales/ja';

// UI strings: English (locales/en.ts) is the source of truth; every other locale has the same keys (i18n.test.ts).
// Structure names and muscle-card facts are data, loaded per language (see names.ts). Latin terms, licence texts,
// credit strings and URLs are never translated.
export type {Key} from './locales/en';
export const LOCALES:Record<Language,Partial<Locale>>={en:EN,he:HE,es:ES,pt:PT,fr:FR,de:DE,it:IT,ru:RU,tr:TR,ar:AR,zh:ZH,ja:JA};

type Vars=Record<string,string|number>;
const plurals=new Map<Language,Intl.PluralRules>();
function pick(lang:Language,s:string|Plural,n:unknown):string{
 if(typeof s==='string')return s;
 let rules=plurals.get(lang);if(!rules){rules=new Intl.PluralRules(localeOf(lang));plurals.set(lang,rules);}
 const form=typeof n==='number'?rules.select(n):'other';
 return s[form]??s.other;
}
/** Numbers in placeholders get the locale's grouping (1,234 · 1.234 · 1 234) but always Western digits, which
 *  anatomy labels (C5, T12) use anyway. */
const fmt=(lang:Language,v:string|number)=>typeof v==='number'?v.toLocaleString(localeOf(lang),{numberingSystem:'latn'} as Intl.NumberFormatOptions):v;

/** Translate a key for a language, filling {name} placeholders; plural forms follow {n}. Falls back to English. */
export function translate(lang:Language,key:Key,vars?:Vars):string{
 const s=pick(lang,LOCALES[lang][key]??EN[key],vars?.n);
 const out=vars?s.replace(/\{(\w+)\}/g,(m,k:string)=>k in vars?String(fmt(lang,vars[k])):m):s;
 // "#12" inside right-to-left text would display as "12#": keep it a left-to-right unit.
 return dirOf(lang)==='rtl'?out.replace(/#\d+/g,m=>`\u2066${m}\u2069`):out;
}

/** Current UI language from the store. */
export function useLanguage():Language{
 return useAtlas(s=>s.settings.language);
}

/** t(key, vars) for the current language; re-renders with the setting. */
export function useT(){
 const lang=useLanguage();
 return useCallback((key:Key,vars?:Vars)=>translate(lang,key,vars),[lang]);
}

/** Concept display name in the current language: the language pack's term, else the English name. The synthetic
 *  hierarchy roots ('body', 'system:<id>') are named by UI strings rather than data. */
export function useConceptName(){
 const lang=useLanguage();
 const names=useAtlas(s=>s.names?.lang===lang?s.names.map:null);
 return useCallback((c:{id?:string;name:string})=>{
  if(c.id==='body')return translate(lang,'drawer.bodyRoot');
  const sys=c.id?.startsWith('system:')?c.id.slice(7) as SystemId:undefined;
  if(sys)return translate(lang,`system.${sys}` as Key);
  return (c.id&&names?.get(c.id))||displayName(c.name);
 },[lang,names]);
}

/** The language a concept's name is shown in: English while its pack has no term for it. Decides the voice (speech.ts). */
export function useNameLanguage(){
 const lang=useLanguage();
 const names=useAtlas(s=>s.names?.lang===lang?s.names.map:null);
 return useCallback((c:{id?:string}):Language=>c.id==='body'||c.id?.startsWith('system:')||(c.id&&names?.has(c.id))?lang:'en',[lang,names]);
}

/** The name of a student's set. Names the app gave itself (a ready-made set's, or the one for game misses) are stored in
 *  the language of that moment, so they are shown in the current one; names the student typed stay as they are. */
export function setLabel(lang:Language,name:string,ready:readonly Pick<ReadySet,'name'>[]=[]):string{
 const own=ready.find(r=>Object.values(r.name).includes(name));
 return own?setText(own.name,lang):isMissesSet(name)?translate(lang,'play.missesSet'):name;
}
/** Whether a set is the one that collects game misses, whichever language it was made in. */
export const isMissesSet=(name:string)=>Object.values(LOCALES).some(l=>l['play.missesSet']===name);
export function useSetLabel(){
 const lang=useLanguage(),ready=useAtlas(s=>s.study?.sets);
 return useCallback((name:string)=>setLabel(lang,name,ready),[lang,ready]);
}

/** Explanation text in the current language. */
export function localizeExplanation(lang:Language,name:string,system:SystemId|'',en:Explanation):string{
 if(en.kind==='structure'){
  const key=`about.${name.toLowerCase().replace(/^(left|right) /,'').replace(/ /g,'_')}` as Key;
  return key in EN?translate(lang,key):en.text;
 }
 return system?translate(lang,`systemAbout.${system}` as Key):en.text;
}

/** Localized group or system name, in the current language. */
export function useGroupName(){
 const lang=useLanguage();
 return useCallback((id:LayerGroupId)=>translate(lang,`group.${id}` as Key),[lang]);
}
export function useSystemName(){
 const lang=useLanguage();
 return useCallback((id:SystemId)=>translate(lang,`system.${id}` as Key),[lang]);
}
