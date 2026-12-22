import {useEffect, useId, useMemo, useRef, useState, type CSSProperties} from 'react';
import {ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ClipboardPaste, Download, Eye, Layers3, Pencil, Plus, RotateCcw, Share2, Trash2, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy, type StudySet} from '../study/sets';
import {queue, status, today, type ReviewMode} from '../study/leitner';
import {decodeSet, encodeSet, shareMessage, type SharedSet} from '../study/share';
import {cardFor, factText} from '../study/cards';
import {entitled} from '../entitlements';
import {localeOf} from '../languages';
import {SYSTEMS} from '../anatomy';
import {systemsOf} from '../atlas-index';
import {useConceptName, useLanguage, useT} from '../i18n';
import {haptic} from './haptics';
import {ReadySetDetail, ReadySets, StudyToday} from './StudyHome';
import {MIN_ROUND, playableOf, roundSize, startPractice} from './gameStart';
import {setText} from '../study/data';
import {Crosshair} from 'lucide-react';
import {toast} from './Toast';
import './settings.css';
import './study.css';

type View={kind:'list'}|{kind:'set';id:string}|{kind:'import'}|{kind:'ready';id:string};

/** Study home: streak, due cards, the daily challenge, quick "Find it" rounds, the student's sets and ready-made sets;
 *  then one set (progress, items, notes, review, share), a ready-made set, and importing a shared set. */
export default function StudySheet(){
 const t=useT();
 const open=useAtlas(s=>s.sheet==='study');
 const openSheet=useAtlas(s=>s.openSheet);
 const [view,setView]=useState<View>({kind:'list'});
 const titleId=useId();
 const sets=useStudy(s=>s.sets);
 const lang=useLanguage();
 const study=useAtlas(s=>s.study);

 useEffect(()=>{
  if(!open)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')openSheet(null);};
  document.addEventListener('keydown',onKey);return ()=>document.removeEventListener('keydown',onKey);
 },[open,openSheet]);
 // A set deleted elsewhere (or undone) falls back to the list.
 useEffect(()=>{if(view.kind==='set'&&!sets.some(s=>s.id===view.id))setView({kind:'list'});},[sets,view]);
 useEffect(()=>{if(view.kind==='ready'&&!study?.sets.some(s=>s.id===view.id))setView({kind:'list'});},[study,view]);

 if(!open||!entitled('studySets'))return null;
 const current=view.kind==='set'?sets.find(s=>s.id===view.id)??null:null;
 const ready=view.kind==='ready'?study?.sets.find(s=>s.id===view.id)??null:null;
 const title=view.kind==='import'?t('study.import'):current?current.name:ready?setText(ready.name,lang):t('study.title');
 const back=view.kind!=='list';
 return (
  <>
   <button type="button" className="st-backdrop" aria-label={t('study.close')} tabIndex={-1} onClick={()=>openSheet(null)}/>
   <div className="st-sheet sd-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
    <header className="st-head">
     {back
      ?<button type="button" className="st-icon-btn" aria-label={t('study.back')} onClick={()=>setView({kind:'list'})}><ChevronLeft size={22} className="ico-flip"/></button>
      :<span className="as-spacer" aria-hidden="true"/>}
     <h2 id={titleId} className="st-title">{title}</h2>
     <button type="button" className="st-icon-btn" aria-label={t('study.close')} onClick={()=>openSheet(null)}><X size={20}/></button>
    </header>
    <div className="st-body">
     {view.kind==='list'&&<>
      <StudyToday/>
      <section className="st-section" aria-labelledby="sh-mine">
       <h3 id="sh-mine" className="st-h">{t('home.mySets')}</h3>
       <SetList onOpen={id=>setView({kind:'set',id})} onImport={()=>setView({kind:'import'})}/>
      </section>
      <ReadySets onOpen={id=>setView({kind:'ready',id})}/>
     </>}
     {view.kind==='ready'&&ready&&<ReadySetDetail set={ready} onAdded={id=>setView({kind:'set',id})}/>}
     {view.kind==='set'&&current&&<SetDetail set={current}/>}
     {view.kind==='import'&&<Import onDone={id=>setView({kind:'set',id})}/>}
    </div>
   </div>
  </>
 );
}

function counts(set:StudySet){
 const c={known:0,shaky:0,new:0};for(const i of set.items)c[status(i)]++;return c;
}

function Progress({set}:{set:StudySet}){
 const t=useT();const c=counts(set),n=set.items.length||1;
 return (
  <div className="sd-progress">
   <div className="sd-bar" role="img" aria-label={t('study.progress',{k:c.known,n:set.items.length})}>
    <span className="is-known" style={{width:`${c.known/n*100}%`}}/>
    <span className="is-shaky" style={{width:`${c.shaky/n*100}%`}}/>
   </div>
   <div className="sd-legend">
    <span><i className="is-known" aria-hidden="true"/>{t('study.known')} {c.known}</span>
    <span><i className="is-shaky" aria-hidden="true"/>{t('study.shaky')} {c.shaky}</span>
    <span><i className="is-new" aria-hidden="true"/>{t('study.newItems')} {c.new}</span>
   </div>
  </div>
 );
}

function SetList({onOpen,onImport}:{onOpen:(id:string)=>void;onImport:()=>void}){
 const t=useT();
 const sets=useStudy(s=>s.sets);
 const [naming,setNaming]=useState(false);const [name,setName]=useState('');
 const inputRef=useRef<HTMLInputElement>(null);const nameId=useId();
 useEffect(()=>{if(naming)inputRef.current?.focus();},[naming]);
 const create=()=>{const n=name.trim();if(!n)return;const id=useStudy.getState().createSet(n);setName('');setNaming(false);haptic.light();onOpen(id);};
 return (
  <>
   {sets.length===0&&!naming&&<p className="sd-empty">{t('study.empty')}</p>}
   {sets.length>0&&(
    <ul className="st-card sd-sets">
     {sets.map(s=>{
      const c=counts(s);
      return (
       <li key={s.id}>
        <button type="button" className="st-link sd-set" onClick={()=>onOpen(s.id)} aria-label={t('study.open1',{name:s.name})}>
         <span className="sd-set-text">
          <span className="sd-set-name">{s.name}</span>
          <span className="sd-set-meta">{s.items.length===1?t('study.item1'):t('study.items',{n:s.items.length})} · {t('study.progress',{k:c.known,n:s.items.length})}</span>
         </span>
         <ChevronRight size={18} className="ico-flip" aria-hidden="true"/>
        </button>
       </li>
      );
     })}
    </ul>
   )}
   {naming?(
    <form className="st-card as-new sd-new" onSubmit={e=>{e.preventDefault();create();}}>
     <label className="sr-visually-hidden" htmlFor={nameId}>{t('study.newName')}</label>
     <input id={nameId} ref={inputRef} className="as-input" value={name} maxLength={80} placeholder={t('study.newPlaceholder')} enterKeyHint="done" onChange={e=>setName(e.target.value)}/>
     <button type="submit" className="as-create" disabled={!name.trim()}>{t('study.create')}</button>
    </form>
   ):(
    <div className="sd-actions">
     <button type="button" className="sd-btn is-primary" onClick={()=>setNaming(true)}><Plus size={18} aria-hidden="true"/>{t('study.new')}</button>
     {entitled('share')&&<button type="button" className="sd-btn" onClick={onImport}><Download size={18} aria-hidden="true"/>{t('study.import')}</button>}
    </div>
   )}
  </>
 );
}

function SetDetail({set}:{set:StudySet}){
 const t=useT();
 const lang=useLanguage();
 const conceptName=useConceptName();
 const index=useAtlas(s=>s.index);
 const cards=useAtlas(s=>s.cards);
 const startReview=useAtlas(s=>s.startReview);
 const showSet=useAtlas(s=>s.showSet);
 const openSheet=useAtlas(s=>s.openSheet);
 const selectConcept=useAtlas(s=>s.selectConcept);
 const st=useStudy.getState();
 const [renaming,setRenaming]=useState(false);const [name,setName]=useState(set.name);
 const [withNotes,setWithNotes]=useState(false);
 const examId=useId();
 const day=today();
 // Items whose structure isn't in this model (a set shared from a newer version) are kept but not shown or reviewed.
 const known=useMemo(()=>set.items.filter(i=>index?.concept(i.concept)),[set.items,index]);
 const due=queue(known,'due',day);
 const study=useAtlas(s=>s.study);
 const playable=useMemo(()=>study?roundSize(playableOf(known.map(i=>i.concept))):0,[known,study]);

 const review=(mode:ReviewMode)=>{
  if(!entitled('review'))return;
  const q=queue(known,mode,day).map(i=>i.concept);
  if(!q.length){toast(t('study.nothingDue'));return;}
  haptic.medium();startReview(set.id,q);
 };
 const share=async()=>{
  const shared:SharedSet={name:set.name,items:known.map(i=>({concept:i.concept,note:i.note}))};
  const text=shareMessage(shared,encodeSet(shared,withNotes),t);
  try{
   if(navigator.share){await navigator.share({text});return;}
  }catch(e){if((e as Error).name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);toast(t('share.copied'));}catch{/* nothing else to try */}
 };
 const remove=()=>{
  const del=st.deleteSet(set.id);if(!del)return;haptic.medium();
  toast(t('study.deleted',{name:del.set.name}),{label:t('study.undo'),run:()=>useStudy.getState().restoreSet(del.set,del.at)});
 };
 const examLabel=set.exam?new Intl.DateTimeFormat(localeOf(lang),{day:'numeric',month:'long'}).format(new Date(set.exam+'T12:00:00')):'';

 return (
  <>
   {renaming&&(
    <form className="st-card as-new sd-new" onSubmit={e=>{e.preventDefault();st.renameSet(set.id,name);setRenaming(false);}}>
     <label className="sr-visually-hidden" htmlFor={examId+'-r'}>{t('study.newName')}</label>
     <input id={examId+'-r'} autoFocus className="as-input" value={name} maxLength={80} onChange={e=>setName(e.target.value)}/>
     <button type="submit" className="as-create" disabled={!name.trim()}>{t('study.rename')}</button>
    </form>
   )}
   <div className="sd-meta">
    <span>{set.items.length===1?t('study.item1'):t('study.items',{n:set.items.length})}{examLabel&&` · ${t('study.examOn',{date:examLabel})}`}</span>
   </div>
   {set.items.length>0&&<Progress set={set}/>}

   {known.length>0&&(
    <div className="sd-actions">
     <button type="button" className="sd-btn is-primary" onClick={()=>review(due.length?'due':'all')}>
      <Layers3 size={18} aria-hidden="true"/>{due.length?t('study.review',{n:due.length}):t('study.reviewAll')}
     </button>
     <button type="button" className="sd-btn" onClick={()=>{showSet(set.id);openSheet(null);haptic.light();}}>
      <Eye size={18} aria-hidden="true"/>{t('study.showOnBody')}
     </button>
    </div>
   )}
   {playable>=MIN_ROUND&&(
    <button type="button" className="sd-btn sd-find" onClick={()=>{if(startPractice({kind:'set',id:set.id})===true){openSheet(null);haptic.medium();}}}>
     <Crosshair size={18} aria-hidden="true"/>{t('ready.find')}
    </button>
   )}
   {known.length>0&&due.length>0&&due.length<known.length&&(
    <div className="sd-links">
     <button type="button" className="sd-textbtn" onClick={()=>review('all')}>{t('study.reviewAll')}</button>
     {counts(set).shaky>0&&<button type="button" className="sd-textbtn" onClick={()=>review('shaky')}>{t('study.reviewShaky')}</button>}
    </div>
   )}

   {set.items.length===0?<p className="sd-empty">{t('study.emptySet')}</p>:(
    <ul className="sd-items">
     {set.items.map((item,k)=>{
      const c=index?.concept(item.concept);if(!c)return null;
      const label=conceptName(c);
      const view=cardFor(cards,index,item.concept);
      const sub=view?factText(view.card.action,lang):'';
      const sys=index?SYSTEMS.find(s=>s.id===systemsOf(index,c)[0]):undefined;
      return (
       <li key={item.concept} className={`sd-item is-${status(item)}`}>
        <div className="sd-item-head">
         <span className="sd-status" aria-hidden="true"/>
         <button type="button" className="sd-item-name" style={{'--c':sys?.color} as CSSProperties} aria-label={t('study.find',{name:label})}
          onClick={()=>{openSheet(null);selectConcept(c.id,index!.atlas.parts[c.parts[0]]?.path??['body',c.id]);}}>
          <span className="sd-item-title">{label}</span>
          {sub&&<span className="sd-item-sub">{sub}</span>}
         </button>
         <div className="sd-item-tools">
          <button type="button" className="sd-tool" aria-label={t('study.moveUp',{name:label})} disabled={k===0} onClick={()=>st.moveItem(set.id,k,k-1)}><ArrowUp size={16}/></button>
          <button type="button" className="sd-tool" aria-label={t('study.moveDown',{name:label})} disabled={k===set.items.length-1} onClick={()=>st.moveItem(set.id,k,k+1)}><ArrowDown size={16}/></button>
          <button type="button" className="sd-tool" aria-label={t('study.remove',{name:label})} onClick={()=>{st.removeItem(set.id,item.concept);
           toast(t('study.remove',{name:label}),{label:t('study.undo'),run:()=>{const s=useStudy.getState();s.addItem(set.id,item.concept);s.moveItem(set.id,s.sets.find(x=>x.id===set.id)!.items.length-1,k);if(item.note)s.setNote(set.id,item.concept,item.note);}});}}><Trash2 size={16}/></button>
         </div>
        </div>
        <Note setId={set.id} concept={item.concept} note={item.note} label={label}/>
       </li>
      );
     })}
    </ul>
   )}

   <section className="st-section">
    <div className="st-card">
     <div className="st-row">
      <label className="st-row-text" htmlFor={examId}><span className="st-label">{t('study.examDate')}</span></label>
      <input id={examId} className="sd-date" type="date" value={set.exam} onChange={e=>st.setExam(set.id,e.target.value)}/>
     </div>
     {entitled('share')&&set.items.length>0&&(
      <>
       <button type="button" className="st-link" onClick={share}><span>{t('study.share')}</span><Share2 size={18}/></button>
       {set.items.some(i=>i.note.trim())&&(
        <div className="st-row">
         <span className="st-row-text"><span className="st-label">{t('study.shareNotes')}</span></span>
         <button type="button" role="switch" className="st-switch" aria-checked={withNotes} aria-label={t('study.shareNotes')} onClick={()=>setWithNotes(v=>!v)}/>
        </div>
       )}
      </>
     )}
     <button type="button" className="st-link" onClick={()=>{setName(set.name);setRenaming(true);}}><span>{t('study.rename')}</span><Pencil size={18}/></button>
     {set.items.some(i=>i.seen)&&<button type="button" className="st-link" onClick={()=>{st.resetProgress(set.id);haptic.light();}}><span>{t('study.resetProgress')}</span><RotateCcw size={18}/></button>}
     <button type="button" className="st-link sd-danger" onClick={remove}><span>{t('study.delete')}</span><Trash2 size={18}/></button>
    </div>
   </section>
  </>
 );
}

/** A note per item, saved as you type. Collapsed to one line until tapped. */
function Note({setId,concept,note,label}:{setId:string;concept:string;note:string;label:string}){
 const t=useT();
 const [value,setValue]=useState(note);
 const id=useId();
 useEffect(()=>{setValue(note);},[note]);
 useEffect(()=>{if(value===note)return;const h=window.setTimeout(()=>useStudy.getState().setNote(setId,concept,value),300);return ()=>window.clearTimeout(h);},[value]); // eslint-disable-line react-hooks/exhaustive-deps
 return (
  <div className="sd-note">
   <label className="sr-visually-hidden" htmlFor={id}>{`${t('study.note')}: ${label}`}</label>
   <textarea id={id} className="sd-note-input" rows={value?Math.min(6,value.split('\n').length+Math.floor(value.length/40)):1} maxLength={2000}
    placeholder={t('study.notePlaceholder')} value={value} onChange={e=>setValue(e.target.value)} onBlur={()=>{if(value!==note)useStudy.getState().setNote(setId,concept,value);}}/>
  </div>
 );
}

function Import({onDone}:{onDone:(id:string)=>void}){
 const t=useT();
 const index=useAtlas(s=>s.index);
 const [text,setText]=useState('');
 const id=useId();
 const result=text.trim()?decodeSet(text):null;
 const valid=result?.ok?result.set:null;
 const usable=valid?valid.items.filter(i=>index?.concept(i.concept)):[];
 const skipped=valid?valid.items.length-usable.length:0;
 const paste=async()=>{try{setText(await navigator.clipboard.readText());}catch{/* the user can still paste by hand */}};
 const add=()=>{
  if(!valid)return;
  const newId=useStudy.getState().importSet({name:valid.name||t('study.title'),items:usable});
  haptic.medium();toast(t('study.imported',{name:valid.name}));onDone(newId);
 };
 return (
  <div className="sd-import">
   <p className="st-help">{t('study.importHelp')}</p>
   <label className="sr-visually-hidden" htmlFor={id}>{t('study.import')}</label>
   <textarea id={id} className="sd-import-input" rows={4} placeholder={t('study.importPlaceholder')} value={text} onChange={e=>setText(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false}/>
   <div className="sd-actions">
    <button type="button" className="sd-btn" onClick={paste}><ClipboardPaste size={18} aria-hidden="true"/>{t('study.paste')}</button>
    <button type="button" className="sd-btn is-primary" disabled={!valid||!usable.length} onClick={add}><Download size={18} aria-hidden="true"/>{t('study.importAdd')}</button>
   </div>
   {result&&!result.ok&&<p className="sd-error" role="alert">{result.reason==='none'?t('study.importNone'):t('study.importInvalid')}</p>}
   {valid&&<p className="sd-preview">{t('study.importPreview',{name:valid.name,n:usable.length})}</p>}
   {skipped>0&&<p className="st-help">{skipped===1?t('study.importSkipped1'):t('study.importSkipped',{n:skipped})}</p>}
  </div>
 );
}
