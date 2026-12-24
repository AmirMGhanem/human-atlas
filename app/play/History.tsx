import {useMemo, useState} from 'react';
import {ArrowLeft, BookmarkPlus, Check, ChevronDown, History as HistoryIcon, Star} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {today} from '../study/leitner';
import {isMissesSet, useConceptName, useLanguage, useT} from '../i18n';
import {localeOf} from '../languages';
import {haptic} from '../ui/haptics';
import {toast} from '../ui/Toast';
import {pastRounds, usePlay} from './progress';
import {artOf} from './art';
import {compact, listed} from './format';

/** Every round played, by day, with what was missed in it. */
export default function History(){
 const t=useT(),lang=useLanguage(),open=useAtlas(s=>s.openPlay);
 const history=usePlay(s=>s.history),rounds=usePlay(s=>s.rounds),right=usePlay(s=>s.right),combo=usePlay(s=>s.bestCombo),log=useStudy(s=>s.dailyLog);
 const days=useMemo(()=>{
  const out:{day:number;list:ReturnType<typeof pastRounds>}[]=[];
  for(const p of pastRounds(history,log)){const day=today(new Date(p.at));if(out.at(-1)?.day!==day)out.push({day,list:[]});out.at(-1)!.list.push(p);}
  return out;
 },[history,log]);
 const label=(day:number)=>{
  const ago=today()-day,loc=localeOf(lang);
  return ago<2?new Intl.RelativeTimeFormat(loc,{numeric:'auto'}).format(-ago,'day'):new Intl.DateTimeFormat(loc,{weekday:'long',day:'numeric',month:'long',timeZone:'UTC',numberingSystem:'latn'} as Intl.DateTimeFormatOptions).format(new Date(day*864e5));
 };
 return (
  <section className="pl hi" aria-labelledby="hi-title">
   <div className="pl-scroll">
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('play.back')} onClick={()=>{open('home');haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button></div>
    <h2 id="hi-title" className="pl-title">{t('history.title')}</h2>
    {!days.length?<div className="bd-empty is-tall"><HistoryIcon size={52} strokeWidth={1.3} aria-hidden="true"/><p>{t('history.empty')}</p></div>:<>
     <ul className="hi-facts">
      <li><b>{compact(rounds,lang)}</b><span>{t('history.rounds',{n:rounds})}</span></li>
      <li><b>{compact(right,lang)}</b><span>{t('history.right',{n:right})}</span></li>
      <li><b>{combo}</b><span>{t('play.factCombo')}</span></li>
     </ul>
     {days.map(d=><section key={d.day}><h3 className="hi-day">{label(d.day)}</h3><ul className="hi-list">{d.list.map((p,i)=><Item key={p.at+':'+i} p={p}/>)}</ul></section>)}
    </>}
   </div>
  </section>
 );
}

function Item({p}:{p:ReturnType<typeof pastRounds>[number]}){
 const t=useT(),lang=useLanguage(),index=useAtlas(s=>s.index),conceptName=useConceptName(),[open,setOpen]=useState(false),[saved,setSaved]=useState(false);
 const missed=p.missed.filter(id=>index?.concept(id)),score='score' in p?p.score:null;
 const save=()=>{
  const st=useStudy.getState(),name=t('play.missesSet'),set=st.sets.find(s=>isMissesSet(s.name))?.id??st.createSet(name);
  for(const id of missed)useStudy.getState().addItem(set,id);
  setSaved(true);haptic.medium();toast(t('play.missesSaved',{name}));
 };
 const row=<>
  <span className="hi-art" aria-hidden="true"><img src={artOf(p.mode==='daily'?'find':p.mode)} alt=""/></span>
  <span className="hi-text"><b>{t(`mode.${p.mode}`)}</b><span>{listed([t('game.score',{k:p.right,n:p.total}),...(p.mode!=='daily'&&p.topic!=='all'?[t(p.topic==='set'?'history.set':`topic.${p.topic}`)]:[])],lang)}</span></span>
  <span className="hi-end">{score!==null&&<span className="hi-score">{compact(score,lang)}</span>}
   <span className="hi-stars" role="img" aria-label={t('play.stars',{n:p.stars})}>{[0,1,2].map(i=><Star key={i} size={14} fill="currentColor" className={i<p.stars?'is-lit':''}/>)}</span></span>
 </>;
 return (
  <li className={`hi-item is-${p.mode}`}>
   {missed.length?<button type="button" className="hi-row" aria-expanded={open} onClick={()=>{setOpen(v=>!v);haptic.light();}}>{row}<ChevronDown size={18} className="hi-more" aria-hidden="true"/></button>:<div className="hi-row">{row}</div>}
   {open&&<div className="hi-missed"><p><b>{t('history.missed')}</b> {listed(missed.map(id=>conceptName(index!.concept(id)!)),lang)}</p>
    <button type="button" className="pl-btn" disabled={saved} onClick={save}>{saved?<Check size={18} aria-hidden="true"/>:<BookmarkPlus size={18} aria-hidden="true"/>}{t(saved?'play.saved':'play.saveMisses')}</button></div>}
  </li>
 );
}
