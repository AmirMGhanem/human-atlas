import {useCallback, useEffect, useRef, useState, type CSSProperties} from 'react';
import {ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Layers, RotateCcw, Sparkles, Volume2, VolumeX, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {useLanguage, useT, type Key} from '../i18n';
import {EN} from '../locales/en';
import {haptic} from '../ui/haptics';
import SayIt from '../ui/SayIt';
import {roomKey, type RoomDef, type RoomSound} from './def';
import type {OrganScene} from './stage';
import {useRooms} from './progress';
import './rooms.css';

type Tab='dig'|'journey'|'play'|'quiz';

/** One organ, full screen: dig through its levels, follow its journey, play with how it works, or be quizzed on the route. */
export default function OrganRoom({def,reduceMotion,dpr}:{def:RoomDef;reduceMotion:boolean;dpr:number}){
 const t=useT(),id=def.id,k=(name:string)=>roomKey(id,name),QUIZ=def.quiz,JOURNEY=def.journey,LEVELS=def.levels;
 const TABS:{id:Tab;icon:typeof Layers}[]=[{id:'dig',icon:Layers},{id:'journey',icon:def.icons.journey},{id:'play',icon:def.icons.play},{id:'quiz',icon:Sparkles}];
 const Play=def.Play,Badge=def.icons.badge;
 const close=useAtlas(s=>s.openRoom);
 const host=useRef<HTMLDivElement>(null),panel=useRef<HTMLDivElement>(null),scene=useRef<OrganScene|null>(null);
 const sound=useRef<RoomSound|null>(null),clock=useRef<((t:number,bpm:number)=>void)|null>(null);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[soundOn,setSoundOn]=useState(false);
 const [tab,setTab]=useState<Tab>('dig'),[level,setLevel]=useState(0),[cut,setCut]=useState(1),[picked,setPicked]=useState<string|null>(null);
 const [step,setStep]=useState(0);
 const [quiz,setQuiz]=useState<QuizState|null>(null);
 const depth=LEVELS[level];
 // The scene outlives renders; its callbacks read the latest state here.
 const live=useRef({tab,quiz,soundOn});live.current={tab,quiz,soundOn};
 const controls=useRef<Record<string,number>>({});
 const answer=useRef<(id:string)=>void>(()=>{});

 useEffect(()=>{
  if(!host.current)return;
  const s=def.create(host.current,{
   onReady:()=>setReady(true),
   onError:()=>setFailed(true),
   onPulse:second=>{
    if(live.current.soundOn)sound.current?.pulse?.(second);
    if(!second&&live.current.tab==='play')haptic.light();
   },
   onClock:(a,b)=>clock.current?.(a,b),
   onTap:id=>{
    if(live.current.tab==='quiz'){if(id&&def.tapQuiz)answer.current(id);return;}
    if(live.current.tab==='journey'||(id&&!(`${def.id}.${id}` in EN)))return;
    if(id)haptic.light();setPicked(id);
   },
  },{dpr,reduced:reduceMotion});
  scene.current=s;
  if(import.meta.env.DEV)Object.assign(window as object,{__room:s,__heart:s});
  return()=>{s.dispose();scene.current=null;sound.current?.dispose();sound.current=null;};
  // Quality is read once; motion is applied live.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 useEffect(()=>{scene.current?.setReduced(reduceMotion);},[reduceMotion]);
 // A visit counts as a study day once something has been opened.
 useEffect(()=>{if(level>=2||step>=2)useStudy.getState().markActive();},[level>=2,step>=2]); // eslint-disable-line react-hooks/exhaustive-deps

 // Keep the heart framed in what the panel leaves free.
 useEffect(()=>{
  const el=panel.current,s=scene.current;if(!el||!s)return;
  const apply=()=>{
   const wide=window.matchMedia('(min-width:600px) and (orientation:landscape)').matches,rtl=document.documentElement.dir==='rtl';
   s.setInsets(wide?{top:64,bottom:0,left:rtl?el.offsetWidth+16:0,right:rtl?0:el.offsetWidth+16}:{top:64,left:0,right:0,bottom:el.offsetHeight+8});
  };
  const ro=new ResizeObserver(apply);ro.observe(el);window.addEventListener('resize',apply);apply();
  return()=>{ro.disconnect();window.removeEventListener('resize',apply);};
 },[]);

 // Tab, level and step → scene.
 const at=quiz&&!quiz.done?(quiz.right?QUIZ[quiz.at].answer:QUIZ[quiz.at].at):null;
 const shown=tab==='dig'?depth:tab==='journey'?def.stepLevel?.[step+1]??def.behind.journey:tab==='quiz'?(at&&def.quizLevel?.[at])||def.behind.quiz:def.behind.play;
 useEffect(()=>{
  const s=scene.current;if(!s)return;
  s.setFlow(tab==='journey'||tab==='quiz');s.setStep(tab==='journey'?step:null);
  s.setLevel(shown);if(tab==='dig')s.setCut(null);
 },[tab,shown,step,ready]);
 useEffect(()=>{
  const s=scene.current;if(!s||!ready)return;
  if(tab==='journey')s.focus(JOURNEY[step],false);
  else if(tab==='quiz')s.focus(at,false);
  else s.focus(picked);
 },[tab,step,at,picked,ready,shown]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{useRooms.getState().noteLevel(id,0);},[id]);
 const setPlay=useCallback((name:string,v:number)=>{scene.current?.setControl(name,v);sound.current?.set?.(name,v);controls.current[name]=v;},[]);

 const go=useCallback((n:number)=>{
  const v=Math.min(LEVELS.length-1,Math.max(0,n));setLevel(v);setPicked(null);setCut(1);useRooms.getState().noteLevel(id,v);haptic.medium();
 },[id,LEVELS.length]);
 const pickTab=(id:Tab)=>{if(id===tab){return;}setTab(id);setPicked(null);if(id==='journey')setStep(0);if(id==='quiz')setQuiz(null);haptic.light();};
 const toggleSound=()=>{
  sound.current??=def.sound!();const on=!soundOn;
  if(on){sound.current.start();for(const [n,v] of Object.entries(controls.current))sound.current.set?.(n,v);}else sound.current.stop();setSoundOn(on);
 };
 const leave=()=>{close(null);haptic.light();};
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close(null);};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[close]);

 // Quiz: an answer by button or by tapping the heart.
 const choose=(id:string)=>{
  const q=quiz;if(!q||q.done||q.right)return;
  if(id===QUIZ[q.at].at)return;
  if(id===QUIZ[q.at].answer){haptic.medium();setQuiz({...q,right:true,score:q.score+(q.wrong.length?0:1)});}
  // Cords and vessels aren't on offer, so a tap on them isn't a mistake.
  else if(QUIZ[q.at].options.includes(id)){haptic.light();setQuiz({...q,wrong:q.wrong.includes(id)?q.wrong:[...q.wrong,id],nudge:q.nudge+1});}
 };
 answer.current=choose;
 const advance=()=>{
  const q=quiz;if(!q)return;haptic.light();
  if(q.at+1<QUIZ.length){setQuiz({...q,at:q.at+1,right:false,wrong:[]});return;}
  useRooms.getState().noteQuiz(id,q.score);useStudy.getState().markActive();setQuiz({...q,done:true});
 };
 const name=(part:string)=>t(`${id}.${part}` as Key);

 return (
  <section className={`hr is-${id}${ready?' is-ready':''}`} role="dialog" aria-modal="true" aria-label={t(k('title'))}>
   <div className="hr-stage" ref={host}/>
   {!ready&&<p className="hr-loading" role="status">{failed?t(k('error')):t(k('loading'))}</p>}

   <header className="hr-top">
    <button type="button" className="hr-round" aria-label={t(k('close'))} onClick={leave}><X size={22} aria-hidden="true"/></button>
    <h2 className="hr-title">{t(k('title'))}</h2>
    {def.sound?<button type="button" className="hr-round" aria-pressed={soundOn} aria-label={soundOn?t(k('soundOff')):t(k('soundOn'))} onClick={toggleSound}>
     {soundOn?<Volume2 size={21} aria-hidden="true"/>:<VolumeX size={21} aria-hidden="true"/>}
    </button>:<span className="hr-spacer"/>}
   </header>

   {tab==='dig'&&(
    <nav className="hr-rail" aria-label={t('rooms.levels')}>
     {LEVELS.map((d,i)=>(
      <button key={d} type="button" className={`hr-tick${i===level?' is-now':i<level?' is-past':''}`} aria-label={t(`${id}.depth.${d}` as Key)} aria-current={i===level?'step':undefined} onClick={()=>go(i)}>
       <span aria-hidden="true"/>
      </button>
     ))}
    </nav>
   )}

   <div className="hr-panel" ref={panel}>
    <div className="hr-card">
     {tab==='dig'&&(picked
      ?<PartCard key={picked} room={id} id={picked} name={name(picked)} onBack={()=>setPicked(null)}/>
      :<Level key={depth} def={def} depth={depth} level={level} cut={cut} onCut={v=>{setCut(v);scene.current?.setCut(v);}} go={go}/>)}
     {tab==='journey'&&(
      <div className="hr-body" key={step}>
       <p className="hr-kicker">{t('rooms.step',{n:step+1,total:JOURNEY.length})}</p>
       <h3 className="hr-name">{t(`${id}.step${step+1}` as Key)}</h3>
       <p className="hr-text">{t(`${id}.step${step+1}Body` as Key)}</p>
       {def.legend&&<p className="hr-legend">{def.legend.map(l=><span key={l.key} style={{'--c':l.color} as CSSProperties}>{t(l.key)}</span>)}</p>}
       <div className="hr-row">
        <button type="button" className="hr-btn is-icon" disabled={step===0} aria-label={t('rooms.prev')} onClick={()=>{setStep(step-1);haptic.light();}}><ChevronLeft size={22} className="ico-flip" aria-hidden="true"/></button>
        <Dots n={JOURNEY.length} at={step}/>
        {step<JOURNEY.length-1
         ?<button type="button" className="hr-btn is-primary" onClick={()=>{setStep(step+1);haptic.light();}}>{t('rooms.next')}<ChevronRight size={20} className="ico-flip" aria-hidden="true"/></button>
         :<button type="button" className="hr-btn is-primary" onClick={()=>{setStep(0);haptic.light();}}><RotateCcw size={18} aria-hidden="true"/>{t('rooms.again')}</button>}
       </div>
      </div>
     )}
     {tab==='play'&&(picked
      ?<PartCard key={picked} room={id} id={picked} name={name(picked)} onBack={()=>setPicked(null)}/>
      :<Play set={setPlay} clock={clock}/>)}
     {tab==='quiz'&&(!quiz?(
      <div className="hr-body">
       <h3 className="hr-name">{t(k('quizTitle'))}</h3>
       <p className="hr-text">{t(k('quizBody'))}</p>
       <button type="button" className="hr-btn is-primary is-wide" onClick={()=>{setQuiz(NEW_QUIZ);haptic.medium();}}>{t(k('quizStart'))}</button>
      </div>
     ):quiz.done?(
      <div className="hr-body hr-done">
       <span className="hr-badge" aria-hidden="true"><Badge size={34}/></span>
       <h3 className="hr-name">{quiz.score===QUIZ.length?t(k('quizPerfect')):t(k('quizDone'))}</h3>
       <p className="hr-text">{t('rooms.quizScore',{k:quiz.score,n:QUIZ.length})}</p>
       <p className="hr-earned">{t(k('quizBadge'))}</p>
       <div className="hr-row">
        <button type="button" className="hr-btn" onClick={()=>pickTab('journey')}>{t(k('quizJourney'))}</button>
        <button type="button" className="hr-btn is-primary" onClick={()=>{setQuiz(NEW_QUIZ);haptic.medium();}}>{t(k('quizAgain'))}</button>
       </div>
      </div>
     ):(
      <div className="hr-body">
       <p className="hr-kicker">{t(k('quizAt'),{place:name(QUIZ[quiz.at].at)})}</p>
       <h3 className="hr-name">{t(k('quizAsk'))}</h3>
       <div className="hr-options">
        {QUIZ[quiz.at].options.map(id=>{
         const right=quiz.right&&id===QUIZ[quiz.at].answer,wrong=quiz.wrong.includes(id);
         return <button key={id} type="button" className={`hr-option${right?' is-right':wrong?' is-wrong':''}`} disabled={quiz.right||wrong} onClick={()=>choose(id)}>{name(id)}</button>;
        })}
       </div>
       {quiz.right?(
        <>
         <p className="hr-text" role="status"><strong className="hr-yes">{t('rooms.quizRight')}</strong> {t(`${id}.${QUIZ[quiz.at].answer}.text` as Key)}</p>
         <button type="button" className="hr-btn is-primary is-wide" onClick={advance}>{t('rooms.next')}<ChevronRight size={20} className="ico-flip" aria-hidden="true"/></button>
        </>
       ):<p key={quiz.nudge} className={`hr-fine${quiz.wrong.length?' is-nudge':''}`} role="status">{t(quiz.wrong.length?'rooms.quizWrong':k('quizTap'))}</p>}
       <Dots n={QUIZ.length} at={quiz.at}/>
      </div>
     ))}
    </div>

    <div className="hr-tabs" role="tablist" aria-label={t('rooms.tabs')}>
     {TABS.map(({id:tid,icon:Icon})=>(
      <button key={tid} type="button" role="tab" aria-selected={tab===tid} className="hr-tab" onClick={()=>pickTab(tid)}>
       <Icon size={20} aria-hidden="true"/><span>{t(k(`tab.${tid}`))}</span>
      </button>
     ))}
    </div>
   </div>
  </section>
 );
}

interface QuizState {at:number;right:boolean;wrong:string[];score:number;done:boolean;nudge:number}
const NEW_QUIZ:QuizState={at:0,right:false,wrong:[],score:0,done:false,nudge:0};

function Dots({n,at}:{n:number;at:number}){
 return <span className="hr-dots" aria-hidden="true">{Array.from({length:n},(_,i)=><i key={i} className={i===at?'is-now':i<at?'is-past':''}/>)}</span>;
}

function Level({def,depth,level,cut,onCut,go}:{def:RoomDef;depth:string;level:number;cut:number;onCut:(v:number)=>void;go:(n:number)=>void}){
 const t=useT(),total=def.levels.length,last=level===total-1,k=(n:string)=>roomKey(def.id,n);
 return (
  <div className="hr-body hr-level">
   <p className="hr-kicker">{t('rooms.level',{n:level+1,total})}</p>
   <h3 className="hr-name">{t(`${def.id}.depth.${depth}` as Key)}</h3>
   <p className="hr-text">{t(`${def.id}.depth.${depth}Body` as Key)}</p>
   {def.cutLevels.includes(depth)&&<input className="hr-range" type="range" min={0} max={1} step={.01} value={cut} aria-label={t(k('cut'))} aria-valuetext={`${Math.round(cut*100)}%`} onChange={e=>onCut(Number(e.target.value))}/>}
   <p className="hr-fine">{t('rooms.tapHint')}{level===0||level===total-2?` ${t(k('note'))}`:''}</p>
   <div className="hr-row">
    {level>0&&!last&&<button type="button" className="hr-btn is-icon" aria-label={t('rooms.up')} onClick={()=>go(level-1)}><ArrowUp size={22} aria-hidden="true"/></button>}
    {last
     ?<button type="button" className="hr-btn is-primary is-wide" onClick={()=>go(0)}><ArrowUp size={20} aria-hidden="true"/>{t('rooms.top')}</button>
     :<button type="button" className="hr-btn is-primary is-wide" onClick={()=>go(level+1)}><ArrowDown size={20} aria-hidden="true"/>{t('rooms.deeper')}</button>}
   </div>
  </div>
 );
}

function PartCard({room,id,name,onBack}:{room:string;id:string;name:string;onBack:()=>void}){
 const t=useT(),lang=useLanguage(),[more,setMore]=useState(false);
 return (
  <div className="hr-body" role="status">
   <div className="hr-part">
    <div className="hr-said"><h3 className="hr-name">{name}</h3><SayIt name={name} language={lang}/></div>
    <button type="button" className="hr-round is-small" aria-label={t('rooms.back')} onClick={onBack}><X size={18} aria-hidden="true"/></button>
   </div>
   <p className="hr-text">{t(`${room}.${id}.text` as Key)}</p>
   {more&&<p className="hr-text">{t(`${room}.${id}.more` as Key)}</p>}
   <button type="button" className="hr-link" aria-expanded={more} onClick={()=>{setMore(!more);haptic.light();}}>{t(more?'rooms.less':'rooms.more')}</button>
  </div>
 );
}
