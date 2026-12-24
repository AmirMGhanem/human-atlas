import {useCallback, useEffect, useRef, useState, type CSSProperties} from 'react';
import {Activity, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Droplet, HeartPulse, Layers, RotateCcw, Sparkles, Volume2, VolumeX, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {useT, type Key} from '../i18n';
import {haptic} from '../ui/haptics';
import {DEPTHS, HeartScene, type Depth, type Tappable} from './heartScene';
import {ecgAt} from './beat';
import {JOURNEY, QUIZ} from './journey';
import {HeartSound} from './sound';
import {useRooms} from './progress';
import './heart.css';

type Tab='dig'|'blood'|'beat'|'quiz';
const TABS:{id:Tab;icon:typeof Layers}[]=[{id:'dig',icon:Layers},{id:'blood',icon:Droplet},{id:'beat',icon:Activity},{id:'quiz',icon:Sparkles}];
const REST=68;
const rateKey=(b:number):Key=>b<58?'heart.rate.sleep':b<88?'heart.rate.rest':b<112?'heart.rate.walk':b<150?'heart.rate.jog':'heart.rate.sprint';

/** The heart, full screen: dig through seven levels, follow the blood, change the pace, or be quizzed on the route. */
export default function HeartRoom({reduceMotion,dpr}:{reduceMotion:boolean;dpr:number}){
 const t=useT();
 const close=useAtlas(s=>s.openRoom);
 const host=useRef<HTMLDivElement>(null),panel=useRef<HTMLDivElement>(null),scene=useRef<HeartScene|null>(null);
 const sound=useRef<HeartSound|null>(null),clock=useRef<((t:number,bpm:number)=>void)|null>(null);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[soundOn,setSoundOn]=useState(false);
 const [tab,setTab]=useState<Tab>('dig'),[level,setLevel]=useState(0),[cut,setCut]=useState(1),[picked,setPicked]=useState<Tappable|null>(null);
 const [step,setStep]=useState(0),[bpm,setBpm]=useState(REST);
 const [quiz,setQuiz]=useState<QuizState|null>(null);
 const depth=DEPTHS[level];
 // The scene outlives renders; its callbacks read the latest state here.
 const live=useRef({tab,quiz,soundOn});live.current={tab,quiz,soundOn};
 const answer=useRef<(id:Tappable)=>void>(()=>{});

 useEffect(()=>{
  if(!host.current)return;
  const s=new HeartScene(host.current,{
   onReady:()=>setReady(true),
   onError:()=>setFailed(true),
   onBeat:(second)=>{
    if(live.current.soundOn)sound.current?.beat(second);
    if(!second&&live.current.tab==='beat')haptic.light();
   },
   onClock:(a,b)=>clock.current?.(a,b),
   onTap:id=>{
    if(live.current.tab==='quiz'){if(id)answer.current(id);return;}
    if(live.current.tab==='blood')return;
    if(id)haptic.light();setPicked(id);
   },
  },{dpr,reduced:reduceMotion});
  scene.current=s;
  if(import.meta.env.DEV)Object.assign(window as object,{__heart:s});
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
 useEffect(()=>{
  const s=scene.current;if(!s)return;
  s.setBlood(tab==='blood'||tab==='quiz');
  s.setDepth(tab==='dig'?depth:tab==='beat'?'surface':'chambers');
  s.setRate(tab==='beat'?bpm:REST);
  if(tab==='dig'&&depth==='chambers')s.setCut(null);
 },[tab,depth,ready]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(tab==='beat')scene.current?.setRate(bpm);},[bpm,tab]);
 useEffect(()=>{
  const s=scene.current;if(!s||!ready)return;
  if(tab==='blood')s.focus(step===4?null:JOURNEY[step],false);
  else if(tab==='quiz')s.focus(quiz&&!quiz.done?(quiz.right?QUIZ[quiz.at].answer:QUIZ[quiz.at].at):null,false);
  else s.focus(picked);
 },[tab,step,quiz,picked,ready,depth]);

 const go=useCallback((n:number)=>{
  const v=Math.min(DEPTHS.length-1,Math.max(0,n));setLevel(v);setPicked(null);setCut(1);useRooms.getState().noteDepth(v);haptic.medium();
 },[]);
 const pickTab=(id:Tab)=>{if(id===tab){return;}setTab(id);setPicked(null);if(id==='blood')setStep(0);if(id==='quiz')setQuiz(null);haptic.light();};
 const toggleSound=()=>{
  sound.current??=new HeartSound();const on=!soundOn;
  if(on)sound.current.start();else sound.current.stop();setSoundOn(on);
 };
 const leave=()=>{close(null);haptic.light();};
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close(null);};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[close]);

 // Quiz: an answer by button or by tapping the heart.
 const choose=(id:Tappable)=>{
  const q=quiz;if(!q||q.done||q.right)return;
  if(id===QUIZ[q.at].at)return;
  if(id===QUIZ[q.at].answer){haptic.medium();setQuiz({...q,right:true,score:q.score+(q.wrong.length?0:1)});}
  // Cords and vessels aren't on offer, so a tap on them isn't a mistake.
  else if(QUIZ[q.at].options.includes(id as never)){haptic.light();setQuiz({...q,wrong:q.wrong.includes(id)?q.wrong:[...q.wrong,id],nudge:q.nudge+1});}
 };
 answer.current=choose;
 const advance=()=>{
  const q=quiz;if(!q)return;haptic.light();
  if(q.at+1<QUIZ.length){setQuiz({...q,at:q.at+1,right:false,wrong:[]});return;}
  useRooms.getState().noteQuiz(q.score);useStudy.getState().markActive();setQuiz({...q,done:true});
 };
 const name=(id:Tappable)=>t(`heart.${id}` as Key);

 return (
  <section className={`hr${ready?' is-ready':''}`} role="dialog" aria-modal="true" aria-label={t('heart.title')}>
   <div className="hr-stage" ref={host}/>
   {!ready&&<p className="hr-loading" role="status">{failed?t('heart.error'):t('heart.loading')}</p>}

   <header className="hr-top">
    <button type="button" className="hr-round" aria-label={t('heart.close')} onClick={leave}><X size={22} aria-hidden="true"/></button>
    <h2 className="hr-title">{t('heart.title')}</h2>
    <button type="button" className="hr-round" aria-pressed={soundOn} aria-label={soundOn?t('heart.soundOff'):t('heart.soundOn')} onClick={toggleSound}>
     {soundOn?<Volume2 size={21} aria-hidden="true"/>:<VolumeX size={21} aria-hidden="true"/>}
    </button>
   </header>

   {tab==='dig'&&(
    <nav className="hr-rail" aria-label={t('heart.levels')}>
     {DEPTHS.map((d,i)=>(
      <button key={d} type="button" className={`hr-tick${i===level?' is-now':i<level?' is-past':''}`} aria-label={t(`heart.depth.${d}` as Key)} aria-current={i===level?'step':undefined} onClick={()=>go(i)}>
       <span aria-hidden="true"/>
      </button>
     ))}
    </nav>
   )}

   <div className="hr-panel" ref={panel}>
    <div className="hr-card">
     {tab==='dig'&&(picked
      ?<PartCard key={picked} id={picked} name={name(picked)} onBack={()=>setPicked(null)}/>
      :<Level key={depth} depth={depth} level={level} cut={cut} onCut={v=>{setCut(v);scene.current?.setCut(v);}} go={go}/>)}
     {tab==='blood'&&(
      <div className="hr-body" key={step}>
       <p className="hr-kicker">{t('heart.step',{n:step+1,total:JOURNEY.length})}</p>
       <h3 className="hr-name">{t(`heart.blood${step+1}` as Key)}</h3>
       <p className="hr-text">{t(`heart.blood${step+1}Body` as Key)}</p>
       <p className="hr-legend"><span style={{'--c':'#5b82dc'} as CSSProperties}>{t('heart.legendLow')}</span><span style={{'--c':'#e5493a'} as CSSProperties}>{t('heart.legendHigh')}</span></p>
       <div className="hr-row">
        <button type="button" className="hr-btn is-icon" disabled={step===0} aria-label={t('heart.prev')} onClick={()=>{setStep(step-1);haptic.light();}}><ChevronLeft size={22} className="ico-flip" aria-hidden="true"/></button>
        <Dots n={JOURNEY.length} at={step}/>
        {step<JOURNEY.length-1
         ?<button type="button" className="hr-btn is-primary" onClick={()=>{setStep(step+1);haptic.light();}}>{t('heart.next')}<ChevronRight size={20} className="ico-flip" aria-hidden="true"/></button>
         :<button type="button" className="hr-btn is-primary" onClick={()=>{setStep(0);haptic.light();}}><RotateCcw size={18} aria-hidden="true"/>{t('heart.again')}</button>}
       </div>
      </div>
     )}
     {tab==='beat'&&(picked
      ?<PartCard key={picked} id={picked} name={name(picked)} onBack={()=>setPicked(null)}/>
      :<div className="hr-body">
       <div className="hr-bpm"><strong>{bpm}</strong><span>{t('heart.bpm')}</span><em>{t(rateKey(bpm))}</em></div>
       <Ecg clock={clock} label={t('heart.ecg')}/>
       <input className="hr-range" type="range" dir="ltr" min={45} max={180} step={1} value={bpm} aria-label={t('heart.rate')} aria-valuetext={`${bpm} ${t('heart.bpm')}`} onChange={e=>setBpm(Number(e.target.value))}/>
       <p className="hr-text">{t('heart.rateBody')}</p>
       <p className="hr-fine">{t('heart.perDay',{n:bpm*1440})} · {t('heart.typical')}</p>
      </div>)}
     {tab==='quiz'&&(!quiz?(
      <div className="hr-body">
       <h3 className="hr-name">{t('heart.quizTitle')}</h3>
       <p className="hr-text">{t('heart.quizBody')}</p>
       <button type="button" className="hr-btn is-primary is-wide" onClick={()=>{setQuiz(NEW_QUIZ);haptic.medium();}}>{t('heart.quizStart')}</button>
      </div>
     ):quiz.done?(
      <div className="hr-body hr-done">
       <span className="hr-badge" aria-hidden="true"><HeartPulse size={34}/></span>
       <h3 className="hr-name">{quiz.score===QUIZ.length?t('heart.quizPerfect'):t('heart.quizDone')}</h3>
       <p className="hr-text">{t('heart.quizScore',{k:quiz.score,n:QUIZ.length})}</p>
       <p className="hr-earned">{t('heart.quizBadge')}</p>
       <div className="hr-row">
        <button type="button" className="hr-btn" onClick={()=>pickTab('blood')}>{t('heart.quizBlood')}</button>
        <button type="button" className="hr-btn is-primary" onClick={()=>{setQuiz(NEW_QUIZ);haptic.medium();}}>{t('heart.quizAgain')}</button>
       </div>
      </div>
     ):(
      <div className="hr-body">
       <p className="hr-kicker">{t('heart.quizAt',{place:name(QUIZ[quiz.at].at)})}</p>
       <h3 className="hr-name">{t('heart.quizAsk')}</h3>
       <div className="hr-options">
        {QUIZ[quiz.at].options.map(id=>{
         const right=quiz.right&&id===QUIZ[quiz.at].answer,wrong=quiz.wrong.includes(id);
         return <button key={id} type="button" className={`hr-option${right?' is-right':wrong?' is-wrong':''}`} disabled={quiz.right||wrong} onClick={()=>choose(id)}>{name(id)}</button>;
        })}
       </div>
       {quiz.right?(
        <>
         <p className="hr-text" role="status"><strong className="hr-yes">{t('heart.quizRight')}</strong> {t(`heart.${QUIZ[quiz.at].answer}.text` as Key)}</p>
         <button type="button" className="hr-btn is-primary is-wide" onClick={advance}>{t('heart.next')}<ChevronRight size={20} className="ico-flip" aria-hidden="true"/></button>
        </>
       ):<p key={quiz.nudge} className={`hr-fine${quiz.wrong.length?' is-nudge':''}`} role="status">{t(quiz.wrong.length?'heart.quizWrong':'heart.quizTap')}</p>}
       <Dots n={QUIZ.length} at={quiz.at}/>
      </div>
     ))}
    </div>

    <div className="hr-tabs" role="tablist" aria-label={t('heart.tabs')}>
     {TABS.map(({id,icon:Icon})=>(
      <button key={id} type="button" role="tab" aria-selected={tab===id} className="hr-tab" onClick={()=>pickTab(id)}>
       <Icon size={20} aria-hidden="true"/><span>{t(`heart.tab.${id}` as Key)}</span>
      </button>
     ))}
    </div>
   </div>
  </section>
 );
}

interface QuizState {at:number;right:boolean;wrong:Tappable[];score:number;done:boolean;nudge:number}
const NEW_QUIZ:QuizState={at:0,right:false,wrong:[],score:0,done:false,nudge:0};

function Dots({n,at}:{n:number;at:number}){
 return <span className="hr-dots" aria-hidden="true">{Array.from({length:n},(_,i)=><i key={i} className={i===at?'is-now':i<at?'is-past':''}/>)}</span>;
}

function Level({depth,level,cut,onCut,go}:{depth:Depth;level:number;cut:number;onCut:(v:number)=>void;go:(n:number)=>void}){
 const t=useT(),last=level===DEPTHS.length-1;
 return (
  <div className="hr-body hr-level">
   <p className="hr-kicker">{t('heart.level',{n:level+1,total:DEPTHS.length})}</p>
   <h3 className="hr-name">{t(`heart.depth.${depth}` as Key)}</h3>
   <p className="hr-text">{t(`heart.depth.${depth}Body` as Key)}</p>
   {depth==='chambers'&&<input className="hr-range" type="range" min={0} max={1} step={.01} value={cut} aria-label={t('heart.cut')} aria-valuetext={`${Math.round(cut*100)}%`} onChange={e=>onCut(Number(e.target.value))}/>}
   <p className="hr-fine">{t('heart.tapHint')}{level===0||level===5?` ${t('heart.note')}`:''}</p>
   <div className="hr-row">
    {level>0&&!last&&<button type="button" className="hr-btn is-icon" aria-label={t('heart.up')} onClick={()=>go(level-1)}><ArrowUp size={22} aria-hidden="true"/></button>}
    {last
     ?<button type="button" className="hr-btn is-primary is-wide" onClick={()=>go(0)}><ArrowUp size={20} aria-hidden="true"/>{t('heart.top')}</button>
     :<button type="button" className="hr-btn is-primary is-wide" onClick={()=>go(level+1)}><ArrowDown size={20} aria-hidden="true"/>{t('heart.deeper')}</button>}
   </div>
  </div>
 );
}

function PartCard({id,name,onBack}:{id:Tappable;name:string;onBack:()=>void}){
 const t=useT(),[more,setMore]=useState(false);
 return (
  <div className="hr-body" role="status">
   <div className="hr-part">
    <h3 className="hr-name">{name}</h3>
    <button type="button" className="hr-round is-small" aria-label={t('heart.back')} onClick={onBack}><X size={18} aria-hidden="true"/></button>
   </div>
   <p className="hr-text">{t(`heart.${id}.text` as Key)}</p>
   {more&&<p className="hr-text">{t(`heart.${id}.more` as Key)}</p>}
   <button type="button" className="hr-link" aria-expanded={more} onClick={()=>{setMore(!more);haptic.light();}}>{t(more?'heart.less':'heart.more')}</button>
  </div>
 );
}

/** A live ECG trace, drawn from the same clock that moves the heart. */
function Ecg({clock,label}:{clock:{current:((t:number,bpm:number)=>void)|null};label:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const c=ref.current;if(!c)return;
  const g=c.getContext('2d')!,dpr=Math.min(3,window.devicePixelRatio||1);
  let w=0,h=0,x=0,last=0,y0=0;
  const size=()=>{w=c.clientWidth;h=c.clientHeight;c.width=w*dpr;c.height=h*dpr;g.setTransform(dpr,0,0,dpr,0,0);x=0;y0=h*.72;};size();
  const ro=new ResizeObserver(size);ro.observe(c);
  clock.current=(t,bpm)=>{
   // The pen sweeps left to right, wiping a little ahead of itself like a bedside monitor.
   const now=performance.now(),dt=Math.min(.05,(now-(last||now))/1000);last=now;
   const nx=x+dt*92,y=h*.72-ecgAt(t,bpm)*h*.6;
   g.clearRect(x+1,0,26,h);g.strokeStyle='#FF8A7A';g.lineWidth=2.2;g.lineCap='round';g.lineJoin='round';
   if(dt>0){g.beginPath();g.moveTo(x,y0);g.lineTo(nx,y);g.stroke();}
   x=nx;y0=y;if(x>w){x=0;g.clearRect(0,0,26,h);}
  };
  return()=>{ro.disconnect();clock.current=null;};
 },[clock]);
 return <canvas ref={ref} className="hr-ecg" role="img" aria-label={label}/>;
}
