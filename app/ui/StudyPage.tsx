import {useEffect, useId, useMemo, useState} from 'react';
import {ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, Crosshair, Flame, GraduationCap, Pencil, PersonStanding, Play as PlayIcon, Plus, RotateCcw, Trash2} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy, type StudySet} from '../study/sets';
import {queue, status, today} from '../study/leitner';
import {setText, type ReadySet, type SetCategory} from '../study/data';
import {counts, dueIn, lastWeek, nextSet, ownCopy, SESSION, usable} from '../study/plan';
import {streakOf} from '../study/streak';
import {cardFor, factText} from '../study/cards';
import {listed} from '../play/format';
import {MIN_ROUND, playableOf, roundSize} from '../play/start';
import {systemsOf} from '../atlas-index';
import {localeOf, type Language} from '../languages';
import ExamHome from '../exam/ExamHome';
import ExamHub from '../exam/ExamHub';
import PlanPage from '../exam/PlanPage';
import {useConceptName, useLanguage, useSetLabel, useT} from '../i18n';
import {introOf} from '../study/texts';
import {FactCard, FactPage} from './DailyFact';
import {Intro} from './Texts';
import {haptic} from './haptics';
import {toast} from './Toast';
import '../play/play.css';
import './studypage.css';

const REGIONS:readonly SetCategory[]=['upper-limb','lower-limb','head-neck','trunk','organs','vessels-nerves'];
/** Pictures are rendered from the app's own body (app-store/src/sets-art.mjs). */
const REGION_ART:Record<SetCategory,string>={'upper-limb':'study/arm-muscles.webp','lower-limb':'study/leg-muscles.webp','head-neck':'study/skull-bones.webp',trunk:'study/axial-skeleton.webp',organs:'study/heart.webp','vessels-nerves':'play/rush.webp'};
const SYSTEM_ART:Partial<Record<string,string>>={muscular:'thigh-muscles',skeletal:'upper-limb-bones',arterial:'major-arteries',venous:'major-veins',nervous:'brain',cardiac:'heart',digestive:'digestive-tract',respiratory:'larynx-airway'};
/** What a new student is offered first: small and easy to picture. */
const FIRST='arm-muscles';

const useHas=()=>{const index=useAtlas(s=>s.index);return useMemo(()=>(c:string)=>!!index?.concept(c),[index]);};

/** The picture of a set: a ready-made set's own, else one of the kind of thing it starts with. */
function useArt(){
 const index=useAtlas(s=>s.index),study=useAtlas(s=>s.study),has=useHas();
 return (set:StudySet)=>{
  const ready=study?.sets.find(r=>ownCopy(r,[set],has));if(ready)return `study/${ready.id}.webp`;
  const c=set.items.map(i=>index?.concept(i.concept)).find(Boolean),sys=c&&index?systemsOf(index,c)[0]:undefined;
  return `study/${(sys&&SYSTEM_ART[sys])??(set.items.length?'abdominal-organs':'skull-bones')}.webp`;
 };
}

/** Starts the next few cards of a set: what is due, or everything again when nothing is. */
function learn(set:StudySet,has:(c:string)=>boolean,n=SESSION){
 const due=dueIn(set,has,today()),q=(due.length?due:queue(usable(set,has),'all',today())).slice(0,n).map(i=>i.concept);
 if(!q.length)return;haptic.medium();useAtlas.getState().startReview(set.id,q);
}
/** The student's own copy of a ready-made set, made the first time they learn it. */
function take(ready:ReadySet,name:string,has:(c:string)=>boolean):StudySet{
 const st=useStudy.getState(),own=ownCopy(ready,st.sets,has);if(own)return own;
 const id=st.importSet({name,items:ready.items.filter(has).map(concept=>({concept,note:''}))});
 return useStudy.getState().sets.find(s=>s.id===id)!;
}

/** Starts the next cards of a ready-made set, as the study plan asks. */
export function learnReady(id:string,lang:Language,n=SESSION){
 const {study,index}=useAtlas.getState(),r=study?.sets.find(s=>s.id===id);if(!r||!index)return;
 const has=(c:string)=>!!index.concept(c);learn(take(r,setText(r.name,lang),has),has,n);
}

/** Studying, as a page of its own: what to do now, the student's sets, and ready-made sets by body region. */
export default function StudyPage(){
 const at=useAtlas(s=>s.studyAt),open=useAtlas(s=>s.openStudy),openSheet=useAtlas(s=>s.openSheet),study=useAtlas(s=>s.study),sets=useStudy(s=>s.sets),has=useHas();
 const ready=at.kind==='ready'?study?.sets.find(s=>s.id===at.id)??null:null;
 const set=at.kind==='set'?sets.find(s=>s.id===at.id)??null:ready?ownCopy(ready,sets,has):null;
 // A set that was deleted has no page.
 const lost=at.kind==='set'&&!set||at.kind==='ready'&&!ready;
 useEffect(()=>{if(lost)open();},[lost,open]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented){if(useAtlas.getState().studyAt.kind==='home')openSheet(null);else open();}};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[open,openSheet]);
 if(lost)return null;
 if(at.kind==='region')return <Region key={at.category} category={at.category}/>;
 if(at.kind==='home')return <Home/>;
 if(at.kind==='exam')return <ExamHome/>;
 if(at.kind==='plan')return <PlanPage/>;
 if(at.kind==='map')return null;
 if(at.kind==='fact')return <FactPage day={at.day}/>;
 return <SetPage key={at.id} set={set} ready={ready??study?.sets.find(r=>set&&ownCopy(r,[set],has))??null}/>;
}

const Back=({onClick}:{onClick:()=>void})=>{const t=useT();return <button type="button" className="pl-round" aria-label={t('study.back')} onClick={()=>{onClick();haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button>;};

/** Green is known, amber is on its way, the rest is still to come. */
function Bar({items,label}:{items:StudySet['items'];label:string}){
 const c=counts(items),n=items.length||1;
 return <span className="sy-bar" role="img" aria-label={label}><i className="is-known" style={{flexGrow:c.known}}/><i className="is-shaky" style={{flexGrow:c.shaky}}/><i style={{flexGrow:n-c.known-c.shaky}}/></span>;
}

function Home(){
 const t=useT(),lang=useLanguage(),setLabel=useSetLabel(),open=useAtlas(s=>s.openStudy),study=useAtlas(s=>s.study),has=useHas(),art=useArt();
 const sets=useStudy(s=>s.sets),activity=useStudy(s=>s.activity),day=today(),streak=streakOf(activity,day);
 const next=useMemo(()=>nextSet(sets,has,day),[sets,has,day]),first=study?.sets.find(s=>s.id===FIRST);
 const n=next?Math.min(SESSION,dueIn(next,has,day).length):0;
 const letters=useMemo(()=>new Intl.DateTimeFormat(localeOf(lang),{weekday:'narrow',timeZone:'UTC'}),[lang]);
 const start=()=>{if(next)learn(next,has);else if(first)learn(take(first,setText(first.name,lang),has),has);};
 const now=next?{title:t('study.waiting',{n}),sub:setLabel(next.name),img:art(next)}
  :sets.some(s=>s.items.length)?{title:t('study.allDone'),sub:t('study.allDoneSub'),img:null}
  :first?{title:t('study.startHere'),sub:listed([setText(first.name,lang),t('study.items',{n:first.items.length})],lang),img:`study/${first.id}.webp`}:null;
 return (
  <section className="pl sy" aria-label={t('study.title')}>
   <div className="pl-scroll">
    <header className="pl-head"><h2 className="pl-title">{t('study.title')}</h2></header>
    {now&&(now.img
     ?<button type="button" className="sy-now" onClick={start}>
       <span className="sy-now-text"><span className="sy-now-title">{now.title}</span><span className="sy-now-sub">{now.sub}</span>
        <span className="pl-pill"><PlayIcon size={17} fill="currentColor" aria-hidden="true"/>{t('play.start')}</span></span>
       <img src={now.img} alt="" draggable={false}/>
      </button>
     :<div className="sy-now is-done"><span className="sy-tick" aria-hidden="true"><Check size={30} strokeWidth={3.2}/></span>
       <span className="sy-now-text"><span className="sy-now-title">{now.title}</span><span className="sy-now-sub">{now.sub}</span></span></div>)}
    <FactCard/>
    <div className="sy-week">
     <ol aria-hidden="true">{lastWeek(activity,day).map(d=><li key={d.day} className={`${d.on?'is-on':''}${d.day===day?' is-today':''}`}><i>{d.on&&<Check size={15} strokeWidth={3.4}/>}</i>{letters.format(new Date(d.day*864e5))}</li>)}</ol>
     <p>{streak>0?<><Flame size={18} aria-hidden="true"/>{t('game.streak',{n:streak})}</>:t('study.noStreak')}</p>
    </div>
    <ExamHub/>
    <h3 className="sy-h">{t('home.mySets')}</h3>
    <ul className="sy-list">
     {sets.map(s=><li key={s.id}><SetRow img={art(s)} name={setLabel(s.name)} items={s.items} onOpen={()=>open({kind:'set',id:s.id})}/></li>)}
     <li><NewSet/></li>
    </ul>
    {study&&study.sets.length>0&&<>
     <h3 className="sy-h">{t('study.regions')}</h3>
     <ul className="sy-regions">
      {REGIONS.map(c=><li key={c}><button type="button" className={`sy-region is-${c}`} onClick={()=>{open({kind:'region',category:c});haptic.light();}}>
       <img src={REGION_ART[c]} alt="" draggable={false}/><b>{t(`category.${c}`)}</b><span>{t('study.sets',{n:study.sets.filter(s=>s.category===c).length})}</span></button></li>)}
     </ul></>}
   </div>
  </section>
 );
}

function SetRow({img,name,items,total,onOpen}:{img:string;name:string;items?:StudySet['items'];/** Structures of a set not started yet. */total?:number;onOpen:()=>void}){
 const t=useT(),n=items?items.length:total??0,k=items?counts(items).known:0,seen=!!items?.some(i=>i.seen);
 const progress=t('study.progress',{k,n});
 return (
  <button type="button" className="sy-row" onClick={()=>{onOpen();haptic.light();}}>
   <img src={img} alt="" draggable={false}/>
   <span className="sy-row-text"><b>{name}</b><span>{seen?progress:n===1?t('study.item1'):t('study.items',{n})}</span>{seen&&<Bar items={items!} label={progress}/>}</span>
   <ChevronRight size={20} className="ico-flip" aria-hidden="true"/>
  </button>
 );
}

function NewSet(){
 const t=useT(),open=useAtlas(s=>s.openStudy),[naming,setNaming]=useState(false),[name,setName]=useState(''),id=useId();
 if(!naming)return <button type="button" className="sy-row is-new" onClick={()=>{setNaming(true);haptic.light();}}><span className="sy-plus" aria-hidden="true"><Plus size={24}/></span><span className="sy-row-text"><b>{t('study.new')}</b><span>{t('study.newHint')}</span></span></button>;
 return (
  <form className="sy-form" onSubmit={e=>{e.preventDefault();const n=name.trim();if(!n)return;const set=useStudy.getState().createSet(n);haptic.medium();open({kind:'set',id:set});}}>
   <label htmlFor={id}>{t('study.newName')}</label>
   <input id={id} autoFocus className="sy-input" value={name} maxLength={80} placeholder={t('study.newPlaceholder')} enterKeyHint="done" onChange={e=>setName(e.target.value)}/>
   <div><button type="button" className="pl-btn" onClick={()=>setNaming(false)}>{t('study.cancel')}</button><button type="submit" className="pl-btn is-primary" disabled={!name.trim()}>{t('study.create')}</button></div>
  </form>
 );
}

function Region({category}:{category:SetCategory}){
 const t=useT(),lang=useLanguage(),open=useAtlas(s=>s.openStudy),study=useAtlas(s=>s.study),sets=useStudy(s=>s.sets),has=useHas();
 return (
  <section className="pl sy" aria-labelledby="sy-region">
   <div className="pl-scroll is-sub">
    <div className="ps-top"><Back onClick={()=>open()}/></div>
    <header className="sy-hero"><img src={REGION_ART[category]} alt="" draggable={false}/><h2 id="sy-region" className="pl-title">{t(`category.${category}`)}</h2></header>
    <ul className="sy-list">{study?.sets.filter(s=>s.category===category).map(s=>{const own=ownCopy(s,sets,has);return (
     <li key={s.id}><SetRow img={`study/${s.id}.webp`} name={setText(s.name,lang)} items={own?.items} total={s.items.length} onOpen={()=>open({kind:'ready',id:s.id})}/></li>);})}</ul>
   </div>
  </section>
 );
}

/** One set. `set` is the student's (with progress), `ready` the ready-made set it is or came from. */
function SetPage({set,ready}:{set:StudySet|null;ready:ReadySet|null}){
 const t=useT(),lang=useLanguage(),conceptName=useConceptName(),index=useAtlas(s=>s.index)!,cards=useAtlas(s=>s.cards),study=useAtlas(s=>s.study),about=useAtlas(s=>s.about),has=useHas(),art=useArt();
 const {openStudy,openPlay,openSheet,showSet,selectConcept}=useAtlas.getState(),[editing,setEditing]=useState(false);
 const setLabel=useSetLabel(),at=useAtlas(s=>s.studyAt),name=set?setLabel(set.name):setText(ready!.name,lang);
 const ids=useMemo(()=>(set?set.items.map(i=>i.concept):ready!.items).filter(has),[set,ready,has]);
 const playable=useMemo(()=>study?roundSize(playableOf(ids))>=MIN_ROUND:false,[ids,study]);
 const c=set?counts(set.items):null,due=set?dueIn(set,has,today()).length:ids.length,seen=!!set?.items.some(i=>i.seen);
 const mine=()=>set??take(ready!,name,has);
 const exam=set?.exam?new Intl.DateTimeFormat(localeOf(lang),{day:'numeric',month:'long',numberingSystem:'latn'} as Intl.DateTimeFormatOptions).format(new Date(set.exam+'T12:00:00')):'';
 const intro=introOf(about,ready?.id);
 const back=()=>editing?setEditing(false):openStudy(at.kind==='ready'&&ready?{kind:'region',category:ready.category}:{kind:'home'});
 const pick=()=>{openSheet(null);haptic.light();};
 return (
  <section className="pl sy ps" aria-labelledby="sy-set">
   <div className="pl-scroll is-sub">
    <div className="ps-top"><Back onClick={back}/>
     {set&&<button type="button" className="sy-edit" aria-pressed={editing} onClick={()=>{setEditing(v=>!v);haptic.light();}}>{editing?<Check size={18} aria-hidden="true"/>:<Pencil size={17} aria-hidden="true"/>}{t(editing?'review.finish':'study.edit')}</button>}</div>
    <header className="sy-hero"><img src={set?art(set):`study/${ready!.id}.webp`} alt="" draggable={false}/>
     <div><h2 id="sy-set" className="pl-title">{name}</h2><p>{ids.length===1?t('study.item1'):t('study.items',{n:ids.length})}</p>{exam&&<p>{t('study.examOn',{date:exam})}</p>}</div></header>
    {editing&&set?<Edit set={set} onChoose={pick}/>:<>
     {intro?<Intro key={ready!.id} intro={intro} name={ready!.name.en}/>:ready&&!seen&&<p className="sy-desc">{setText(ready.description,lang)}</p>}
     {c&&seen&&<div className="sy-progress"><Bar items={set!.items} label={t('study.progress',{k:c.known,n:set!.items.length})}/>
      <p><span className="is-known"><b>{c.known}</b> {t('study.known')}</span><span className="is-shaky"><b>{c.shaky}</b> {t('study.shaky')}</span><span><b>{c.new}</b> {t('study.newItems')}</span></p></div>}
     {ids.length>0?<>
      <div className="sy-two">
       {playable&&<button type="button" onClick={()=>{openPlay({setup:'find',set:ready&&!set?{kind:'ready',id:ready.id}:{kind:'set',id:set!.id}});haptic.light();}}><Crosshair size={22} aria-hidden="true"/>{t('study.playIt')}</button>}
       <button type="button" onClick={()=>{const id=mine().id;showSet(id);openSheet(null);haptic.light();}}><PersonStanding size={22} aria-hidden="true"/>{t('study.showOnBody')}</button>
      </div>
      <h3 className="sy-h">{t('study.inSet')}</h3>
      <ul className="sy-cards">{ids.map(id=>{
       const x=index.concept(id)!,item=set?.items.find(i=>i.concept===id),view=cardFor(cards,index,id),sub=view?factText(view.card.action,lang):'';
       return <li key={id}><button type="button" className={`sy-card is-${item?status(item):'new'}`} aria-label={t('study.find',{name:conceptName(x)})} onClick={()=>{openSheet(null);selectConcept(x.id,index.atlas.parts[x.parts[0]]?.path??['body',x.id]);haptic.light();}}>
        <i aria-hidden="true">{item&&status(item)==='known'&&<Check size={14} strokeWidth={3.6}/>}</i><span><b>{conceptName(x)}</b>{sub&&<small>{sub}</small>}{item?.note.trim()&&<em>{item.note}</em>}</span></button></li>;})}</ul></>
     :<div className="bd-empty"><GraduationCap size={48} strokeWidth={1.4} aria-hidden="true"/><p>{t('study.emptySet')}</p><button type="button" className="pl-btn is-primary" onClick={pick}><PersonStanding size={20} aria-hidden="true"/>{t('study.choose')}</button></div>}
    </>}
   </div>
   {!editing&&ids.length>0&&<div className="ps-foot"><button type="button" className="pl-go" onClick={()=>learn(mine(),has)}>
    {due?<PlayIcon size={20} fill="currentColor" aria-hidden="true"/>:<RotateCcw size={20} aria-hidden="true"/>}{due?t('study.learn',{n:Math.min(SESSION,due)}):t('study.again')}</button></div>}
  </section>
 );
}

/** Everything that changes a set, kept out of the way of learning it. */
function Edit({set,onChoose}:{set:StudySet;onChoose:()=>void}){
 const t=useT(),conceptName=useConceptName(),index=useAtlas(s=>s.index)!,setLabel=useSetLabel(),st=useStudy.getState(),id=useId(),[name,setName]=useState(()=>setLabel(set.name));
 const remove=(k:number)=>{
  const item=set.items[k],label=conceptName(index.concept(item.concept)!);st.removeItem(set.id,item.concept);haptic.light();
  // Undo puts back the note, but the card starts over like any newly added one.
  toast(t('study.remove',{name:label}),{label:t('study.undo'),run:()=>{const s=useStudy.getState();s.addItem(set.id,item.concept);s.moveItem(set.id,s.sets.find(x=>x.id===set.id)!.items.length-1,k);if(item.note)s.setNote(set.id,item.concept,item.note);}});
 };
 const del=()=>{
  const d=st.deleteSet(set.id);if(!d)return;haptic.medium();
  toast(t('study.deleted',{name:setLabel(d.set.name)}),{label:t('study.undo'),run:()=>useStudy.getState().restoreSet(d.set,d.at)});
 };
 return (
  <div className="sy-editing">
   <label htmlFor={id+'n'}>{t('study.newName')}</label>
   <input id={id+'n'} className="sy-input" value={name} maxLength={80} onChange={e=>{setName(e.target.value);st.renameSet(set.id,e.target.value);}} onBlur={()=>setName(setLabel(useStudy.getState().sets.find(s=>s.id===set.id)?.name??name))}/>
   <label htmlFor={id+'e'}>{t('study.examDate')}</label>
   <input id={id+'e'} className="sy-input" type="date" value={set.exam} onChange={e=>st.setExam(set.id,e.target.value)}/>
   <h3 className="sy-h">{t('study.inSet')}</h3>
   <button type="button" className="pl-btn sy-wide" onClick={onChoose}><Plus size={20} aria-hidden="true"/>{t('study.choose')}</button>
   <ul className="sy-edit-list">{set.items.map((item,k)=>{
    const c=index.concept(item.concept);if(!c)return null;const label=conceptName(c);
    return (
     <li key={item.concept}>
      <div><b>{label}</b>
       <button type="button" aria-label={t('study.moveUp',{name:label})} disabled={k===0} onClick={()=>st.moveItem(set.id,k,k-1)}><ArrowUp size={19}/></button>
       <button type="button" aria-label={t('study.moveDown',{name:label})} disabled={k===set.items.length-1} onClick={()=>st.moveItem(set.id,k,k+1)}><ArrowDown size={19}/></button>
       <button type="button" className="is-remove" aria-label={t('study.remove',{name:label})} onClick={()=>remove(k)}><Trash2 size={18}/></button></div>
      <Note setId={set.id} concept={item.concept} note={item.note} label={label}/>
     </li>);})}</ul>
   {set.items.some(i=>i.seen)&&<button type="button" className="pl-btn sy-wide" onClick={()=>{st.resetProgress(set.id);haptic.light();}}><RotateCcw size={18} aria-hidden="true"/>{t('study.resetProgress')}</button>}
   <button type="button" className="pl-btn sy-wide is-danger" onClick={del}><Trash2 size={18} aria-hidden="true"/>{t('study.delete')}</button>
  </div>
 );
}

/** A note, saved while typing. */
function Note({setId,concept,note,label}:{setId:string;concept:string;note:string;label:string}){
 const t=useT(),[value,setValue]=useState(note);
 useEffect(()=>{if(value===note)return;const h=setTimeout(()=>useStudy.getState().setNote(setId,concept,value),300);return()=>clearTimeout(h);},[value]); // eslint-disable-line react-hooks/exhaustive-deps
 return <textarea className="sy-input" aria-label={`${t('study.note')}: ${label}`} rows={value?Math.min(6,value.split('\n').length+Math.floor(value.length/36)):1} maxLength={2000} placeholder={t('study.notePlaceholder')} value={value}
  onChange={e=>setValue(e.target.value)} onBlur={()=>{if(value!==note)useStudy.getState().setNote(setId,concept,value);}}/>;
}
