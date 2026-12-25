import {useMemo, useState} from 'react';
import {ArrowLeft, Eye, Lock, MapPin, Play as PlayIcon, Timer} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {setText} from '../study/data';
import {useLanguage, useSetLabel, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {toast} from '../ui/Toast';
import {Segment} from '../play/SetupScreen';
import {unlockSound} from '../play/sound';
import {examsLeft, nextFreeExam} from '../entitlements';
import {openPro} from '../offer';
import {usePro} from '../pro';
import {MIN_STATIONS, percent, SIZES, STATION_MS, type Scope} from './practical';
import {examSize, startExam} from './run';
import {CATEGORIES, useExam} from './store';
import {dateText} from './use';
import {Ring} from './ExamResult';
import OfferCard from './OfferCard';
import './exam.css';

const Back=()=>{const t=useT(),open=useAtlas(s=>s.openStudy);return <button type="button" className="pl-round" aria-label={t('study.back')} onClick={()=>{open();haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button>;};
export {Back};

/** Before an exam: how it works, what it is on, how long. And the exams so far. */
export default function ExamHome(){
 const t=useT(),lang=useLanguage(),setLabel=useSetLabel(),study=useAtlas(s=>s.study),sets=useStudy(s=>s.sets);
 const exams=useExam(s=>s.exams),mine=useExam(s=>s.scope),access=usePro(),left=examsLeft(access,exams);
 const [scope,setScope]=useState<Scope>(mine.length===1?`cat:${mine[0]}`:'all'),[n,setN]=useState<number>(20);
 const own=useMemo(()=>sets.filter(s=>examSize(`set:${s.id}`)>=MIN_STATIONS).slice(0,8),[sets,study]); // eslint-disable-line react-hooks/exhaustive-deps
 const size=useMemo(()=>examSize(scope),[scope,study,sets]); // eslint-disable-line react-hooks/exhaustive-deps
 const count=Math.min(n,size),last=exams[0],chip=(v:Scope,label:string)=><button key={v} type="button" className="ps-chip" aria-pressed={scope===v} onClick={()=>{setScope(v);haptic.light();}}>{label}</button>;
 const scopeName=(s:Scope)=>s==='all'?t('topic.all'):s.startsWith('cat:')?t(`category.${s.slice(4)}` as 'category.trunk'):setLabel(sets.find(x=>x.id===s.slice(4))?.name??t('home.mySets'));
 const start=()=>{unlockSound();if(startExam(scope,n))haptic.medium();else toast(t('game.unavailable'));};
 return (
  <section className="pl sy ps" aria-labelledby="ex-home">
   <div className="pl-scroll">
    <div className="ps-top"><Back/></div>
    <header className="ex-hero"><span className="ex-hero-pin" aria-hidden="true"><b>1</b><i/></span><h2 id="ex-home" className="pl-title">{t('ex.title')}</h2></header>
    <ul className="ex-rules">
     <li><MapPin size={20} aria-hidden="true"/>{t('ex.rule1')}</li><li><Timer size={20} aria-hidden="true"/>{t('ex.rule2')}</li><li><Eye size={20} aria-hidden="true"/>{t('ex.rule3')}</li>
    </ul>
    <h3 className="ps-h">{t('ex.on')}</h3>
    <div className="ps-chips ex-chips" role="group" aria-label={t('ex.on')}>{chip('all',t('topic.all'))}{CATEGORIES.map(c=>chip(`cat:${c}`,t(`category.${c}`)))}{own.map(s=>chip(`set:${s.id}`,setLabel(s.name)))}</div>
    <h3 className="ps-h">{t('ex.howMany')}</h3>
    <Segment value={SIZES.find(x=>x>=count)??SIZES[0]} options={SIZES.map((v,i)=>({v,label:String(Math.min(v,size)),off:i>0&&size<=SIZES[i-1]}))} onPick={v=>{setN(v);haptic.light();}}/>
    {last&&<><h3 className="sy-h">{t('ex.past')}</h3>
     {last.weak&&<OfferCard from="exam"/>}
     <ul className="ex-past">{exams.slice(0,12).map(e=>{const weak=e.weak&&study?.sets.find(s=>s.id===e.weak);return (
      <li key={e.at}><Ring pct={percent(e)} small/><span><b>{scopeName(e.scope)}</b><small>{dateText(lang,e.at)} · {t('ex.score',{k:e.right,n:e.total})}</small>{weak&&<small>{t('ex.weak')} {setText(weak.name,lang)}</small>}</span></li>);})}</ul></>}
   </div>
   <div className="ps-foot">
    {left!==null&&<p className="ps-left">{left?t('ex.freeLeft'):t('ex.freeNext',{date:dateText(lang,nextFreeExam())})}</p>}
    {left===0?<button type="button" className="pl-go" onClick={()=>{haptic.light();openPro('exam');}}><Lock size={19} aria-hidden="true"/>{t('ex.unlimited')}</button>
     :<button type="button" className="pl-go" onClick={start} disabled={size<MIN_STATIONS}><PlayIcon size={21} fill="currentColor" aria-hidden="true"/>{t('ex.start')}<span className="pl-go-meta"><Timer size={17} aria-hidden="true"/>{t('ex.minutes',{n:Math.ceil(count*STATION_MS/60_000)})}</span></button>}
   </div>
  </section>
 );
}
