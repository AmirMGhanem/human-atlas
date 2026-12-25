import {useEffect, useId, useMemo, useState} from 'react';
import {Check, ChevronRight, Lock, Pencil, Target} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {setText, type SetCategory} from '../study/data';
import {today} from '../study/leitner';
import {useLanguage, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {examsLeft, planOpen, FREE_SPOTS, unlimited} from '../entitlements';
import {openPro} from '../offer';
import {usePro} from '../pro';
import {learnReady} from '../ui/StudyPage';
import {examDay, type Task} from './planner';
import {CATEGORIES, useExam} from './store';
import {dateText, dayDate, practise, taskDone, useByKey, useKnown, useOwn, usePlan, useWeakSpots} from './use';
import {keyOf} from './knowledge';
import {nameOf} from '../play/start';
import {Back} from './ExamHome';
import './exam.css';

/** Today's tasks, fixed the first time they are seen each day. */
export function useToday(){
 const known=useKnown(),plan=usePlan(known),own=useOwn(),day=today(),access=usePro();
 const {todays,date,scope,practised,exams,hydrated,planStart}=useExam(),of=`${date} ${scope.join()}`;
 const fresh=plan?.days[0]?.tasks,fixed=todays?.day===day&&todays.of===of?todays.tasks:null;
 useEffect(()=>{if(hydrated&&fresh&&!fixed)useExam.getState().set({todays:{day,of,tasks:fresh}});},[hydrated,fresh,fixed,day,of]);
 // No exam is asked for when this month's free one was taken earlier.
 const took=exams.some(e=>today(new Date(e.at))===day),tasks=(fixed??fresh??[]).filter(t=>t.kind!=='exam'||took||examsLeft(access,exams)!==0);
 const list=tasks.map(task=>({task,done:taskDone(task,{day,own,practised,exams})}));
 return {plan,known,open:planOpen(day,planStart,access),list,left:list.filter(x=>!x.done).length};
}

/** The days up to the exam. */
export default function PlanPage(){
 const t=useT(),lang=useLanguage(),date=useExam(s=>s.date),start=useExam(s=>s.planStart),access=usePro(),{plan,list,open,left}=useToday(),[editing,setEditing]=useState(false);
 const day=today(),exam=examDay(date),passed=exam!==null&&exam<day;
 if(!date||editing||passed)return (
  <section className="pl sy ps" aria-labelledby="pn-title"><div className="pl-scroll is-sub"><div className="ps-top"><Back/></div>
   <header className="pl-head"><h2 id="pn-title" className="pl-title">{t('plan.title')}</h2></header>
   <p className="sy-desc">{t(passed?'plan.passed':'ex.askBody')}</p>
   <ExamForm onDone={()=>setEditing(false)}/></div></section>);
 return (
  <section className="pl sy" aria-labelledby="pn-title">
   <div className="pl-scroll is-sub">
    <div className="ps-top"><Back/><button type="button" className="sy-edit" onClick={()=>{setEditing(true);haptic.light();}}><Pencil size={17} aria-hidden="true"/>{t('study.edit')}</button></div>
    <header className="pn-head"><h2 id="pn-title" className="pl-title">{plan&&plan.left>0?t('ex.inDays',{n:plan.left}):t('ex.today')}</h2><p>{dateText(lang,dayDate(exam!),{weekday:'long',day:'numeric',month:'long'})}</p></header>
    {plan&&plan.left>0&&<>
     <h3 className="sy-h">{t('plan.today')}</h3>
     {!open?<Locked first/>:left===0?<div className="sy-now is-done"><span className="sy-tick" aria-hidden="true"><Check size={30} strokeWidth={3.2}/></span><span className="sy-now-text"><span className="sy-now-title">{t('study.allDone')}</span><span className="sy-now-sub">{t('plan.adapts')}</span></span></div>:null}
     {open&&<ul className="sy-list">{list.map((x,i)=><li key={i}><TaskRow task={x.task} done={x.done}/></li>)}</ul>}
     <ol className="pn-days">{plan.days.slice(1).map((d,i)=>{
      const free=planOpen(d.day,start,access);
      // One lock for everything that follows the free days.
      if(!free)return i===0||planOpen(d.day-1,start,access)?<li key={d.day} className="pn-lock">{open&&<Locked/>}</li>:null;
      return <li key={d.day}><span className="pn-date"><b>{i===0?t('plan.tomorrow'):dateText(lang,dayDate(d.day),{weekday:'short',day:'numeric',month:'short'})}</b></span>
       <ul>{d.tasks.map((task,k)=><li key={k}><TaskName task={task}/></li>)}</ul></li>;})}
      <li className="pn-exam"><span className="pn-date"><b>{dateText(lang,dayDate(exam!),{weekday:'short',day:'numeric',month:'short'})}</b></span><p>{t('plan.examDay')}</p></li></ol></>}
   </div>
  </section>
 );
}

function Locked({first}:{first?:boolean}){
 const t=useT();
 return <button type="button" className="mp-lock" onClick={()=>{haptic.light();openPro('plan');}}><Lock size={18} aria-hidden="true"/><span><b>{t(first?'plan.goOn':'plan.rest')}</b><small>{t('plan.lockBody')}</small></span></button>;
}

function TaskName({task}:{task:Task}){
 const t=useT(),lang=useLanguage(),study=useAtlas(s=>s.study),set=task.kind==='learn'?study?.sets.find(s=>s.id===task.set):null;
 return <>{task.kind==='weak'?t('plan.weak'):task.kind==='exam'?t('ex.title'):set?setText(set.name,lang):''}</>;
}
/** A task of today: tap to do it. */
export function TaskRow({task,done}:{task:Task;done:boolean}){
 const t=useT(),lang=useLanguage(),study=useAtlas(s=>s.study),known=useKnown(),spots=useWeakSpots(known),byKey=useByKey(),open=useAtlas(s=>s.openStudy),access=usePro();
 const areas=useExam(s=>s.scope);
 const weak=useMemo(()=>{
  // Weak spots first; when there are few, what is still being learned, then something new from the exam's areas.
  const next=[...known].filter(([,l])=>l==='learning').flatMap(([k])=>byKey.get(k)?.slice(0,1)??[]);
  const fresh=(study?.sets??[]).filter(s=>!areas.length||areas.includes(s.category)).flatMap(s=>s.items).filter(id=>!known.has(keyOf(nameOf(id))));
  const first=spots.map(s=>s.id);
  return unlimited(access)?[...first,...next,...fresh].slice(0,10):first.length?first.slice(0,FREE_SPOTS):[...next,...fresh].slice(0,5);
 },[known,spots,byKey,study,areas,access]);
 const go=()=>{haptic.medium();if(task.kind==='exam')open({kind:'exam'});else if(task.kind==='weak')practise(weak);else learnReady(task.set,lang,task.n);};
 return (
  <button type="button" className={`sy-row pn-task${done?' is-done':''}`} onClick={go}>
   {task.kind==='learn'?<img src={`study/${task.set}.webp`} alt="" draggable={false}/>:<span className="sy-plus" aria-hidden="true">{task.kind==='weak'?<Target size={26}/>:<span className="ex-hero-pin is-tiny"><b>1</b><i/></span>}</span>}
   <span className="sy-row-text"><b><TaskName task={task}/></b><span>{done?t('plan.done'):task.kind==='learn'?t('study.learn',{n:task.n}):t(task.kind==='weak'?'plan.weakSub':'ex.sub')}</span></span>
   {done?<span className="pn-check" aria-hidden="true"><Check size={16} strokeWidth={3.6}/></span>:<ChevronRight size={20} className="ico-flip" aria-hidden="true"/>}
  </button>
 );
}

const iso=(day:number)=>new Date(day*864e5).toISOString().slice(0,10);
/** The date of the exam and what it is on. */
export function ExamForm({onDone}:{onDone?:()=>void}){
 const t=useT(),id=useId(),saved=useExam(),sets=useStudy(s=>s.sets),day=today();
 // A date already given to a study set is a good first guess.
 const guess=sets.map(s=>s.exam).filter(e=>(examDay(e)??0)>day).sort()[0]??'',old=examDay(saved.date);
 const [date,setDate]=useState(old!==null&&old>=day?saved.date:guess),[scope,setScope]=useState<SetCategory[]>(saved.scope),d=examDay(date),ok=d!==null&&d>day;
 const toggle=(c:SetCategory)=>{setScope(s=>s.includes(c)?s.filter(x=>x!==c):[...s,c]);haptic.light();};
 return (
  <form className="sy-form ex-form" onSubmit={e=>{e.preventDefault();if(!ok)return;saved.setExam(date,scope);haptic.medium();onDone?.();}}>
   <label htmlFor={id}>{t('study.examDate')}</label>
   <input id={id} type="date" className="sy-input" value={date} min={iso(day+1)} onChange={e=>setDate(e.target.value)}/>
   <span className="ex-label" id={id+'s'}>{t('ex.on')}</span>
   <div className="ps-chips ex-chips" role="group" aria-labelledby={id+'s'}><button type="button" className="ps-chip" aria-pressed={!scope.length} onClick={()=>{setScope([]);haptic.light();}}>{t('topic.all')}</button>
    {CATEGORIES.map(c=><button key={c} type="button" className="ps-chip" aria-pressed={scope.includes(c)} onClick={()=>toggle(c)}>{t(`category.${c}`)}</button>)}</div>
   <button type="submit" className="pl-go" disabled={!ok}>{t('plan.make')}</button>
   {saved.date&&<button type="button" className="pl-btn sy-wide" onClick={()=>{saved.setExam('',scope);haptic.light();onDone?.();useAtlas.getState().openStudy();}}>{t('plan.remove')}</button>}
  </form>
 );
}
