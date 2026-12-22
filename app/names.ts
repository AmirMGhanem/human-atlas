import type {Language} from './languages';
import type {CardIndex, Fact} from './study/cards';

// Language packs: structure names and muscle-card facts in one UI language (scripts/build-i18n.mjs). English is in
// the atlas and cards themselves, so English needs no pack. A pack that fails to load leaves English names showing.

export interface Pack {lang:Language;names:Map<string,string>;cards:Record<string,Record<string,string>>}
const cache=new Map<string,Promise<Pack>>();

export function loadPack(body:string,lang:Language):Promise<Pack>{
 const key=`${body}/${lang}`;
 let p=cache.get(key);
 if(!p){
  p=fetch(`atlas/${body}/i18n/${lang}.json`).then(r=>{if(!r.ok)throw new Error(`pack ${lang}: ${r.status}`);return r.json();})
   .then((d:{names:Record<string,string>;cards:Record<string,Record<string,string>>})=>({lang,names:new Map(Object.entries(d.names)),cards:d.cards}));
  p.catch(()=>cache.delete(key));
  cache.set(key,p);
 }
 return p;
}

const FIELDS=['name','group','origin','insertion','nerve','artery','action'] as const;
/** Adds a pack's card facts to the loaded cards (facts keep every language they've been given). Returns a new index
 *  object so the UI re-renders, or the same one when nothing changed. */
export function applyPack(cards:CardIndex,pack:Pack):CardIndex{
 let changed=false;
 for(const c of cards.cards){
  const t=pack.cards[c.key];if(!t)continue;
  for(const f of FIELDS){const fact=c[f] as Fact|undefined;if(fact&&t[f]&&fact[pack.lang]!==t[f]){fact[pack.lang]=t[f];changed=true;}}
 }
 return changed?{...cards}:cards;
}
