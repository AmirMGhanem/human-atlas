import {useEffect, useId, useRef, useState} from 'react';
import {Check, Plus, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {MAX_ITEMS} from '../study/share';
import {useConceptName, useSetLabel, useT} from '../i18n';
import {haptic} from './haptics';
import {toast} from './Toast';
import './settings.css';
import './study.css';

/** Picks the study set for the structure in `adding`. One tap adds and closes; "New set…" names a set in place. */
export default function AddToSet(){
 const t=useT();
 const conceptName=useConceptName(),setLabel=useSetLabel();
 const index=useAtlas(s=>s.index);
 const adding=useAtlas(s=>s.adding);
 const setAdding=useAtlas(s=>s.setAdding);
 const sets=useStudy(s=>s.sets);
 const lastSetId=useStudy(s=>s.lastSetId);
 const [naming,setNaming]=useState(false);
 const [name,setName]=useState('');
 const inputRef=useRef<HTMLInputElement>(null);
 const titleId=useId();

 useEffect(()=>{
  if(!adding)return;
  setName('');setNaming(useStudy.getState().sets.length===0);
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setAdding(null);};
  document.addEventListener('keydown',onKey);return ()=>document.removeEventListener('keydown',onKey);
 },[adding,setAdding]);
 useEffect(()=>{if(naming)inputRef.current?.focus();},[naming]);

 if(!adding||!index)return null;
 const concept=index.concept(adding);if(!concept)return null;
 const label=conceptName(concept);
 const close=()=>setAdding(null);
 const add=(setId:string)=>{
  const st=useStudy.getState(),target=st.sets.find(s=>s.id===setId);if(!target)return;
  if(target.items.some(i=>i.concept===adding)){toast(t('add.already',{name:setLabel(target.name)}));close();return;}
  if(target.items.length>=MAX_ITEMS){toast(t('study.full'));return;}
  st.addItem(setId,adding);haptic.light();toast(t('add.added',{name:setLabel(target.name)}));close();
 };
 const create=()=>{const n=name.trim();if(!n)return;const id=useStudy.getState().createSet(n);add(id);};
 // The set used last comes first.
 const ordered=[...sets].sort((a,b)=>(b.id===lastSetId?1:0)-(a.id===lastSetId?1:0));

 return (
  <>
   <button type="button" className="st-backdrop" aria-label={t('study.cancel')} tabIndex={-1} onClick={close}/>
   <div className="st-sheet as-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
    <header className="st-head">
     <span className="as-spacer" aria-hidden="true"/>
     <h2 id={titleId} className="st-title">{t('add.title')}<span className="as-sub">{label}</span></h2>
     <button type="button" className="st-icon-btn" aria-label={t('study.cancel')} onClick={close}><X size={20}/></button>
    </header>
    <div className="st-body">
     <ul className="st-card as-list">
      {ordered.map(s=>{
       const has=s.items.some(i=>i.concept===adding);
       return (
        <li key={s.id}>
         <button type="button" className="st-link as-row" onClick={()=>add(s.id)}>
          <span className="as-name">{setLabel(s.name)}<span className="as-count">{s.items.length===1?t('study.item1'):t('study.items',{n:s.items.length})}</span></span>
          {has&&<span className="as-in"><Check size={16} aria-hidden="true"/>{t('add.inSet')}</span>}
         </button>
        </li>
       );
      })}
      <li>
       {naming?(
        <form className="as-new" onSubmit={e=>{e.preventDefault();create();}}>
         <label className="sr-visually-hidden" htmlFor={titleId+'-n'}>{t('study.newName')}</label>
         <input id={titleId+'-n'} ref={inputRef} className="as-input" value={name} maxLength={80} placeholder={t('study.newPlaceholder')} enterKeyHint="done" onChange={e=>setName(e.target.value)}/>
         <button type="submit" className="as-create" disabled={!name.trim()}>{t('study.create')}</button>
        </form>
       ):(
        <button type="button" className="st-link as-row is-new" onClick={()=>setNaming(true)}><span className="as-name"><Plus size={18} aria-hidden="true"/>{t('add.newSet')}</span></button>
       )}
      </li>
     </ul>
    </div>
   </div>
  </>
 );
}
