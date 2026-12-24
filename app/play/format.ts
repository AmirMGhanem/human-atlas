import {localeOf, type Language} from '../languages';
/** Numbers as the language writes them, always in Western digits (like the rest of the app). */
export const compact=(n:number,lang:Language)=>Math.round(n).toLocaleString(localeOf(lang),{numberingSystem:'latn'} as Intl.NumberFormatOptions);
