import LIST from '../data/i18n/languages.json';

// The app's languages (data/i18n/languages.json is shared with the build scripts and the store kit).
export type Language='en'|'es'|'pt'|'fr'|'de'|'it'|'ru'|'tr'|'ar'|'he'|'zh'|'ja';
export interface LanguageInfo {code:Language;/** Name in its own language, for the picker. */name:string;dir:'ltr'|'rtl';/** BCP 47 locale for dates, numbers and plurals. */locale:string}
export const LANGUAGES=LIST as LanguageInfo[];
const BY=new Map(LANGUAGES.map(l=>[l.code,l]));
export const isLanguage=(v:unknown):v is Language=>typeof v==='string'&&BY.has(v as Language);
export const dirOf=(l:Language)=>BY.get(l)?.dir??'ltr';
export const localeOf=(l:Language)=>BY.get(l)?.locale??'en-GB';

/** The first of the device's preferred languages the app supports, else English. Chinese variants other than
 *  Simplified (Traditional, Hong Kong, Taiwan) fall back to English rather than show the wrong script. */
export function deviceLanguage(prefs:readonly string[]=typeof navigator!=='undefined'?(navigator.languages?.length?navigator.languages:[navigator.language]):[]):Language{
 for(const p of prefs){
  const tag=(p??'').toLowerCase();
  if(tag.startsWith('zh')){if(/hant|-tw|-hk|-mo/.test(tag))continue;return 'zh';}
  const base=tag.split('-')[0]==='iw'?'he':tag.split('-')[0];
  if(isLanguage(base))return base;
 }
 return 'en';
}
