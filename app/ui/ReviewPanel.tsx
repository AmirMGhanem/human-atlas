import {useEffect, useId, useRef} from 'react';
import {X} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {AGAIN_GAP, type Grade} from '../study/leitner';
import {cardFor, factText} from '../study/cards';
import {useConceptName, useLanguage, useNameLanguage, useSetLabel, useT} from '../i18n';
import {haptic} from './haptics';
import SayIt from './SayIt';
import {CardText} from './Texts';
import {textOf} from '../study/texts';
import {goodMoment} from '../rating';
import './study.css';

/** 3D flashcards: the structure lights up unnamed; Reveal shows its name (and muscle facts); the grade schedules it.
 *  The model can be turned while guessing, but taps don't select (see page.tsx). Grades save as they happen, so
 *  leaving halfway keeps progress and the next review continues with what is still due. */
export default function ReviewPanel(){
 const t=useT();
 const lang=useLanguage();
 const conceptName=useConceptName();
 const nameLanguage=useNameLanguage();
 const index=useAtlas(s=>s.index);
 const cards=useAtlas(s=>s.cards);
 const about=useAtlas(s=>s.about);
 const review=useAtlas(s=>s.review);
 const reveal=useAtlas(s=>s.reveal);
 const nextCard=useAtlas(s=>s.nextCard);
 const endReview=useAtlas(s=>s.endReview);
 const showLatin=useAtlas(s=>s.settings.showLatin);
 const setLabel=useSetLabel(),setName=setLabel(useStudy(s=>review?s.sets.find(x=>x.id===review.setId)?.name??'':''));
 const titleId=useId();
 const panelRef=useRef<HTMLDivElement>(null);
 const setInsets=useAtlas(s=>s.setInsets);
 // The answer panel covers the bottom of the screen: the camera frames each card in the space above it.
 const active=!!review;
 useEffect(()=>{
  const el=panelRef.current;if(!active||!el)return;
  const apply=()=>setInsets({bottom:el.offsetHeight+24,left:0,right:0});
  const ro=new ResizeObserver(apply);ro.observe(el);apply();
  return ()=>{ro.disconnect();setInsets({bottom:0,left:0,right:0});};
 },[active,setInsets]);

 // The set was deleted (or the structure vanished) mid-review: end cleanly.
 const setExists=useStudy(s=>!!review&&s.sets.some(x=>x.id===review.setId));
 useEffect(()=>{if(review&&!setExists)endReview();},[review,setExists,endReview]);
 useEffect(()=>{
  if(!review)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')endReview();};
  document.addEventListener('keydown',onKey);return ()=>document.removeEventListener('keydown',onKey);
 },[review,endReview]);

 // Finishing a real session (not a handful of cards) went well; rating.ts may ask for a rating after it is closed.
 const finishedSession=!!review&&!review.queue.length&&review.total>=8;
 useEffect(()=>{if(finishedSession)goodMoment();},[finishedSession]);

 if(!review||!index)return null;
 const current=review.queue[0];
 const concept=current?index.concept(current):undefined;
 const finished=!current;
 const grade=(g:Grade)=>{
  if(!current)return;
  useStudy.getState().grade(review.setId,current,g);
  if(g==='knew')haptic.light();else haptic.medium();
  nextCard(g==='again',AGAIN_GAP);
 };
 const view=concept?cardFor(cards,index,concept.id):null,text=concept?textOf(about,concept.name):null;
 const position=Math.min(review.done+1,review.total);

 return (
  <section className="rv" aria-labelledby={titleId}>
   <header className="rv-top">
    <button type="button" className="tb-btn rv-close" aria-label={t('review.close')} onClick={endReview}><X size={20}/></button>
    <div className="rv-progress">
     <span className="rv-count">{setName} · {t('review.progress',{i:position,n:review.total})}</span>
     <span className="rv-track" aria-hidden="true"><span style={{width:`${review.done/review.total*100}%`}}/></span>
    </div>
   </header>

   <div className="rv-panel" aria-live="polite" ref={panelRef}>
    {finished?(
     <>
      <div className="rv-card">
       <h2 id={titleId} className="rv-title">{t('review.done')}</h2>
       <p className="rv-hint">{t('review.doneBody',{n:review.total})}</p>
      </div>
      <button type="button" className="rv-btn is-primary" onClick={endReview}>{t('review.finish')}</button>
     </>
    ):!review.revealed?(
     <>
      <div className="rv-card">
       <h2 id={titleId} className="rv-title">{t('review.prompt')}</h2>
       <p className="rv-hint">{t('review.hint')}</p>
      </div>
      <button type="button" className="rv-btn is-primary" onClick={()=>{reveal();haptic.light();}}>{t('review.reveal')}</button>
     </>
    ):(
     <>
      <div className="rv-card">
       <div className="rv-name">
        <h2 id={titleId} className="rv-title">{concept?conceptName(concept):''}</h2>
        {concept&&<SayIt key={concept.id} name={conceptName(concept)} language={nameLanguage(concept)}/>}
       </div>
       {showLatin&&concept?.latin&&<p className="rv-latin"><bdi dir="ltr">{concept.latin}</bdi></p>}
       {text&&<CardText key={concept!.id} text={text} name={concept!.name}/>}
       {view&&(
        <dl className="rv-facts">
         <dt>{t('card.origin')}</dt><dd>{factText(view.card.origin,lang)}</dd>
         <dt>{t('card.insertion')}</dt><dd>{factText(view.card.insertion,lang)}</dd>
         <dt>{t('card.nerve')}</dt><dd>{factText(view.card.nerve,lang)}</dd>
         <dt>{t('card.action')}</dt><dd>{factText(view.card.action,lang)}</dd>
        </dl>
       )}
      </div>
      <div className="rv-grades">
       <button type="button" className="rv-btn is-again" onClick={()=>grade('again')}>{t('review.again')}</button>
       <button type="button" className="rv-btn" onClick={()=>grade('shaky')}>{t('review.shaky')}</button>
       <button type="button" className="rv-btn is-primary" onClick={()=>grade('knew')}>{t('review.knew')}</button>
      </div>
     </>
    )}
   </div>
  </section>
 );
}
