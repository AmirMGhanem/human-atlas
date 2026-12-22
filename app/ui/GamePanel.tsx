import {useEffect, useId, useRef, useState} from 'react';
import {Bell, Check, Flame, RotateCcw, Share2, X} from 'lucide-react';
import {useAtlas, type Game} from '../store';
import {useStudy} from '../study/sets';
import {clock, dailyNumber, found, grid, MAX_TRIES, totalMs, type Answer} from '../study/game';
import {streakOf} from '../study/streak';
import {useConceptName, useLanguage, useT} from '../i18n';
import {Capacitor} from '@capacitor/core';
import {startPractice} from './gameStart';
import {maybeAskForRating} from '../rating';
import {haptic} from './haptics';
import {toast} from './Toast';
import {entitled} from '../entitlements';
import {drawCard, shareCard} from './shareCard';
import {enableReminders} from '../reminders';
import './game.css';

const APP_LINK='https://apps.apple.com/app/id6823626044';

/** "Find it": a structure is named, the player finds it on the 3D body and taps it. Three tries, or "Show me". The
 *  model behaves as usual (turn, zoom) but taps answer instead of selecting (page.tsx). Daily rounds save after every
 *  structure, so closing the app halfway resumes where it stopped. */
export default function GamePanel(){
 const t=useT();
 const conceptName=useConceptName();
 const game=useAtlas(s=>s.game);
 const index=useAtlas(s=>s.index);
 const showLatin=useAtlas(s=>s.settings.showLatin);
 const gameReveal=useAtlas(s=>s.gameReveal);
 const gameNext=useAtlas(s=>s.gameNext);
 const endGame=useAtlas(s=>s.endGame);
 const resetView=useAtlas(s=>s.resetView);
 const setInsets=useAtlas(s=>s.setInsets);
 const panelRef=useRef<HTMLDivElement>(null);
 const titleId=useId();
 const active=!!game;

 // The panel covers the bottom of the screen: the camera frames answers in the space above it.
 useEffect(()=>{
  const el=panelRef.current;if(!active||!el)return;
  const apply=()=>setInsets({bottom:el.offsetHeight+24,left:0,right:0});
  const ro=new ResizeObserver(apply);ro.observe(el);apply();
  return ()=>{ro.disconnect();setInsets({bottom:0,left:0,right:0});};
 },[active,setInsets]);
 useEffect(()=>{
  if(!active)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')endGame();};
  document.addEventListener('keydown',onKey);return ()=>document.removeEventListener('keydown',onKey);
 },[active,endGame]);
 // The question clock doesn't run while the app is in the background.
 useEffect(()=>{
  if(!active)return;
  let hidden=0;
  const on=()=>{if(document.hidden)hidden=performance.now();else if(hidden){useAtlas.getState().gameShift(performance.now()-hidden);hidden=0;}};
  document.addEventListener('visibilitychange',on);return ()=>document.removeEventListener('visibilitychange',on);
 },[active]);
 // Daily progress is saved after every answer; a finished round counts as a study day.
 const answers=game?.answers.length??0,tries=game?.tries??0;
 useEffect(()=>{
  const g=useAtlas.getState().game;if(!g||(!answers&&!tries))return;
  if(g.mode==='daily')useStudy.getState().saveDaily({day:g.day,answers:g.answers,tries:g.phase==='ask'?g.tries:0},g.queue.length);
  if(answers>g.from)useStudy.getState().markActive(g.mode==='daily'?g.day:undefined);
 },[answers,tries]);
 // A good round is a good moment to ask for a rating (rating.ts decides whether it's allowed at all).
 const done=game?.phase==='done';
 useEffect(()=>{
  const g=useAtlas.getState().game;if(!done||!g||g.from>=g.queue.length)return;
  if(found(g.answers)>=Math.max(3,g.queue.length-1))maybeAskForRating('game');
 },[done]);

 if(!game||!index)return null;
 const target=index.concept(game.queue[game.at]);
 const name=target?conceptName(target):'';
 const title=game.mode==='daily'?t('game.dailyN',{n:dailyNumber(game.day)}):t('game.practice');

 return (
  <section className="gm" aria-labelledby={titleId}>
   <header className="gm-top">
    <button type="button" className="tb-btn" aria-label={t('game.close')} onClick={endGame}><X size={20}/></button>
    <div className="gm-head">
     <span className="gm-title">{title}</span>
     <Dots game={game}/>
    </div>
    {game.phase!=='done'&&<button type="button" className="tb-btn" aria-label={t('view.reset')} onClick={()=>{resetView();haptic.light();}}><RotateCcw size={19} strokeWidth={1.75}/></button>}
   </header>

   <div className="gm-panel" ref={panelRef}>
    {game.phase==='done'?<Results game={game} titleId={titleId}/>:(
     <>
      <div className={`gm-card is-${game.phase}`} aria-live="polite">
       <p className="gm-kicker">{game.phase==='ask'?t('game.find'):game.phase==='found'?t('game.foundIt'):t('game.hereItIs')}</p>
       <h2 id={titleId} className="gm-name">{name}</h2>
       {showLatin&&target?.latin&&<p className="gm-latin"><bdi dir="ltr">{target.latin}</bdi></p>}
       {game.phase==='ask'&&<Feedback game={game}/>}
      </div>
      {game.phase==='ask'?(
       <div className="gm-row">
        <Tries tries={game.tries}/>
        <button type="button" className="gm-btn" onClick={()=>{gameReveal();haptic.medium();}}>{t('game.showMe')}</button>
       </div>
      ):(
       <button type="button" className="gm-btn is-primary" autoFocus onClick={()=>{gameNext();haptic.light();}}>
        {game.at+1>=game.queue.length?t('game.results'):t('game.next')}
       </button>
      )}
     </>
    )}
   </div>
  </section>
 );
}

/** One dot per structure: found first try, found later, not found, current, still to come. */
function Dots({game}:{game:Game}){
 const t=useT();
 return (
  <span className="gm-dots" role="img" aria-label={t('game.progress',{i:Math.min(game.at+1,game.queue.length),n:game.queue.length})}>
   {game.queue.map((id,i)=>{
    const a=game.answers[i];
    const cls=a?(a.found?(a.tries<=1?'is-first':'is-later'):'is-missed'):i===game.at&&game.phase!=='done'?'is-now':'';
    return <span key={id+i} className={`gm-dot ${cls}`}/>;
   })}
  </span>
 );
}

function Tries({tries}:{tries:number}){
 const t=useT();
 const left=MAX_TRIES-tries;
 return (
  <span className="gm-tries" role="img" aria-label={t('game.triesLeft',{n:left})}>
   {Array.from({length:MAX_TRIES},(_,i)=><span key={i} className={`gm-try${i<left?' is-left':''}`}/>)}
  </span>
 );
}

/** What the last tap was: the other side, a neighbouring piece, or something else (named, so a wrong tap teaches). */
function Feedback({game}:{game:Game}){
 const t=useT();
 const conceptName=useConceptName();
 const index=useAtlas(s=>s.index);
 const v=game.last;
 if(!v||v.kind==='correct'||v.kind==='miss')return <p className="gm-hint">{game.tries?'':t('game.hint')}</p>;
 const tapped=index?.concept(v.tapped);
 const that=tapped?conceptName(tapped):'';
 const text=v.kind==='otherSide'?t('game.otherSide'):v.kind==='close'?t('game.close1',{name:that}):t('game.wrong',{name:that});
 return <p key={game.nonce} className={`gm-hint is-${v.kind}`}>{text}</p>;
}

function Results({game,titleId}:{game:Game;titleId:string}){
 const t=useT();
 const conceptName=useConceptName();
 const index=useAtlas(s=>s.index);
 const endGame=useAtlas(s=>s.endGame);
 const activity=useStudy(s=>s.activity);
 const lang=useLanguage();
 const [shared,setShared]=useState(false);
 const n=found(game.answers),total=game.queue.length,ms=totalMs(game.answers);
 const streak=streakOf(activity);
 const share=async()=>{
  if(!entitled('share'))return;
  haptic.light();
  const text=shareText(t,game,n,ms);
  // A picture of the result first (shares better in chats and stories); the plain text grid if that isn't possible.
  // The picture keeps translate()'s direction isolates, so "#12" stays whole inside right-to-left text.
  const card=drawCard(game.answers,{lang,title:t('game.shareTitle',{n:dailyNumber(game.day)}),score:t('game.score',{k:n,n:total}),
   time:clock(ms),streak:streak>0?t('game.streak',{n:streak}):null,footer:t('share.cardFooter')});
  const r=await shareCard(card,text,`body-explorer-daily-${dailyNumber(game.day)}`);
  if(r==='shared'){setShared(true);return;}
  if(r==='cancelled')return;
  try{
   if(navigator.share){await navigator.share({text});setShared(true);return;}
  }catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);toast(t('share.copied'));setShared(true);}catch{/* nothing else to try */}
 };
 return (
  <>
   <div className="gm-card is-done">
    <p className="gm-kicker">{game.mode==='daily'?t('game.dailyDone'):t('game.practiceDone')}</p>
    <h2 id={titleId} className="gm-score">{t('game.score',{k:n,n:total})}</h2>
    <p className="gm-meta">
     <span>{clock(ms)}</span>
     {streak>0&&<span className="gm-streak"><Flame size={15} aria-hidden="true"/>{t('game.streak',{n:streak})}</span>}
    </p>
    <ol className="gm-list">
     {game.answers.map((a,i)=>{
      const c=index?.concept(a.id);
      return (
       <li key={a.id+i} className="gm-item">
        <span className={`gm-dot ${dotClass(a)}`} aria-hidden="true"/>
        <span className="gm-item-name">{c?conceptName(c):a.id}</span>
        <span className="gm-item-meta">{a.found?(a.tries<=1?t('game.firstTry'):t('game.tryN',{n:a.tries})):t('game.notFound')}</span>
       </li>
      );
     })}
    </ol>
    {game.mode==='daily'&&<p className="gm-hint">{t('game.tomorrow')}</p>}
   </div>
   {game.mode==='daily'&&<ReminderOffer/>}
   <div className="gm-actions">
    {game.mode==='daily'?(
     <>
      <button type="button" className="gm-btn is-primary" onClick={share}>{shared?<Check size={18}/>:<Share2 size={18}/>}{t('game.share')}</button>
      <button type="button" className="gm-btn" onClick={()=>{startPractice();haptic.light();}}>{t('game.practiceMore')}</button>
     </>
    ):(
     <>
      <button type="button" className="gm-btn is-primary" onClick={()=>{startPractice(game.source);haptic.light();}}>{t('game.again')}</button>
      <button type="button" className="gm-btn" onClick={endGame}>{t('game.finish')}</button>
     </>
    )}
   </div>
  </>
 );
}

/** After the first finished daily: offer the reminder once (on the device; iOS then asks for permission). */
function ReminderOffer(){
 const t=useT();
 const asked=useAtlas(s=>s.settings.reminderAsked);
 const setSetting=useAtlas(s=>s.setSetting);
 const time=useAtlas(s=>s.settings.reminderTime);
 const [state,setState]=useState<'offer'|'on'|'denied'|null>(asked?null:'offer');
 if(!Capacitor.isNativePlatform()||!state)return null;
 if(state!=='offer')return <p className="gm-remind-done" role="status">{state==='on'?t('remind.set',{time}):t('remind.denied')}</p>;
 return (
  <div className="gm-remind">
   <Bell size={20} aria-hidden="true" className="gm-remind-icon"/>
   <div className="gm-remind-text">
    <p className="gm-remind-title">{t('remind.offerTitle')}</p>
    <p className="gm-remind-body">{t('remind.offerBody')}</p>
   </div>
   <div className="gm-remind-actions">
    <button type="button" className="gm-btn is-small is-primary" onClick={async()=>{haptic.light();setState(await enableReminders()?'on':'denied');}}>{t('remind.offerYes')}</button>
    <button type="button" className="gm-btn is-small" onClick={()=>{setSetting('reminderAsked',true);setState(null);}}>{t('remind.offerNo')}</button>
   </div>
  </div>
 );
}

const dotClass=(a:Answer)=>a.found?(a.tries<=1?'is-first':'is-later'):'is-missed';

/** Spoiler-free: the grid and the score, never the structures' names. */
export function shareText(t:ReturnType<typeof useT>,game:Game,n:number,ms:number){
 const title=t('game.shareTitle',{n:dailyNumber(game.day)}).replace(/[\u2066-\u2069]/g,'');
 return `${title}\n${n}/${game.queue.length} · ${clock(ms)}\n${grid(game.answers)}\n${APP_LINK}`;
}
