import {useEffect, useId, useMemo, useRef, useState} from 'react';
import {BellRing, Check, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useLanguage, useT} from '../i18n';
import {buy, loadPlans, manageOpened, restore, usePro, type Plan} from '../pro';
import {closeOffer} from '../offer';
import {MANAGE_URL, PRIVACY_URL, TERMS_URL} from '../links';
import {FREE_ROOMS, nextFreeExam, examsLeft} from '../entitlements';
import {examDay} from '../exam/planner';
import {bodyPicture} from '../exam/picture';
import {useExam} from '../exam/store';
import {dateText, dayDate, tintOf, useByKey, useKnown} from '../exam/use';
import {keyOf, type Known} from '../exam/knowledge';
import {nameOf} from '../play/start';
import {remindTrial, trialReminderAt} from '../reminders';
import {today} from '../study/leitner';
import {haptic} from './haptics';
import {toast} from './Toast';
import './pro.css';

/** Shown on the example body when there is nothing to say about the student's own yet. */
const EXAMPLE:readonly [string,Known][]=[['forearm-flexors','weak'],['neck-muscles','weak'],['leg-muscles','weak'],['shoulder-muscles','learning'],['breathing-muscles','learning'],['arm-muscles','known'],['thigh-muscles','known'],['back-muscles','known']];

/** Body Explorer Pro: the student's own weak spots, what Pro adds, two plans, what will be charged and when. */
export default function ProSheet(){const from=usePro(s=>s.showing);return from?<ProScreen/>:null;}

function ProScreen(){
 const t=useT(),lang=useLanguage(),{pro,gift,available,loading,plans,busy,trialEnds,showing}=usePro();
 const [pick,setPick]=useState<Plan['kind']>('annual'),[bought,setBought]=useState(false),titleId=useId(),sheet=useRef<HTMLDivElement>(null);
 const exams=useExam(s=>s.exams),date=examDay(useExam(s=>s.date)),plan=plans.find(p=>p.kind===pick)??plans[0]??null;
 useEffect(()=>{
  sheet.current?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();closeOffer();}};
  // Before the screens underneath, which also listen for Escape.
  window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
 },[]);
 // The country turned out to be one where Pro is a gift: no price may stay on screen.
 if(gift)return null;

 const trialEnd=plan?.trialDays?new Date(Date.now()+plan.trialDays*864e5):null;
 const purchase=async()=>{
  if(!plan)return;haptic.medium();const r=await buy(plan);
  if(r==='done'){haptic.medium();setBought(true);}else if(r==='failed')toast(t('pro.failed'));
 };
 const doRestore=async()=>{
  haptic.light();const r=await restore();
  toast(t(r===true?'pro.restored':r===false?'pro.nothingToRestore':'pro.unavailable'));if(r)closeOffer();
 };
 const why=showing==='rooms'?t('pro.whyRooms',{n:FREE_ROOMS}):showing==='exam'&&examsLeft({pro,gift,available},exams)===0?t('pro.whyExam',{date:dateText(lang,nextFreeExam())}):null;
 return (
  <>
   <button type="button" className="st-backdrop pro-backdrop" aria-label={t('pro.close')} tabIndex={-1} onClick={closeOffer}/>
   <div ref={sheet} className="pro" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
    <button type="button" className="pl-round pro-x" aria-label={t('pro.close')} onClick={()=>{closeOffer();haptic.light();}}><X size={21}/></button>
    <div className="pro-scroll">
     <header className="pro-hero"><Body/>
      <div><p className="pro-name">{t('pro.title')}</p><h2 id={titleId}>{t(pro?'pro.have':'pro.headline')}</h2>{!pro&&date!==null&&date>today()&&<p className="pro-date">{t('ex.inDays',{n:date-today()})}</p>}</div></header>
     {why&&!pro&&<p className="pro-why">{why}</p>}
     <ul className="pro-list">{(['pro.b1','pro.b2','pro.b3','pro.b4'] as const).map(k=><li key={k}><i aria-hidden="true"><Check size={15} strokeWidth={3.6}/></i>{t(k)}</li>)}</ul>
     {pro?<>
      {trialEnds&&<TrialNote ends={trialEnds} asked={bought}/>}
      {!bought&&<a className="pl-btn pro-manage" onClick={manageOpened} href={MANAGE_URL} target="_blank" rel="noreferrer">{t('pro.manage')}</a>}
     </>:available&&plan?<div className="pro-plans" role="radiogroup" aria-label={t('pro.title')}>{plans.map(p=>(
      <button key={p.kind} type="button" role="radio" aria-checked={p.kind===plan.kind} className="pro-plan" onClick={()=>{setPick(p.kind);haptic.light();}}>
       <i aria-hidden="true"/><span><b>{t(p.kind==='annual'?'pro.annual':'pro.monthly')}</b>{p.kind==='annual'&&p.perMonth&&<small>{t('pro.annualEq',{price:p.perMonth})}</small>}</span>
       <span className="pro-price"><b><bdi>{p.price}</bdi></b>{p.trialDays&&<small>{t('pro.trial',{n:p.trialDays})}</small>}</span></button>))}</div>
     :<div className="pro-off" role="status"><p>{loading?'…':t('pro.unavailable')}</p>{!loading&&<button type="button" className="pl-btn" onClick={()=>void loadPlans()}>{t('pro.retry')}</button>}</div>}
     {!pro&&<><p className="pro-free">{t('pro.stayFree')}</p><p className="pro-legal">{t('pro.legal')}</p></>}
     <p className="pro-links">{!pro&&<button type="button" disabled={!!busy} onClick={doRestore}>{t('pro.restore')}</button>}<a href={TERMS_URL} target="_blank" rel="noreferrer">{t('pro.terms')}</a><a href={PRIVACY_URL} target="_blank" rel="noreferrer">{t('pro.privacy')}</a></p>
    </div>
    {(bought||!pro&&available&&plan)&&<div className="pro-foot">
     {bought?<button type="button" className="pl-go" onClick={closeOffer}>{t('pro.go')}</button>:<>
      <button type="button" className="pl-go" disabled={!!busy} aria-busy={busy==='buy'} onClick={purchase}>{plan!.trialDays?t('pro.ctaTrial',{n:plan!.trialDays}):t('pro.cta')}</button>
      <p>{trialEnd?t('pro.trialThen',{date:dateText(lang,trialEnd),price:plan!.price}):t(plan!.kind==='annual'?'pro.thenYear':'pro.thenMonth',{price:plan!.price})}</p></>}
    </div>}
   </div>
  </>
 );
}

/** The body with the student's weak spots in red, or a marked example. */
function Body(){
 const t=useT(),known=useKnown(),byKey=useByKey(),index=useAtlas(s=>s.index),study=useAtlas(s=>s.study);
 const own=useMemo(()=>[...known.values()].includes('weak'),[known]);
 const src=useMemo(()=>{
  if(!index||!study||!bodyPicture.take)return null;
  const map=own?known:new Map(EXAMPLE.flatMap(([id,l])=>(study.sets.find(s=>s.id===id)?.items??[]).map(i=>[keyOf(nameOf(i)),l] as const)));
  return bodyPicture.take(tintOf(map,byKey,id=>index.concept(id)?.parts??[]),440,900);
 },[index,study,own,known,byKey]);
 if(!src)return null;
 return <figure className="pro-body"><img src={src} alt=""/><figcaption>{t(own?'pro.yourBody':'pro.example')}</figcaption></figure>;
}

/** How long the trial runs, and a reminder before it ends for those who want one. */
function TrialNote({ends,asked}:{ends:number;asked:boolean}){
 const t=useT(),lang=useLanguage(),on=useExam(s=>s.trialReminder),at=trialReminderAt(ends),[denied,setDenied]=useState(false);
 const ask=async()=>{haptic.light();if(!await remindTrial())setDenied(true);};
 return (
  <div className="pro-trial" role="status"><p>{t('pro.trialEnds',{date:dateText(lang,ends)})}</p>
   {at&&(on?<p className="is-on"><Check size={17} aria-hidden="true"/>{t('pro.remindOn',{date:dateText(lang,at)})}</p>
    :denied?<p>{t('remind.denied')}</p>
    :<button type="button" className={`pl-btn${asked?' is-primary':''}`} onClick={ask}><BellRing size={18} aria-hidden="true"/>{t('pro.remind')}</button>)}</div>
 );
}
