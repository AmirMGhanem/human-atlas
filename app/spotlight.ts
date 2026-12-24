import {Capacitor, registerPlugin} from '@capacitor/core';
import {ROOMS} from './rooms/registry';
import {useAtlas} from './store';
import {displayName, systemsOf, type AtlasIndex} from './atlas-index';
import {translate, type Key} from './i18n';
import {setText, type StudyData} from './study/data';
import {sideless} from './study/game';
import {cardFor, factText, type CardIndex} from './study/cards';
import type {Language} from './languages';
import type {AtlasConcept} from './atlas';
import type {SystemId} from './anatomy';
import {openTarget} from './open';

// iPhone search (Spotlight): the structures, organs and ready-made sets, in the app's language, so they can be found
// without opening the app. The list is kept by iOS on the phone; nothing is sent anywhere. The native half is
// SearchPlugin.swift, which also passes on what Siri and Shortcuts ask for (AppActions.swift).

export interface SearchItem {/** What opens when it is tapped (open.ts). */id:string;title:string;text:string;keywords:string[];/** 0–100: which of the app's own results come first. */rank:number}
interface Native {
 index:(o:{version:string;language:string;items:SearchItem[]})=>Promise<{changed:boolean}>;
 addListener:(name:'open',f:(e:{target:string})=>void)=>Promise<unknown>;
}

/** Grouping concepts nobody would search for. */
const NOISE=/^(body proper|body compartment|cardinal body part|zone of muscle organ|portion of .*|set of .*|content of .*)$/i;

/** The system a structure is described by. None when it is spread over several: the heart is made of muscle, valves and
 *  many vessels, and "Arteries" would be wrong for it. */
function mainSystem(index:AtlasIndex,c:AtlasConcept):SystemId|null{
 const [first]=systemsOf(index,c),share=c.parts.filter(i=>index.atlas.parts[i].system===first).length/c.parts.length;
 return share>=.8?first:null;
}

export interface Source {index:AtlasIndex;study:StudyData;cards:CardIndex|null;names:Map<string,string>|null;lang:Language}

export function searchItems({index,study,cards,names,lang}:Source):SearchItem[]{
 const out:SearchItem[]=[];
 for(const r of ROOMS)out.push({id:`organ:${r}`,title:translate(lang,`${r}.title` as Key),text:translate(lang,`${r}.card` as Key),keywords:[...new Set([translate(lang,`${r}.name` as Key),translate('en',`${r}.name` as Key)])],rank:100});
 for(const s of study.sets)out.push({id:`set:${s.id}`,title:setText(s.name,lang),text:setText(s.description,lang),keywords:[s.name.en],rank:80});

 // One entry per structure: the one without a side ("femur"), else the right one. Left and right separately would fill
 // the results with pairs. Only structures that can be seen on the body, or that have a muscle card.
 const groups=new Map<string,typeof index.atlas.concepts>();
 for(const c of index.atlas.concepts){
  if(c.id==='body'||c.id.startsWith('system:')||!c.parts.length||NOISE.test(c.name))continue;
  if(c.parts.every(i=>index.atlas.parts[i].intimate==='hide'))continue;
  const k=sideless(c.name),g=groups.get(k);if(g)g.push(c);else groups.set(k,[c]);
 }
 const taught=new Set(study.pool.map(f=>f.id));
 for(const [key,g] of groups){
  const card=g.map(c=>cardFor(cards,index,c.id)).find(Boolean);
  if(!card&&!g.some(c=>study.findable.has(c.id)))continue;
  const c=g.find(x=>x.name.toLowerCase()===key)??g.find(x=>/\bright\b/i.test(x.name))??g[0];
  const title=names?.get(c.id)??displayName(c.name),system=mainSystem(index,c),action=card?factText(card.card.action,lang):'';
  const keywords=[...new Set([displayName(key),c.latin].filter((k):k is string=>!!k&&k!==title))];
  out.push({id:`structure:${c.id}`,title,text:[system&&translate(lang,`system.${system}` as Key),action].filter(Boolean).join(' · '),keywords,rank:card||g.some(x=>taught.has(x.id))?60:30});
 }
 return out;
}

/** Changes whenever the entries do, so the phone's list is only rebuilt after an update or a change of language. */
export function versionOf(items:readonly SearchItem[]):string{
 let h=0x811c9dc5;const s=JSON.stringify(items);
 for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),0x01000193);
 return `${items.length}-${(h>>>0).toString(36)}`;
}

/** Long enough after launch not to compete with loading the body. */
const SETTLE_MS=6000;
let inited=false;
/** Call once at startup: opens what search or Siri asked for, and keeps the phone's list current. */
export function initSpotlight(){
 if(!Capacitor.isNativePlatform()||inited)return;
 inited=true;
 const Search=registerPlugin<Native>('AppSearch');
 void Search.addListener('open',e=>openTarget(e.target)).catch(()=>{});
 let timer:ReturnType<typeof setTimeout>|undefined,done='',waits=0;
 const update=()=>{
  const {index,study,cards,names,settings,game}=useAtlas.getState(),lang=settings.language;
  if(!index||!study||done===lang)return;
  // Not during a round, and not with English names standing in for a language still loading (a pack that never comes
  // leaves English in the app too).
  const missing=lang!=='en'&&names?.lang!==lang;
  if(game||missing&&waits++<5){timer=setTimeout(update,SETTLE_MS);return;}
  done=lang;waits=0;
  const items=searchItems({index,study,cards,names:missing?null:names?.map??null,lang});
  Search.index({version:versionOf(items),language:lang,items}).catch(()=>{});
 };
 const soon=()=>{clearTimeout(timer);timer=setTimeout(update,SETTLE_MS);};
 let lang=useAtlas.getState().settings.language,had=false;
 useAtlas.subscribe(s=>{
  const has=!!s.index&&!!s.study;
  if(has!==had||s.settings.language!==lang){had=has;lang=s.settings.language;if(has)soon();}
 });
}
