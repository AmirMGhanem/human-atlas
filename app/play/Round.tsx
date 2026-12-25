import {useEffect, useId, useRef, useState} from 'react';
import {ArrowRight, Check, Flame, Heart, Pause, Play as PlayIcon, RotateCcw, Timer, Volume2, VolumeX, X} from 'lucide-react';
import {useAtlas, type Game} from '../store';
import {useStudy} from '../study/sets';
import {today} from '../study/leitner';
import {learnFrom} from '../exam/use';
import {useExam} from '../exam/store';
import {dailyNumber, found, MAX_TRIES, type Answer} from '../study/game';
import {useConceptName, useLanguage, useT} from '../i18n';
import {goodMoment, isGoodRound} from '../rating';
import {haptic} from '../ui/haptics';
import {HEARTS, multiplier, type PlayMode} from './engine';
import {usePlay, type Outcome} from './progress';
import {restSound, sound, unlockSound} from './sound';
import {syncScores} from './gamecenter';
import {startDaily, startPlay} from './start';
import {compact} from './format';
import Results from './Results';
import LiveRound from '../live/LiveRound';
import './play.css';

/** How long a right answer stays before the next question comes by itself. */
const AFTER_RIGHT=1500,AFTER_RUSH=600,AFTER_RUSH_MISS=1500;

/** A round of the game, over the 3D body. The model turns and zooms as usual; in "find" questions a tap on it answers
 *  (page.tsx), in "name" questions one of four buttons does. Daily rounds save after every structure. */
export default function Round(){
 const game=useAtlas(s=>s.game),index=useAtlas(s=>s.index);
 const [outcome,setOutcome]=useState<{rid:number;o:Outcome|null}|null>(null);
 const done=game?.phase==='done',rid=game?.rid;
 // Daily progress is saved after every answer; answering at all makes it a study day.
 const answers=game?.answers.length??0,tries=game?.tries??0;
 useEffect(()=>{
  const g=useAtlas.getState().game;if(!g||(!answers&&!tries))return;
  if(g.mode==='daily')useStudy.getState().saveDaily({day:g.day,answers:g.answers,tries:g.phase==='ask'?g.tries:0},g.queue.length);
  if(answers>g.from)useStudy.getState().markActive(g.mode==='daily'?g.day:undefined);
 },[answers,tries,rid]);
 // Book the result once. Reopening a finished daily only shows it.
 useEffect(()=>{
  const g=useAtlas.getState().game;if(!done||!g||booked===g.rid)return;
  booked=g.rid;
  if(g.from>=g.queue.length){setOutcome({rid:g.rid,o:null});return;}
  const o=usePlay.getState().finish({mode:g.mode,setup:g.setup,answers:g.answers,total:g.queue.length,score:g.score,bestCombo:g.bestCombo,complete:g.answers.length>=g.queue.length});
  setOutcome({rid:g.rid,o});void syncScores();
  learnFrom(g.answers);if(g.setup?.ids)useExam.getState().set({practised:today()});
  // rating.ts may ask for a rating later, once the player has left the results.
  if(isGoodRound(o,found(g.answers)))goodMoment();
 },[done,rid]);
 const on=!!game;
 useEffect(()=>on?()=>restSound():undefined,[on]);
 if(!game||!index)return null;
 if(game.mode==='live')return <LiveRound/>;
 if(done)return outcome?.rid===game.rid?<Results key={game.rid} game={game} outcome={outcome.o}/>:null;
 return <Playing key={game.rid} game={game}/>;
}
let booked=0;

function Playing({game}:{game:Game}){
 const t=useT(),lang=useLanguage(),conceptName=useConceptName();
 const index=useAtlas(s=>s.index)!,showLatin=useAtlas(s=>s.settings.showLatin);
 const {gameNext,gameReveal,gameChoose,gamePause,resetView,setInsets}=useAtlas.getState();
 const panel=useRef<HTMLDivElement>(null),head=useRef<HTMLDivElement>(null),titleId=useId();
 const q=game.questions[game.at],target=index.concept(q.id),name=target?conceptName(target):'',paused=game.paused!==null;
 const rush=game.mode==='rush',survival=game.mode==='survival',endless=rush||survival;

 // The panel covers the bottom of the screen: the camera frames answers in the space above it.
 useEffect(()=>{
  const el=panel.current;if(!el)return;
  const apply=()=>{
   const r=el.getBoundingClientRect(),top=head.current?.getBoundingClientRect().bottom??0,timed=game.endsAt!==null||game.limit>0;
   // On a phone held sideways the panel sits beside the body instead of below it.
   setInsets(r.left>innerWidth/2||r.right<innerWidth/2?{top:20,bottom:20,left:r.right<innerWidth/2?r.right+12:0,right:r.left>innerWidth/2?innerWidth-r.left+12:0}:{bottom:innerHeight-r.top+12,left:0,right:0,top:top+(timed?46:6)});
  };
  const ro=new ResizeObserver(apply);ro.observe(el);if(head.current)ro.observe(head.current);window.addEventListener('resize',apply);apply();
  return ()=>{ro.disconnect();window.removeEventListener('resize',apply);setInsets({bottom:0,left:0,right:0,top:0});};
 },[setInsets]); // eslint-disable-line react-hooks/exhaustive-deps
 // A "find" question starts from the whole body, framed once the panel has its new height.
 useEffect(()=>{
  if(game.phase!=='ask'||q.kind!=='find')return;
  const id=setTimeout(resetView,70);return()=>clearTimeout(id);
 },[game.at,game.phase==='ask']); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();gamePause(useAtlas.getState().game?.paused===null);}};
  // Leaving the app pauses the round; coming back shows the pause screen, so nothing is lost while looking away.
  const away=()=>{if(document.hidden&&useAtlas.getState().game?.phase!=='ready')gamePause(true);};
  document.addEventListener('keydown',key);document.addEventListener('visibilitychange',away);
  return ()=>{document.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',away);};
 },[gamePause]);
 // Right answers move on by themselves; a miss waits to be looked at, except in Rush where the clock is running.
 useEffect(()=>{
  if(paused)return;
  const wait=game.phase==='found'?(rush?AFTER_RUSH:AFTER_RIGHT):game.phase==='revealed'&&rush?AFTER_RUSH_MISS:0;
  if(!wait)return;const id=setTimeout(gameNext,wait);return()=>clearTimeout(id);
 },[game.phase,game.at,paused,rush,gameNext]);
 // Sounds and taps for each verdict (haptics for taps on the body come from page.tsx).
 useEffect(()=>{
  if(!game.nonce)return;
  if(game.phase==='found')sound.right(game.combo);else sound.wrong();
 },[game.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

 const title=game.mode==='daily'?t('game.dailyN',{n:dailyNumber(game.day)}):t(`mode.${game.mode}`);
 const mult=multiplier(game.combo),last=game.at+1>=game.queue.length||game.hearts<=0;
 return (
  <section className={`rd is-${game.mode}`} aria-labelledby={titleId}>
   {game.nonce>0&&<div key={`f${game.nonce}`} className={`rd-flash is-${game.phase==='found'?'right':'wrong'}`} aria-hidden="true"/>}
   <header className="rd-top">
    <button type="button" className="pl-round" aria-label={t('play.pause')} onClick={()=>{if(game.phase!=='ready'){gamePause(true);haptic.light();}}}><Pause size={20} fill="currentColor"/></button>
    <div className="rd-hud" ref={head} hidden={game.phase==='ready'}>
     <span className="rd-title">{title}</span>
     <span className="rd-score" aria-label={t('play.points',{n:game.score})}><Count to={game.score} lang={lang}/></span>
     {!endless&&<Marks game={game}/>}
     {survival&&<span className="rd-hearts" role="img" aria-label={t('play.hearts',{n:game.hearts})}>{Array.from({length:HEARTS},(_,i)=><Heart key={i} size={18} fill="currentColor" className={i<game.hearts?'':'is-lost'}/>)}</span>}
    </div>
    <button type="button" className="pl-round" aria-label={t('view.reset')} onClick={()=>{resetView();haptic.light();}}><RotateCcw size={19} strokeWidth={2}/></button>
   </header>
   {game.phase!=='ready'&&<Clock game={game}/>}
   {game.combo>=3&&<span key={`c${mult}`} className={`rd-combo is-x${mult}`}><Flame size={17} fill="currentColor" aria-hidden="true"/><b>×{mult}</b><span>{t('play.inARow',{n:game.combo})}</span></span>}
   {game.phase==='found'&&<span key={`p${game.nonce}`} className="rd-pop" aria-hidden="true">+{compact(game.won,lang)}</span>}

   <div className="rd-panel" ref={panel}>
    {game.phase==='ready'?<div className="rd-card is-ready"><p className="rd-kicker">{t('play.getReady')}</p><h2 id={titleId} className="rd-name">{t(`mode.${game.mode}.rule`)}</h2></div>:(
     <>
      <div key={game.at} className={`rd-card is-${game.phase}`} aria-live="polite">
       <p className="rd-kicker">{game.phase==='ask'?t(q.kind==='find'?'play.find':'play.name'):game.phase==='found'?t('play.right'):t(game.last?'play.answer':game.limit?'play.timeUp':'play.answer')}</p>
       {(q.kind==='find'||game.phase!=='ask')&&<h2 id={titleId} className="rd-name">{name}</h2>}
       {(q.kind==='find'||game.phase!=='ask')&&showLatin&&!rush&&target?.latin&&<p className="gm-latin"><bdi dir="ltr">{target.latin}</bdi></p>}
       {q.kind==='find'&&game.phase==='ask'&&<Feedback game={game}/>}
       {q.kind==='name'&&game.phase==='ask'&&<h2 id={titleId} className="sr-visually-hidden">{t('play.name')}</h2>}
      </div>
      {q.kind==='name'&&<div className="rd-choices">{q.choices!.map((id,i)=>{
       const c=index.concept(id),shown=game.phase!=='ask',cls=shown?(id===q.id?'is-right':id===game.picked?'is-wrong':'is-dim'):'';
       return <button key={id} type="button" className={`rd-choice ${cls}`} style={{'--i':i} as React.CSSProperties} disabled={shown} onClick={()=>{haptic[id===q.id?'medium':'light']();gameChoose(id);}}>
        <span>{c?conceptName(c):''}</span>{shown&&id===q.id&&<Check size={18} aria-hidden="true"/>}{shown&&id===game.picked&&id!==q.id&&<X size={18} aria-hidden="true"/>}
       </button>;})}</div>}
      {game.phase==='ask'?(q.kind==='find'&&<div className="rd-row">
        {!survival&&<Tries tries={game.tries}/>}
        <button type="button" className="pl-btn" onClick={()=>{gameReveal();haptic.light();}}>{t(rush?'play.skip':survival?'play.skipHeart':'game.showMe')}</button>
       </div>)
       :rush?null:<button type="button" className={`pl-btn is-primary${game.phase==='found'?' is-filling':''}`} onClick={()=>{gameNext();haptic.light();}}>{last?t('game.results'):t('game.next')}<ArrowRight size={19} className="ico-flip" aria-hidden="true"/></button>}
     </>
    )}
   </div>
   {game.phase==='ready'&&<Countdown/>}
   {paused&&<PauseScreen game={game}/>}
  </section>
 );
}

/** 3, 2, 1. The body is visible behind it, the question is not. */
function Countdown(){
 const [n,setN]=useState(3),go=useAtlas(s=>s.gameGo),t=useT();
 useEffect(()=>{
  if(n===0){sound.go();haptic.medium();go();return;}
  sound.tick();haptic.light();const id=setTimeout(()=>setN(n-1),700);return()=>clearTimeout(id);
 },[n,go]);
 return <div className="rd-count" role="timer" aria-label={t('play.getReady')}>{n>0&&<span key={n}>{n}</span>}</div>;
}

/** The question's clock, or the whole round's in Rush. Runs outside React's render to stay smooth. */
export function Clock({game}:{game:Game}){
 const bar=useRef<HTMLElement>(null),label=useRef<HTMLSpanElement>(null),box=useRef<HTMLDivElement>(null),t=useT();
 const rush=game.endsAt!==null,on=rush||game.limit>0,running=game.paused===null&&(rush||game.phase==='ask');
 const end=rush?game.endsAt!:game.started+game.limit,total=rush?90_000:game.limit;
 useEffect(()=>{
  if(!on)return;let id=0,lastS=-1;
  const draw=()=>{
   const left=Math.max(0,end-(useAtlas.getState().game?.paused??performance.now())),s=Math.ceil(left/1000);
   if(bar.current)bar.current.style.transform=`scaleX(${Math.min(1,left/total)})`;
   if(s!==lastS){lastS=s;if(label.current)label.current.textContent=String(s);const low=s<=(rush?10:5);box.current?.classList.toggle('is-low',low);if(running&&s<=5&&s>0)sound.low();}
   if(!running)return;
   if(left<=0){useAtlas.getState().gameTimeout();return;}
   id=requestAnimationFrame(draw);
  };
  draw();return()=>cancelAnimationFrame(id);
 },[on,end,total,running,rush]);
 if(!on)return null;
 return <div ref={box} className={`rd-clock${rush?' is-round':''}`} role="timer" aria-label={t('play.timeLeft')}><Timer size={16} aria-hidden="true"/><span className="rd-track"><i ref={bar}/></span><span ref={label} className="rd-secs"/></div>;
}

/** Rolls up to a new number. */
export function Count({to,lang,ms=420}:{to:number;lang:Parameters<typeof compact>[1];ms?:number}){
 const el=useRef<HTMLSpanElement>(null),from=useRef(0);
 useEffect(()=>{
  const a=from.current,t0=performance.now();let id=0;
  const step=()=>{const k=Math.min(1,(performance.now()-t0)/ms),v=a+(to-a)*(1-(1-k)**3);from.current=v;if(el.current)el.current.textContent=compact(v,lang);if(k<1)id=requestAnimationFrame(step);};
  step();return()=>cancelAnimationFrame(id);
 },[to,lang,ms]);
 return <span ref={el}/>;
}

/** One mark per question: first try, later, missed, current, still to come. */
function Marks({game}:{game:Game}){
 const t=useT();
 return (
  <span className="rd-marks" role="img" aria-label={t('game.progress',{i:game.at+1,n:game.queue.length})}>
   {game.queue.map((id,i)=>{const a=game.answers[i];return <i key={id+i} className={a?dotClass(a):i===game.at?'is-now':''}/>;})}
  </span>
 );
}
export const dotClass=(a:Answer)=>a.found?(a.tries<=1?'is-first':'is-later'):'is-missed';

export function Tries({tries}:{tries:number}){
 const t=useT(),left=MAX_TRIES-tries;
 return <span className="gm-tries" role="img" aria-label={t('game.triesLeft',{n:left})}>{Array.from({length:MAX_TRIES},(_,i)=><span key={i} className={`gm-try${i<left?' is-left':''}`}/>)}</span>;
}

/** What the last tap was: the other side, a neighbouring piece, or something else (named, so a wrong tap teaches). */
export function Feedback({game}:{game:Game}){
 const t=useT(),conceptName=useConceptName(),index=useAtlas(s=>s.index),v=game.last;
 if(!v||v.kind==='correct'||v.kind==='miss')return game.at===game.from&&!game.tries?<p className="gm-hint">{t('game.hint')}</p>:null;
 const tapped=index?.concept(v.tapped),that=tapped?conceptName(tapped):'';
 return <p key={game.nonce} className={`gm-hint is-${v.kind}`}>{v.kind==='otherSide'?t('game.otherSide'):v.kind==='close'?t('game.close1',{name:that}):t('game.wrong',{name:that})}</p>;
}

function PauseScreen({game}:{game:Game}){
 const t=useT(),{gamePause,gameFinish,endGame}=useAtlas.getState(),soundOn=usePlay(s=>s.sound),setSound=usePlay(s=>s.setSound);
 const again=()=>{unlockSound();if(game.mode==='daily')startDaily();else if(game.setup)startPlay(game.mode as PlayMode,game.setup);};
 return (
  <div className="rd-pause" role="dialog" aria-modal="true" aria-label={t('play.paused')}>
   <div className="rd-pause-box">
    <h2 className="pl-title">{t('play.paused')}</h2>
    <button type="button" className="pl-go" autoFocus onClick={()=>{unlockSound();gamePause(false);haptic.medium();}}><PlayIcon size={22} fill="currentColor" aria-hidden="true"/>{t('home.resume')}</button>
    <button type="button" className="pl-btn" onClick={()=>{setSound(!soundOn);haptic.light();}}>{soundOn?<Volume2 size={19} aria-hidden="true"/>:<VolumeX size={19} aria-hidden="true"/>}{t(soundOn?'play.soundOn':'play.soundOff')}</button>
    {game.mode!=='daily'&&<button type="button" className="pl-btn" onClick={again}><RotateCcw size={18} aria-hidden="true"/>{t('play.restart')}</button>}
    {game.mode==='daily'?<button type="button" className="pl-btn" onClick={()=>endGame()}>{t('play.saveLeave')}</button>
     :<button type="button" className="pl-btn" onClick={()=>{if(game.answers.length)gameFinish();else endGame();}}>{t('game.close')}</button>}
   </div>
  </div>
 );
}
