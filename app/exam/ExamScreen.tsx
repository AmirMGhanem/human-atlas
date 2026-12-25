import {useEffect, useId, useRef, useState, type RefObject} from 'react';
import {ArrowLeft, ArrowRight, Check, Flag, LocateFixed, Timer, X} from 'lucide-react';
import {useAtlas} from '../store';
import type {MarkerScreen, Spot, Viewer} from '../viewer';
import {markerBus} from '../ui/Pins';
import {useConceptName, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {backToResult, closeExam, goTo, handIn, pickAnswer, type Run} from './run';
import ExamResult from './ExamResult';
import '../play/play.css';
import './exam.css';

/** An exam on screen: the pin on the body, the answers, one clock. Its result covers the body; a station can be looked at
 *  again from there. */
export default function ExamScreen({run,viewer}:{run:Run;viewer:RefObject<Viewer|null>}){
 if(run.phase==='done')return <ExamResult run={run}/>;
 return <Stations key={run.id} run={run} viewer={viewer}/>;
}

/** Pins found so far, by exam and structure: looking for a good spot takes a moment. */
let spots:{run:number;map:Map<string,Spot|null>}={run:0,map:new Map()};

function Stations({run,viewer}:{run:Run;viewer:RefObject<Viewer|null>}){
 const t=useT(),conceptName=useConceptName(),index=useAtlas(s=>s.index)!,insets=useAtlas(s=>s.insets),setInsets=useAtlas(s=>s.setInsets);
 const panel=useRef<HTMLDivElement>(null),head=useRef<HTMLDivElement>(null),titleId=useId();
 const [asking,setAsking]=useState<'handIn'|'leave'|'list'|null>(null);
 const s=run.stations[run.at],look=run.phase==='look',n=run.stations.length,last=run.at===n-1,picked=run.picked[run.at];
 const spot=useRef<Spot|null>(null);

 useEffect(()=>{
  const el=panel.current;if(!el)return;
  const apply=()=>{
   const r=el.getBoundingClientRect(),top=head.current?.getBoundingClientRect().bottom??0,side=r.left>innerWidth/2||r.right<innerWidth/2;
   setInsets(side?{top:20,bottom:20,left:r.right<innerWidth/2?r.right+12:0,right:r.left>innerWidth/2?innerWidth-r.left+12:0}:{bottom:innerHeight-r.top+12,left:0,right:0,top:top+8});
  };
  const ro=new ResizeObserver(apply);ro.observe(el);window.addEventListener('resize',apply);apply();
  return ()=>{ro.disconnect();window.removeEventListener('resize',apply);setInsets({bottom:0,left:0,right:0,top:0});};
 },[setInsets]);
 // The pin of this station. page.tsx has set its layers by now (parents' effects run after ours, hence the short wait).
 useEffect(()=>{
  const v=viewer.current,parts=index.concept(s.id)?.parts;if(!v||!parts)return;
  if(spots.run!==run.id)spots={run:run.id,map:new Map()};
  v.setMarkers(null);
  const id=setTimeout(()=>{
   if(!spots.map.has(s.id))spots.map.set(s.id,v.spot(parts));
   const at=spot.current=spots.map.get(s.id)??null;
   if(at){v.setMarkers([{id:'exam',pos:at.pos,part:at.part,parts}]);v.frameSpot(at);}else v.frameParts(parts,undefined,true);
  },40);
  return()=>{clearTimeout(id);v.setMarkers(null);};
 },[run.id,s.id,index,viewer]);
 useEffect(()=>{if(spot.current)viewer.current?.frameSpot(spot.current);},[insets.bottom,insets.left,insets.right,insets.top,viewer]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key!=='Escape')return;e.preventDefault();if(look)backToResult();else setAsking(a=>a?null:'leave');};
  document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
 },[look]);

 const open=run.picked.filter(p=>p===null).length,center=()=>{if(spot.current)viewer.current?.frameSpot(spot.current);haptic.light();};
 return (
  <section className={`rd ex${look?' is-look':''}`} aria-labelledby={titleId}>
   <ExamPin label={String(run.at+1)}/>
   <header className="rd-top">
    <button type="button" className="pl-round" aria-label={t(look?'ex.toResult':'ex.leave')} onClick={()=>{haptic.light();if(look)backToResult();else setAsking('leave');}}>{look?<ArrowLeft size={21} className="ico-flip"/>:<X size={21}/>}</button>
    <div className="rd-hud ex-hud" ref={head}>
     {look?<span className="ex-count">{t('ex.pin',{i:run.at+1,n})}</span>
      :<button type="button" className="ex-count" aria-haspopup="dialog" onClick={()=>{setAsking('list');haptic.light();}}>{t('ex.pin',{i:run.at+1,n})}<span className="ex-meter" aria-hidden="true"><i style={{transform:`scaleX(${(n-open)/n})`}}/></span></button>}
     {!look&&<ExamClock run={run}/>}
    </div>
    <button type="button" className="pl-round" aria-label={t('ex.center')} onClick={center}><LocateFixed size={20}/></button>
   </header>
   <div className="rd-panel" ref={panel}>
    <div className="rd-card"><h2 id={titleId} className="ex-q">{t('ex.question')}</h2></div>
    <div className="rd-choices" role="radiogroup" aria-labelledby={titleId}>{s.choices.map((id,i)=>{
     const c=index.concept(id),cls=look?(id===s.id?'is-right':id===picked?'is-wrong':'is-dim'):picked===id?'is-picked':'';
     return <button key={s.id+id} type="button" role="radio" aria-checked={picked===id} className={`rd-choice ${cls}`} style={{'--i':i} as React.CSSProperties} disabled={look} onClick={()=>{pickAnswer(id);haptic.light();}}>
      <span>{c?conceptName(c):''}</span>{look&&id===s.id&&<Check size={18} aria-hidden="true"/>}{look&&id===picked&&id!==s.id&&<X size={18} aria-hidden="true"/>}{!look&&picked===id&&<Check size={18} aria-hidden="true"/>}
     </button>;})}</div>
    <div className="rd-row ex-nav">
     <button type="button" className="pl-btn" disabled={!run.at} onClick={()=>{goTo(run.at-1);haptic.light();}}><ArrowLeft size={19} className="ico-flip" aria-hidden="true"/>{t('ex.prev')}</button>
     {last?<button type="button" className="pl-btn is-primary" onClick={()=>{haptic.light();if(look)backToResult();else setAsking('handIn');}}>{look?t('ex.toResult'):<><Flag size={18} aria-hidden="true"/>{t('ex.handIn')}</>}</button>
      :<button type="button" className="pl-btn is-primary" onClick={()=>{goTo(run.at+1);haptic.light();}}>{t('game.next')}<ArrowRight size={19} className="ico-flip" aria-hidden="true"/></button>}
    </div>
   </div>
   {asking&&!look&&<Ask onClose={()=>setAsking(null)} title={asking==='list'?t('ex.pins'):t(asking==='leave'?'ex.leaveAsk':'ex.handInAsk')}>
    {asking==='list'&&<ol className="ex-grid">{run.stations.map((x,i)=><li key={x.id}><button type="button" className={run.picked[i]?'is-done':''} aria-current={i===run.at?'step':undefined}
     aria-label={`${t('ex.pin',{i:i+1,n})}, ${t(run.picked[i]?'ex.answered':'ex.none')}`} onClick={()=>{goTo(i);setAsking(null);haptic.light();}}>{i+1}</button></li>)}</ol>}
    {asking==='leave'?<p>{t('ex.leaveBody')}</p>:<p>{open?t('ex.unanswered',{n:open}):t('ex.allAnswered')}</p>}
    {asking==='leave'
     ?<><button type="button" className="pl-btn is-primary" onClick={()=>setAsking(null)}>{t('ex.keep')}</button><button type="button" className="pl-btn" onClick={()=>{haptic.medium();closeExam();}}>{t('ex.leave')}</button></>
     :<><button type="button" className="pl-btn is-primary" onClick={()=>{haptic.medium();handIn();}}><Flag size={18} aria-hidden="true"/>{t('ex.handIn')}</button><button type="button" className="pl-btn" onClick={()=>setAsking(null)}>{t('ex.keep')}</button></>}
   </Ask>}
  </section>
 );
}

function Ask({title,children,onClose}:{title:string;children:React.ReactNode;onClose:()=>void}){
 const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{box.current?.focus();},[]);
 return <div className="rd-pause" role="dialog" aria-modal="true" aria-label={title} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="rd-pause-box ex-ask" ref={box} tabIndex={-1}><h2 className="pl-title">{title}</h2>{children}</div></div>;
}

/** Time left in the exam. Handed in by itself when it is up. */
function ExamClock({run}:{run:Run}){
 const t=useT(),[left,setLeft]=useState(()=>run.endsAt-Date.now());
 useEffect(()=>{
  const tick=()=>{const l=run.endsAt-Date.now();setLeft(l);if(l<=0){haptic.medium();handIn();}};
  tick();const id=setInterval(tick,500);document.addEventListener('visibilitychange',tick);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick);};
 },[run.endsAt]);
 const s=Math.max(0,Math.ceil(left/1000)),text=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
 return <span className={`ex-clock${s<=60?' is-low':''}`} role="timer" aria-label={`${t('play.timeLeft')}: ${text}`}><Timer size={16} aria-hidden="true"/><bdi>{text}</bdi></span>;
}

/** The numbered pin. Moved directly in the DOM, like the muscle-card pins. */
export function ExamPin({label}:{label:string}){
 const el=useRef<HTMLDivElement>(null);
 useEffect(()=>markerBus.on(ms=>{const m=ms.find(x=>x.id==='exam');if(el.current)place(el.current,m);}),[]);
 return <div className="ex-pins" aria-hidden="true"><div ref={el} className="ex-pin is-gone"><b>{label}</b><i/></div></div>;
}
export function place(el:HTMLElement,m:MarkerScreen|undefined){
 el.classList.toggle('is-gone',!m);if(!m)return;
 // Still shown, but faint, while the body is turned so that the spot faces away: the exam never hides where it was.
 el.classList.toggle('is-behind',!m.visible);el.style.transform=`translate3d(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px,0)`;
}
