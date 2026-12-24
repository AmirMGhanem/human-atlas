import {useEffect, useId, useRef, useState} from 'react';
import {Check, Crosshair, Heart, Layers3, Sparkles, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useT} from '../i18n';
import {buy, loadPlans, restore, usePro, type Plan} from '../pro';
import {MANAGE_URL, PRIVACY_URL, TERMS_URL} from '../links';
import {FREE_PRACTICE, practiceLeft} from '../entitlements';
import {useStudy} from '../study/sets';
import {haptic} from './haptics';
import {toast} from './Toast';
import './pro.css';

/** Body Explorer Pro: what it adds, the two plans (yearly first, with its trial), restore, and the terms Apple requires
 *  next to a subscription. Opened by Settings, the Study home and when today's free practice rounds are used up. */
export default function ProSheet(){
 const t=useT();
 const open=useAtlas(s=>s.sheet==='pro');
 const openSheet=useAtlas(s=>s.openSheet);
 const {pro,available,loading,plans,busy}=usePro();
 const practice=useStudy(s=>s.practice);
 const [pick,setPick]=useState<Plan['kind']>('annual');
 const titleId=useId();
 const sheetRef=useRef<HTMLDivElement>(null);
 const limited=open&&practiceLeft()===0;
 void practice;

 useEffect(()=>{
  if(!open)return;
  sheetRef.current?.focus();
  if(!available&&!loading)void loadPlans();
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')openSheet(null);};
  document.addEventListener('keydown',onKey);return ()=>document.removeEventListener('keydown',onKey);
 },[open]); // eslint-disable-line react-hooks/exhaustive-deps
 if(!open)return null;

 const plan=plans.find(p=>p.kind===pick)??plans[0]??null;
 const purchase=async()=>{
  if(!plan)return;haptic.medium();
  const r=await buy(plan);
  if(r==='done'){toast(t('pro.thanks'));openSheet(null);}
  else if(r==='failed')toast(t('pro.failed'));
 };
 const doRestore=async()=>{
  haptic.light();
  const r=await restore();
  if(r===true){toast(t('pro.restored'));openSheet(null);}
  else if(r===false)toast(t('pro.nothingToRestore'));
  else toast(t('pro.unavailable'));
 };

 return (
  <>
   <button type="button" className="st-backdrop" aria-label={t('pro.close')} tabIndex={-1} onClick={()=>openSheet(null)}/>
   <div ref={sheetRef} className="st-sheet pro-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
    <header className="st-head">
     <span className="as-spacer" aria-hidden="true"/>
     <h2 id={titleId} className="st-title">{t('pro.title')}</h2>
     <button type="button" className="st-icon-btn" aria-label={t('pro.close')} onClick={()=>openSheet(null)}><X size={22}/></button>
    </header>
    <div className="st-body pro-body">
     <div className="pro-hero">
      <span className="pro-badge" aria-hidden="true"><Sparkles size={26}/></span>
      <p className="pro-headline">{t('pro.headline')}</p>
      {limited&&!pro&&<p className="pro-limit">{t('pro.limit',{n:FREE_PRACTICE})}</p>}
     </div>
     <ul className="pro-benefits">
      <li><Crosshair size={20} aria-hidden="true"/><span>{t('pro.benefit1')}</span></li>
      <li><Layers3 size={20} aria-hidden="true"/><span>{t('pro.benefit2')}</span></li>
      <li><Heart size={20} aria-hidden="true"/><span>{t('pro.benefit3')}</span></li>
     </ul>

     {pro?(
      <div className="pro-active" role="status">
       <Check size={22} aria-hidden="true"/><p>{t('pro.active')}</p>
       <a className="sd-btn" href={MANAGE_URL} target="_blank" rel="noreferrer">{t('pro.manage')}</a>
      </div>
     ):available&&plan?(
      <>
       <div className="pro-plans" role="radiogroup" aria-label={t('pro.title')}>
        {plans.map(p=>(
         <button key={p.kind} type="button" role="radio" aria-checked={p.kind===plan.kind} className="pro-plan" onClick={()=>{setPick(p.kind);haptic.light();}}>
          <span className="pro-plan-top">
           <span className="pro-plan-name">{p.kind==='annual'?t('pro.annual'):t('pro.monthly')}</span>
           {p.kind==='annual'&&<span className="pro-plan-best">{t('pro.best')}</span>}
          </span>
          <span className="pro-plan-price">{p.kind==='annual'?t('pro.perYear',{price:p.price}):t('pro.perMonth',{price:p.price})}</span>
          <span className="pro-plan-sub">
           {p.trialDays?t('pro.trial',{n:p.trialDays}):''}
           {p.trialDays&&p.perMonth?' · ':''}
           {p.perMonth?t('pro.annualEq',{price:p.perMonth}):''}
          </span>
         </button>
        ))}
       </div>
       <button type="button" className="sd-btn is-primary pro-cta" disabled={!!busy} aria-busy={busy==='buy'} onClick={purchase}>
        {plan.trialDays?t('pro.ctaTrial'):t('pro.cta')}
       </button>
       {plan.trialDays&&<p className="pro-fine">{t('pro.trialThen',{n:plan.trialDays,price:plan.price})}</p>}
      </>
     ):(
      <div className="pro-unavailable" role="status">
       <p>{loading?'…':t('pro.unavailable')}</p>
       {!loading&&<button type="button" className="sd-btn" onClick={()=>void loadPlans()}>{t('pro.retry')}</button>}
      </div>
     )}

     {!pro&&<button type="button" className="sd-textbtn pro-restore" disabled={!!busy} onClick={doRestore}>{t('pro.restore')}</button>}
     <p className="pro-legal">{t('pro.legal')}</p>
     <p className="pro-links">
      <a href={TERMS_URL} target="_blank" rel="noreferrer">{t('pro.terms')}</a>
      <a href={PRIVACY_URL} target="_blank" rel="noreferrer">{t('pro.privacy')}</a>
     </p>
    </div>
   </div>
  </>
 );
}
