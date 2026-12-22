import {useEffect, useId, useMemo, useRef, useState, type CSSProperties} from 'react';
import {Search, X} from 'lucide-react';
import {useAtlas} from '../store';
import {SYSTEMS} from '../anatomy';
import {displayName, systemsOf} from '../atlas-index';
import {buildSearch, search, suggestions, type SearchHit} from '../search';
import {localeOf} from '../languages';
import {useConceptName, useLanguage, useSystemName, useT} from '../i18n';
import {haptic} from './haptics';
import './settings.css';
import './search.css';

/** Search by English, Hebrew or Latin name. Picking a result selects it and flies the camera there. */
export default function SearchSheet(){
 const t=useT();
 const lang=useLanguage();
 const conceptName=useConceptName();
 const systemName=useSystemName();
 const index=useAtlas(s=>s.index);
 const cards=useAtlas(s=>s.cards);
 const open=useAtlas(s=>s.sheet==='search');
 const openSheet=useAtlas(s=>s.openSheet);
 const selectConcept=useAtlas(s=>s.selectConcept);
 const showIntimate=useAtlas(s=>s.settings.showIntimate);
 const showLatin=useAtlas(s=>s.settings.showLatin);
 const [query,setQuery]=useState('');
 const inputRef=useRef<HTMLInputElement>(null);
 const titleId=useId(),listId=useId();

 const names=useAtlas(s=>s.names?.lang===lang?s.names.map:null);
 const searchIndex=useMemo(()=>index?buildSearch(index,cards,names,lang):null,[index,cards,names,lang]);
 const hits=useMemo(()=>searchIndex?(query.trim()?search(searchIndex,query,{showIntimate}):suggestions(searchIndex)):[],[searchIndex,query,showIntimate]);

 useEffect(()=>{
  if(!open)return;
  setQuery('');
  inputRef.current?.focus();
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')openSheet(null);};
  document.addEventListener('keydown',onKey);
  return ()=>document.removeEventListener('keydown',onKey);
 },[open,openSheet]);

 if(!open||!index)return null;

 const pick=(hit:SearchHit)=>{
  inputRef.current?.blur();
  openSheet(null);
  selectConcept(hit.concept.id,hit.path);
  haptic.light();
 };
 const typed=query.trim().length>0;
 const count=(Math.floor(index.atlas.concepts.length/100)*100).toLocaleString(localeOf(lang));

 return (
  <>
   <button type="button" className="st-backdrop" aria-label={t('search.close')} tabIndex={-1} onClick={()=>openSheet(null)}/>
   <div className="sr-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
    <h2 id={titleId} className="sr-visually-hidden">{t('search.open')}</h2>
    <form className="sr-field" role="search" onSubmit={e=>{e.preventDefault();if(hits[0])pick(hits[0]);}}>
     <Search size={18} aria-hidden="true" className="sr-icon"/>
     <input
      ref={inputRef}
      className="sr-input"
      type="search"
      enterKeyHint="search"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      placeholder={t('search.placeholder',{n:count})}
      aria-controls={listId}
      value={query}
      onChange={e=>setQuery(e.target.value)}
     />
     <button type="button" className="st-icon-btn" aria-label={t('search.close')} onClick={()=>openSheet(null)}>
      <X size={20}/>
     </button>
    </form>
    <div className="sr-body">
     {!typed&&<h3 className="st-h sr-h">{t('search.suggested')}</h3>}
     {typed&&hits.length===0&&<p className="sr-empty">{t('search.none',{q:query.trim()})}</p>}
     <ul id={listId} className={typed?'sr-list':'sr-chips'}>
      {hits.map(hit=>{
       const sys=SYSTEMS.find(s=>s.id===systemsOf(index,hit.concept)[0]);
       const name=conceptName(hit.concept);
       // Secondary line: Latin when shown, otherwise the English name under a Hebrew one.
       const sub=hit.via?t(hit.via==='origin'?'card.origin':'card.insertion'):showLatin&&hit.concept.latin?hit.concept.latin:lang!=='en'&&conceptName(hit.concept)!==displayName(hit.concept.name)?displayName(hit.concept.name):'';
       return (
        <li key={hit.concept.id}>
         <button type="button" className={typed?'sr-row':'sr-chip'} style={{'--c':sys?.color} as CSSProperties} onClick={()=>pick(hit)}>
          <span className="sr-dot" aria-hidden="true"/>
          <span className="sr-text">
           <span className="sr-name">{name}</span>
           {typed&&sub&&<bdi className="sr-sub" dir={sub===hit.concept.latin?'ltr':undefined}>{sub}</bdi>}
          </span>
          {typed&&sys&&<span className="sr-sys">{systemName(sys.id)}</span>}
         </button>
        </li>
       );
      })}
     </ul>
    </div>
   </div>
  </>
 );
}
