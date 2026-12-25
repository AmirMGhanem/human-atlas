import {useEffect, useMemo, useState} from 'react';
import {BookmarkPlus, Check, ChevronRight, RotateCcw, Target, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {setText} from '../study/data';
import {clock} from '../study/game';
import {isMissesSet, useConceptName, useLanguage, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {toast} from '../ui/Toast';
import {sound} from '../play/sound';
import {goodMoment} from '../rating';
import {examsLeft, unlimited} from '../entitlements';
import {usePro} from '../pro';
import {areaScores, percent} from './practical';
import {closeExam, examAreas, lookAt, useRun, type Run} from './run';
import {practise} from './use';
import OfferCard from './OfferCard';

/** The marked exam: the score, the weak area and what to do about it, then every pin. */
export default function ExamResult({run}:{run:Run}){
 const t=useT(),lang=useLanguage(),conceptName=useConceptName(),index=useAtlas(s=>s.index)!;
 const r=run.result!,pct=percent(r),areas=useMemo(()=>areaScores(run.stations,run.picked,examAreas()),[run.id]); // eslint-disable-line react-hooks/exhaustive-deps
 const name=(id:string)=>{const s=examAreas().find(a=>a.id===id);return s?setText(s.name,lang):'';};
 const access=usePro(),[saved,setSaved]=useState(false),missed=r.missed;
 useEffect(()=>{sound.done();if(pct>=80)goodMoment();},[pct]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')closeExam();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[]);
 const save=()=>{
  const st=useStudy.getState(),label=t('play.missesSet'),set=st.sets.find(s=>isMissesSet(s.name))?.id??st.createSet(label);
  for(const id of missed)useStudy.getState().addItem(set,id);
  setSaved(true);haptic.medium();toast(t('play.missesSaved',{name:label}));
 };
 return (
  <section className="pl rs sy ex-result" aria-labelledby="ex-result">
   <div className="pl-scroll">
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('game.finish')} onClick={()=>{closeExam();haptic.light();}}><X size={21}/></button></div>
    <h2 id="ex-result" className="ex-kicker">{t('ex.result')}</h2>
    <Ring pct={pct}/>
    <p className="ex-sum">{t('ex.score',{k:r.right,n:r.total})} · {clock(r.ms)}</p>
    <p className="ex-weak">{r.weak?<><Target size={21} aria-hidden="true"/><span>{t('ex.weak')} <b>{name(r.weak)}</b></span></>:<b>{t('ex.perfect')}</b>}</p>
    {missed.length>0&&unlimited(access)&&<button type="button" className="pl-go ex-fix" onClick={()=>{useRun.setState({run:null});if(!practise(missed))closeExam();haptic.medium();}}>{t('ex.practise')}</button>}
    {missed.length>0&&<OfferCard from="exam"/>}
    {areas.length>1&&<><h3 className="sy-h">{t('ex.byArea')}</h3>
     <ul className="ex-areas">{areas.map(a=><li key={a.id}><span><b>{name(a.id)}</b><bdi>{a.right}/{a.total}</bdi></span><i aria-hidden="true"><i style={{width:`${a.right/a.total*100}%`}}/></i></li>)}</ul></>}
    <div className="rs-list">
     <div className="rs-list-head"><h3 className="ps-h">{t('play.answers')}</h3>
      {missed.length>0&&<button type="button" className="rs-save" disabled={saved} onClick={save}>{saved?<Check size={17} aria-hidden="true"/>:<BookmarkPlus size={17} aria-hidden="true"/>}{t(saved?'play.saved':'play.saveMisses')}</button>}</div>
     <ol className="ex-list">{run.stations.map((s,i)=>{
      const c=index.concept(s.id),p=run.picked[i],ok=p===s.id,mine=p?index.concept(p):null;
      return <li key={s.id}><button type="button" onClick={()=>{lookAt(i);haptic.light();}}>
       <span className={`ex-mark ${ok?'is-ok':'is-no'}`} role="img" aria-label={t(ok?'play.right':'ex.wrong')}>{ok?<Check size={15} strokeWidth={3.4}/>:<X size={15} strokeWidth={3.4}/>}</span>
       <span className="ex-item"><b>{c?conceptName(c):''}</b>{!ok&&<small>{mine?t('ex.yours',{name:conceptName(mine)}):t('ex.none')}</small>}</span>
       <ChevronRight size={18} className="ico-flip" aria-hidden="true"/></button></li>;})}</ol>
    </div>
   </div>
   <div className="ps-foot"><button type="button" className="pl-btn ex-again" onClick={()=>{closeExam();haptic.light();}}>{examsLeft(access)===0?t('game.finish'):<><RotateCcw size={18} aria-hidden="true"/>{t('ex.again')}</>}</button></div>
  </section>
 );
}

export function Ring({pct,small}:{pct:number;small?:boolean}){
 const r=52,c=2*Math.PI*r;
 return (
  <div className={`ex-ring${small?' is-small':''}`} role="img" aria-label={`${pct}%`}>
   <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r={r}/><circle cx="60" cy="60" r={r} className="is-on" strokeDasharray={`${pct/100*c} ${c}`} transform="rotate(-90 60 60)"/></svg>
   <b><bdi>{pct}%</bdi></b>
  </div>
 );
}
