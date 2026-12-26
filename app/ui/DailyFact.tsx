import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ChevronRight, Lightbulb, PersonStanding, Share as ShareIcon} from 'lucide-react';
import {useAtlas} from '../store';
import {today} from '../study/leitner';
import {factOf, saidIn, type Fact} from '../study/texts';
import {pathTo} from '../search';
import {useLanguage, useT} from '../i18n';
import {localeOf, type Language} from '../languages';
import {APP_LINK} from '../links';
import ReminderOffer from '../play/ReminderOffer';
import {drawFact, shareCard} from './shareCard';
import {TextNote} from './Texts';
import {haptic} from './haptics';
import {toast} from './Toast';
import './texts.css';

/** How many days, today included, can be read again. */
const DAYS=7;
/** On screen this long, a fact counts as read. */
const READ_MS=3000;

/** The next visit then knows the day's fact was read: no dot on the tab, no notification for it any more. */
const markRead=(day:number)=>{const s=useAtlas.getState();if(day===today()&&s.settings.factSeen!==day)s.setSetting('factSeen',day);};

/** Leaves the page and shows what the fact is about on the body. */
function show(f:Fact,day:number){
 const s=useAtlas.getState(),c=s.index?.concept(f.concept);if(!c)return;
 markRead(day);s.openSheet(null);s.selectConcept(c.id,pathTo(s.index!,c));haptic.medium();
}

function useShare(f:Fact|null,day:number){
 const t=useT(),lang=useLanguage();
 return async()=>{
  if(!f)return;haptic.light();
  const text=`${f.title.text}\n${f.text.text}\n${APP_LINK}`,r=await shareCard(drawFact({kicker:t('fact.kicker'),title:f.title.text,text:f.text.text,footer:t('fact.cardFooter'),lang:f.text.en?'en':lang}),text,`body-explorer-fact-${day}`);
  if(r==='failed')try{await navigator.clipboard.writeText(text);toast(t('share.copied'));}catch{/* nothing else to try */}
 };
}

const dateOf=(day:number,lang:Language)=>new Intl.DateTimeFormat(localeOf(lang),{weekday:'long',day:'numeric',month:'long',timeZone:'UTC',numberingSystem:'latn'} as Intl.DateTimeFormatOptions).format(new Date(day*864e5));

/** Today's fact on the Study page. */
export function FactCard(){
 const t=useT(),facts=useAtlas(s=>s.facts),open=useAtlas(s=>s.openStudy),day=today(),f=facts&&factOf(facts,day),ref=useRef<HTMLElement>(null);
 const share=useShare(f,day);
 // The notification is offered from the second visit after reading one, so nothing moves while someone reads.
 const [offer]=useState(()=>useAtlas.getState().settings.factSeen>0);
 const id=f?.id;
 useEffect(()=>{
  const el=ref.current;if(!el||!id)return;let timer:ReturnType<typeof setTimeout>|undefined;
  const io=new IntersectionObserver(([e])=>{clearTimeout(timer);if(e.isIntersecting)timer=setTimeout(()=>markRead(day),READ_MS);},{threshold:.6});
  io.observe(el);return()=>{io.disconnect();clearTimeout(timer);};
 },[id,day]);
 if(!f)return null;
 return (
  <>
   <article className="fc fc-card" ref={ref} aria-labelledby="fc-title">
    <p className="fc-kicker"><Lightbulb size={18} aria-hidden="true"/>{t('fact.today')}</p>
    <h3 id="fc-title" className="fc-title" {...saidIn(f.title)}>{f.title.text}</h3>
    <p className="fc-text" {...saidIn(f.text)}>{f.text.text}</p>
    <button type="button" className="pl-btn is-primary fc-show" onClick={()=>show(f,day)}><PersonStanding size={21} aria-hidden="true"/>{t('study.showOnBody')}</button>
    <div className="fc-row">
     <button type="button" onClick={()=>{markRead(day);open({kind:'fact'});haptic.light();}}>{t('fact.more')}<ChevronRight size={17} className="ico-flip" aria-hidden="true"/></button>
     <button type="button" onClick={()=>void share()}><ShareIcon size={17} aria-hidden="true"/>{t('fact.share')}</button>
    </div>
   </article>
   {offer&&<ReminderOffer kind="fact"/>}
  </>
 );
}

/** One day's fact on a page of its own, with its sources and the days before it. A notification opens it. */
export function FactPage({day:asked}:{day?:number}){
 const t=useT(),lang=useLanguage(),facts=useAtlas(s=>s.facts),index=useAtlas(s=>s.index),open=useAtlas(s=>s.openStudy),now=today(),day=asked??now;
 const f=facts&&factOf(facts,day),share=useShare(f,day);
 useEffect(()=>{if(f)markRead(day);},[f,day]);
 const others=facts?.length?Array.from({length:Math.min(DAYS,facts.length)},(_,i)=>now-i).filter(d=>d!==day):[];
 return (
  <section className="pl sy fc fc-page" aria-label={t('fact.today')}>
   <div className="pl-scroll is-sub" key={day}>
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('study.back')} onClick={()=>{open();haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button></div>
    {f&&<article>
     <p className="fc-kicker"><Lightbulb size={18} aria-hidden="true"/>{day===now?t('fact.today'):dateOf(day,lang)}</p>
     <h2 className="fc-title" {...saidIn(f.title)}>{f.title.text}</h2>
     <p className="fc-text" {...saidIn(f.text)}>{f.text.text}</p>
     <div className="fc-actions">
      <button type="button" className="pl-btn is-primary" onClick={()=>show(f,day)}><PersonStanding size={21} aria-hidden="true"/>{t('study.showOnBody')}</button>
      <button type="button" className="pl-btn fc-share" aria-label={t('fact.share')} onClick={()=>void share()}><ShareIcon size={21} aria-hidden="true"/></button>
     </div>
     <TextNote sources={f.sources} about={index?.concept(f.concept)?.name??f.title.text}/>
    </article>}
    {others.length>0&&<>
     <h3 className="sy-h">{t('fact.earlier')}</h3>
     <ul className="fc-list">{others.map(d=>{const x=factOf(facts!,d)!;return (
      <li key={d}><button type="button" className="sy-row" onClick={()=>{open(d===now?{kind:'fact'}:{kind:'fact',day:d});haptic.light();}}>
       <span className="sy-row-text"><span>{d===now?t('fact.today'):dateOf(d,lang)}</span><b {...saidIn(x.title)}>{x.title.text}</b></span>
       <ChevronRight size={20} className="ico-flip" aria-hidden="true"/></button></li>);})}</ul></>}
   </div>
  </section>
 );
}
