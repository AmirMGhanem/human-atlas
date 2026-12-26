import {useEffect, useMemo, useRef, useState, type CSSProperties} from 'react';
import {Bone, BookOpen, Check, ChevronRight, Droplets, Dumbbell, Flame, Sparkles, X, type LucideIcon} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {factText, type MuscleCard} from '../study/cards';
import {useConceptName, useLanguage, useT, type Key} from '../i18n';
import {pathTo} from '../search';
import {haptic} from '../ui/haptics';
import SayIt from '../ui/SayIt';
import {restSound, sound, unlockSound} from '../play/sound';
import {ArmScene, LEGEND, type Layer, type Move, type State} from './scene';
import type {ArmData, Role} from './kinematics';
import {answer, NEW_QUIZ, next, QUIZ, SAY, sayAt, sayKey, spotOf, SPOTS, type QuizState} from './words';
import {useMove, type MoveAt} from './state';
import '../rooms/rooms.css';
import './move.css';

/** The Move section: its home, the arm to take by the hand, and the quiz. */
export default function MoveSection({reduceMotion,dpr}:{reduceMotion:boolean;dpr:number}){
 const at=useMove(s=>s.at);
 // Leaving the section (another tab, a card on the body) starts it at its home next time.
 useEffect(()=>()=>useMove.getState().open('home'),[]);
 return at==='home'?<MoveHome/>:<Arm at={at} reduceMotion={reduceMotion} dpr={dpr}/>;
}

const CARDS:{id:Exclude<MoveAt,'home'>;name:Key;line:Key}[]=[{id:'bend',name:'move.bend',line:'move.bendCard'},{id:'turn',name:'move.turn',line:'move.turnCard'},{id:'quiz',name:'move.quiz',line:'move.quizCard'}];
function MoveHome(){
 const t=useT(),open=useMove(s=>s.open),best=useMove(s=>s.best),leave=useAtlas(s=>s.openRoom);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')leave(null);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[leave]);
 return (
  <section className="hr rh is-move" aria-label={t('move.title')}>
   <div className="rh-scroll">
    <header className="rh-head"><h2 className="rh-title">{t('move.title')}</h2><p className="rh-sub">{t('move.sub')}</p></header>
    <ul className="rh-grid">
     {CARDS.map(c=>(
      <li key={c.id}>
       <button type="button" className={`rh-card is-move mv-card is-${c.id}`} onClick={()=>{if(c.id==='quiz')unlockSound();open(c.id);haptic.medium();}}>
        <img className="rh-img" src={`move/${c.id}.webp`} alt="" draggable={false}/>
        <span className="rh-text">
         <span className="rh-name">{t(c.name)}</span><span className="rh-line">{t(c.line)}</span>
         {c.id==='quiz'&&best!==null&&<span className="rh-done"><Check size={15} aria-hidden="true"/>{t('move.best',{k:best,n:QUIZ.length})}</span>}
        </span>
       </button>
      </li>
     ))}
    </ul>
    <p className="rh-note">{t('move.note')}</p>
   </div>
  </section>
 );
}

const LAYERS:{id:Layer;icon:LucideIcon}[]=[{id:'muscles',icon:Dumbbell},{id:'bones',icon:Bone},{id:'blood',icon:Droplets},{id:'warmth',icon:Flame}];
type LegendKey=keyof typeof LEGEND;
const KEYS:Record<Move,Record<Layer,LegendKey[]>>={
 bend:{muscles:['shorter','longer'],bones:['bone','radius'],blood:['artery','vein'],warmth:['hot']},
 turn:{muscles:['shorter','longer'],bones:['radius','ulna'],blood:['artery','vein'],warmth:['hot']},
};
const legendText=(move:Move,k:LegendKey)=>`move.key.${k==='bone'?'humerus':k==='radius'&&move==='bend'?'forearm':k}` as Key;

function Arm({at,reduceMotion,dpr}:{at:Exclude<MoveAt,'home'>;reduceMotion:boolean;dpr:number}){
 const t=useT(),open=useMove(s=>s.open),quizOn=at==='quiz';
 const host=useRef<HTMLDivElement>(null),panel=useRef<HTMLDivElement>(null),scene=useRef<ArmScene|null>(null);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[state,setState]=useState<State>({at:0,lowering:false,dragging:false}),[known,setKnown]=useState(false);
 const [layer,setLayer]=useState<Layer>('muscles'),[picked,setPicked]=useState<string|null>(null),[quiz,setQuiz]=useState<QuizState>(NEW_QUIZ);
 const muscles=useMuscles(),move:Move=at==='turn'?'turn':'bend',q=QUIZ[quiz.at],right=quiz.last?.verdict==='right';
 const live=useRef({quizOn,muscles,choose:(_:Role)=>{}});

 const choose=(role:Role)=>{
  const n=answer(quiz,role);if(n===quiz)return;setQuiz(n);
  if(n.last!.verdict==='right'){sound.right(n.score);haptic.medium();}else{if(n.last!.verdict==='wrong')sound.wrong();haptic.light();}
 };
 live.current={quizOn,muscles,choose};
 useEffect(()=>{
  if(!host.current)return;
  const s=new ArmScene(host.current,{
   onReady:()=>setReady(true),onError:()=>setFailed(true),onState:setState,onTouch:()=>{setKnown(true);haptic.light();},
   onTap:id=>{
    const {quizOn,muscles,choose}=live.current;
    if(quizOn){const role=id&&muscles.role(id);if(role)choose(role);return;}
    if(id)haptic.light();setPicked(id);
   },
  },{dpr,reduced:reduceMotion,move});
  scene.current=s;if(import.meta.env.DEV)Object.assign(window as object,{__move:s});
  return()=>{s.dispose();scene.current=null;restSound();};
  // Quality is read once; the movement and motion are applied live.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 useEffect(()=>{scene.current?.setReduced(reduceMotion);},[reduceMotion]);
 useEffect(()=>{setPicked(null);if(!quizOn)scene.current?.setMove(move);else setQuiz(NEW_QUIZ);},[at]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{scene.current?.setHint(quizOn?null:t(move==='bend'?'move.dragUp':'move.dragSide'));},[move,quizOn,t]);
 useEffect(()=>{scene.current?.setLayer(layer);},[layer]);
 useEffect(()=>{if(ready)scene.current?.play(quizOn&&!quiz.done?q.motion:null,right);},[ready,quizOn,quiz.done,quiz.at,right]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{scene.current?.focus(picked?muscles.same(picked):[]);},[picked,muscles]);
 useEffect(()=>{if(known)useStudy.getState().markActive();},[known]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')open('home');};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[open]);

 // The arm is framed in what the panel leaves free.
 useEffect(()=>{
  const el=panel.current,s=scene.current;if(!el||!s)return;
  const apply=()=>{
   const wide=window.matchMedia('(min-width:600px) and (orientation:landscape)').matches,rtl=document.documentElement.dir==='rtl',top=window.innerHeight<500?16:68;
   s.setInsets(wide?{top,bottom:0,left:rtl?el.offsetWidth+16:0,right:rtl?0:el.offsetWidth+16}:{top,left:0,right:0,bottom:el.offsetHeight+8});
  };
  const ro=new ResizeObserver(apply);ro.observe(el);window.addEventListener('resize',apply);apply();
  return()=>{ro.disconnect();window.removeEventListener('resize',apply);};
 },[]);

 const go=(to:MoveAt)=>{if(to===at)return;if(to==='quiz')unlockSound();haptic.light();open(to);};
 const advance=()=>{const n=next(quiz);if(n.done){useMove.getState().noteQuiz(n.score);useStudy.getState().markActive();sound.done();}haptic.light();setQuiz(n);};
 const here=spotOf(move,state.at,state.lowering),spot=t(`move.at.${here}` as Key),saying=sayAt(move,layer,state.at,state.lowering);

 return (
  <section className={`hr is-move${ready?' is-ready':''}`} role="dialog" aria-modal="true" aria-label={t(quizOn?'move.quiz':move==='bend'?'move.bend':'move.turn')}>
   <div className="hr-stage" ref={host}/>
   {!ready&&<p className="hr-loading" role="status">{t(failed?'rooms.error':'rooms.loading')}</p>}
   <header className="hr-top">
    <button type="button" className="hr-round" aria-label={t('rooms.close')} onClick={()=>{open('home');haptic.light();}}><X size={22} aria-hidden="true"/></button>
    {quizOn?<h2 className="hr-title">{t('move.quiz')}</h2>
     :<div className="mv-switch" role="group" aria-label={t('move.title')}>{(['bend','turn'] as const).map(m=><button key={m} type="button" aria-pressed={move===m} onClick={()=>go(m)}>{t(m==='bend'?'move.tabBend':'move.tabTurn')}</button>)}</div>}
    {quizOn?<span className="hr-spacer"/>:<button type="button" className="hr-round" aria-label={t('move.quiz')} onClick={()=>go('quiz')}><Sparkles size={21} aria-hidden="true"/></button>}
   </header>

   <div className="hr-panel" ref={panel}>
    <div className="hr-card">
     {quizOn?(quiz.done?(
      <div className="hr-body hr-done">
       <span className="hr-badge" aria-hidden="true"><Sparkles size={34}/></span>
       <h3 className="hr-name">{t(quiz.score===QUIZ.length?'move.quizPerfect':'move.quizDone')}</h3>
       <p className="hr-text">{t('rooms.quizScore',{k:quiz.score,n:QUIZ.length})}</p>
       <div className="hr-row">
        <button type="button" className="hr-btn" onClick={()=>{setQuiz(NEW_QUIZ);haptic.medium();}}>{t('move.quizAgain')}</button>
        <button type="button" className="hr-btn is-primary" onClick={()=>go('bend')}>{t('move.quizTry')}</button>
       </div>
      </div>
     ):(
      <div className="hr-body" key={quiz.at}>
       <p className="hr-kicker">{t('live.question',{i:quiz.at+1,n:QUIZ.length})}</p>
       <h3 className="hr-name">{t(`move.ask.${q.motion}` as Key)}</h3>
       {right?(
        <>
         <p className="hr-text" role="status"><strong className="hr-yes">{t('rooms.quizRight')}</strong> {t(`move.right.${q.motion}` as Key)}</p>
         <button type="button" className="hr-btn is-primary is-wide" onClick={advance}>{t('rooms.next')}<ChevronRight size={20} className="ico-flip" aria-hidden="true"/></button>
        </>
       ):(
        <>
         <p key={quiz.nudge} className={`hr-fine${quiz.last?' is-nudge':''}`} role="status">{!quiz.last?t('move.quizTap'):t(quiz.last.verdict==='close'?'move.quizClose':'move.quizWrong',{name:muscles.roleName(quiz.last.role)})}</p>
         <div className="mv-options">{q.options.map(o=><button key={o} type="button" className={`hr-option${quiz.wrong.includes(o)?' is-wrong':''}`} disabled={quiz.wrong.includes(o)} onClick={()=>choose(o)}>{muscles.roleName(o)}</button>)}</div>
        </>
       )}
      </div>
     )):picked?<MuscleInfo id={picked} move={move} at={state.at} muscles={muscles} onBack={()=>setPicked(null)}/>:(
      <div className="hr-body mv-body">
       <div className="mv-head"><h3 className="hr-name mv-spot" aria-live="polite">{SPOTS[move].map(s=><span key={s} className={s===here?'is-on':undefined} aria-hidden={s!==here}>{t(`move.at.${s}` as Key)}</span>)}</h3>{layer==='muscles'&&<span className="mv-tip">{t('move.tapMuscle')}</span>}</div>
       <input className="hr-range" type="range" min={0} max={1} step={.01} value={state.at} aria-label={t(move==='bend'?'move.sliderBend':'move.sliderTurn')} aria-valuetext={spot} onChange={e=>{setKnown(true);scene.current?.setAt(Number(e.target.value));}}/>
       <p className="mv-say">{SAY[move][layer].map(s=><span key={s} className={s===saying?'is-on':undefined} aria-hidden={s!==saying}>{t(sayKey(move,layer,s))}</span>)}</p>
       <p className="hr-legend">{KEYS[move][layer].map(k=><span key={k} style={{'--c':LEGEND[k]} as CSSProperties}>{t(legendText(move,k))}</span>)}<small>{t('move.note')}</small></p>
      </div>
     )}
    </div>
    {!quizOn&&<div className="hr-tabs" role="tablist" aria-label={t('move.layers')}>
     {LAYERS.map(({id,icon:Icon})=><button key={id} type="button" role="tab" aria-selected={layer===id} className="hr-tab" onClick={()=>{setLayer(id);setPicked(null);haptic.light();}}><Icon size={20} aria-hidden="true"/><span>{t(`move.layer.${id}` as Key)}</span></button>)}
    </div>}
   </div>
  </section>
 );
}

function MuscleInfo({id,move,at,muscles,onBack}:{id:string;move:Move;at:number;muscles:Muscles;onBack:()=>void}){
 const t=useT(),lang=useLanguage(),name=muscles.name(id),role=muscles.role(id),way=muscles.way(id,move,at);
 return (
  <div className="hr-body" role="status">
   <div className="hr-part">
    <div className="hr-said"><h3 className="hr-name">{name}</h3><SayIt name={name} language={lang}/></div>
    <button type="button" className="hr-round is-small" aria-label={t('rooms.back')} onClick={onBack}><X size={18} aria-hidden="true"/></button>
   </div>
   {way&&<p className="hr-legend"><span style={{'--c':LEGEND[way]} as CSSProperties}>{t(`move.now.${way}` as Key)}</span></p>}
   <p className="hr-text">{t(role?`move.role.${role}` as Key:'move.role.other')}</p>
   <button type="button" className="hr-btn is-wide" onClick={()=>{muscles.show(id);haptic.medium();}}><BookOpen size={19} aria-hidden="true"/>{t('move.openCard')}</button>
  </div>
 );
}

/** "Musculus brachialis" → "Brachialis": in the quiz every name is a muscle, so the word is only in the way. */
const short=(n:string)=>{const s=n.replace(/^(Musculus|Muscle|Músculo|Muscolo) /,'');return s[0]?.toUpperCase()+s.slice(1);};

/** The arm's muscles by their part id: names in the app's language, their cards, and what they do here. */
type Muscles=ReturnType<typeof useMuscles>;
let arm:Promise<ArmData['muscles']>|null=null;
function useMuscles(){
 const index=useAtlas(s=>s.index),cards=useAtlas(s=>s.cards),lang=useLanguage(),nameOf=useConceptName(),[data,setData]=useState<ArmData['muscles']>({});
 useEffect(()=>{let on=true;arm??=fetch('atlas/male/rooms/arm.json').then(r=>r.json()).then((d:ArmData)=>d.muscles);arm.then(d=>{if(on)setData(d);},()=>{arm=null;});return()=>{on=false;};},[]);
 return useMemo(()=>{
  const part=(id:string)=>index?index.atlas.parts.findIndex(p=>p.id===id):-1,cardOf=(id:string):MuscleCard|undefined=>cards?.byPart.get(part(id))?.card;
  const name=(id:string)=>{const c=cardOf(id);if(c)return factText(c.name,lang);const p=index?.atlas.parts[part(id)],k=p&&index?.concept(p.concept);return nameOf(k??{name:data[id]?.name??''});};
  const first=(role:Role)=>Object.keys(data).find(id=>data[id].role===role);
  return {
   name,role:(id:string)=>data[id]?.role??null,roleName:(role:Role)=>{const id=first(role);return id?short(name(id)):'';},
   /** Every head of the same muscle lights up together. */
   same:(id:string)=>{const r=data[id]?.role;return r?Object.keys(data).filter(k=>data[k].role===r):[id];},
   way:(id:string,move:Move,at:number):'shorter'|'longer'|null=>{const j=data[id]?.jobs??[],w=move==='bend'?(j.includes('flex')?1:j.includes('extend')?-1:0):(j.includes('down')?1:j.includes('up')?-1:0),v=w*(at*2-1);return Math.abs(v)<.3?null:v>0?'shorter':'longer';},
   /** Opens the muscle on the body, where its whole card is. */
   show:(id:string)=>{
    const i=part(id);if(!index||i<0)return;const st=useAtlas.getState(),hit=cards?.byPart.get(i),whole=hit&&index.atlas.concepts.find(c=>c.parts.length===hit.side.parts.length&&hit.side.parts.every(p=>c.parts.includes(p)));
    st.openRoom(null);if(whole)st.selectConcept(whole.id,pathTo(index,whole));else st.selectPart(i);
   },
  };
 },[index,cards,lang,nameOf,data]);
}
