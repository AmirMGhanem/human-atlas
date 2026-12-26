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
import {LEGEND, MoveScene, type State} from './scene';
import type {Muscle} from './kinematics';
import {GROUPS, moveOf, type Layer, type MoveId, type RegionId} from './moves';
import {answer, asked, newQuiz, next, pick, questionOf, ROUND, sayAt, sayKey, saysOf, spotKey, spotOf, spotsOf, type QuizState} from './words';
import {isQuiz, quizGroup, useMove, type MoveAt} from './state';
import BodyMap from './BodyMap';
import '../rooms/rooms.css';
import './move.css';

/** The Move section: its home, the body to take by the hand, and the quiz. */
export default function MoveSection({reduceMotion,dpr}:{reduceMotion:boolean;dpr:number}){
 const at=useMove(s=>s.at);
 // Leaving the section (another tab, a card on the body) starts it at its home next time.
 useEffect(()=>()=>useMove.getState().open('home'),[]);
 return at==='home'?<MoveHome/>:<Stage at={at} reduceMotion={reduceMotion} dpr={dpr}/>;
}

function MoveHome(){
 const t=useT(),open=useMove(s=>s.open),best=useMove(s=>s.best),leave=useAtlas(s=>s.openRoom);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')leave(null);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[leave]);
 const go=(at:MoveAt)=>{if(isQuiz(at))unlockSound();open(at);haptic.medium();};
 return (
  <section className="hr rh is-move" aria-label={t('move.title')}>
   <div className="rh-scroll">
    <header className="rh-head"><h2 className="rh-title">{t('move.title')}</h2><p className="rh-sub">{t('move.sub')}</p></header>
    <div className="mv-home">
     <div className="mv-side">
      <BodyMap onPick={go}/>
      <button type="button" className="rh-card is-move mv-quiz" onClick={()=>go('quiz')}>
       <span className="mv-badge" aria-hidden="true"><Sparkles size={24}/></span>
       <span className="rh-text"><span className="rh-name">{t('move.quiz')}</span><span className="rh-line">{t('move.quizCard')}</span>
        {best!==null&&<span className="rh-done"><Check size={15} aria-hidden="true"/>{t('move.best',{k:best,n:ROUND})}</span>}</span>
       <ChevronRight size={22} className="ico-flip" aria-hidden="true"/>
      </button>
     </div>
     <div className="mv-groups">
      {GROUPS.map(g=>(
       <section key={g.id} aria-labelledby={`mv-${g.id}`}>
        <h3 className="mv-group" id={`mv-${g.id}`}>{t(`move.group.${g.id}` as Key)}</h3>
        <ul className="mv-grid">
         {g.moves.map(m=><li key={m}><button type="button" className="rh-card is-move mv-card" onClick={()=>go(m)}><img className="rh-img" src={`move/${m}.webp`} alt="" loading="lazy" draggable={false}/><span className="rh-text"><span className="rh-name">{t(`move.name.${m}` as Key)}</span></span></button></li>)}
        </ul>
       </section>
      ))}
      <p className="rh-note">{t('move.note')}</p>
     </div>
    </div>
   </div>
  </section>
 );
}

const LAYERS:{id:Layer;icon:LucideIcon}[]=[{id:'muscles',icon:Dumbbell},{id:'bones',icon:Bone},{id:'blood',icon:Droplets},{id:'warmth',icon:Flame}];
type LegendKey=keyof typeof LEGEND;
const legendOf=(move:MoveId,layer:Layer):{color:LegendKey;text:Key}[]=>{
 const k=(color:LegendKey,text:string=color)=>({color,text:`move.key.${text}` as Key});
 if(layer==='muscles')return [k('shorter'),k('longer')];
 if(layer==='blood')return [k('artery'),k('vein')];
 if(layer==='warmth')return [k('hot')];
 return move==='bend'?[k('bone','humerus'),k('moves','forearm')]:move==='turn'?[k('radius'),k('ulna')]:[k('moves'),k('bone','still')];
};

/** In the row of neighbours most movements go by the name of their joint. */
const TAB:Record<MoveId,Key>={shoulder:'move.place.shoulder',bend:'move.place.elbow',turn:'move.tab.turn',wrist:'move.tab.wrist',fist:'move.tab.fist',hip:'move.place.hip',knee:'move.place.knee',ankle:'move.place.ankle',gazeSide:'move.tab.gazeSide',gazeUp:'move.tab.gazeUp',headTurn:'move.tab.headTurn',nod:'move.tab.nod',breath:'move.place.chest'};

function Stage({at,reduceMotion,dpr}:{at:Exclude<MoveAt,'home'>;reduceMotion:boolean;dpr:number}){
 const t=useT(),open=useMove(s=>s.open),quizOn=isQuiz(at),group=quizGroup(at);
 const host=useRef<HTMLDivElement>(null),panel=useRef<HTMLDivElement>(null),scene=useRef<MoveScene|null>(null);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[state,setState]=useState<State>({at:0,lowering:false,dragging:false}),[known,setKnown]=useState(false);
 const [layer,setLayer]=useState<Layer>('muscles'),[picked,setPicked]=useState<string|null>(null),[quiz,setQuiz]=useState<QuizState>(()=>newQuiz(pick(group)));
 const q=questionOf(quiz),move:MoveId=isQuiz(at)?q.motion.move:at as MoveId,spec=moveOf(move),muscles=useMuscles(spec.region),right=quiz.last?.verdict==='right',shown:Layer=spec.layers.includes(layer)?layer:'muscles';
 const family=GROUPS.find(g=>g.moves.includes(move))!,tabs=useRef<HTMLDivElement>(null);
 const live=useRef({quizOn,muscles,choose:(_:string)=>{}});

 const choose=(role:string)=>{
  const n=answer(quiz,role);if(n===quiz)return;setQuiz(n);
  if(n.last!.verdict==='right'){sound.right(n.score);haptic.medium();}else{if(n.last!.verdict==='wrong')sound.wrong();haptic.light();}
 };
 live.current={quizOn,muscles,choose};
 useEffect(()=>{
  if(!host.current)return;
  const s=new MoveScene(host.current,{
   onReady:setReady,onError:()=>setFailed(true),onState:setState,onTouch:()=>{setKnown(true);haptic.light();},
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
 useEffect(()=>{setPicked(null);setFailed(false);if(!quizOn)scene.current?.setMove(move);else setQuiz(newQuiz(pick(group)));},[at]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{scene.current?.setHint(quizOn?null:t(move==='bend'?'move.dragUp':move==='turn'?'move.dragSide':'move.drag'));},[move,quizOn,t]);
 useEffect(()=>{scene.current?.setLayer(shown);},[shown]);
 useEffect(()=>{scene.current?.play(quizOn&&!quiz.done?q.motion:null,{shown:right,lit:q.answers,ask:asked(q)});},[quizOn,quiz.done,q,right]); // eslint-disable-line react-hooks/exhaustive-deps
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

 // The chosen movement stays in sight in the row of its neighbours.
 useEffect(()=>{tabs.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({inline:'center',block:'nearest',behavior:reduceMotion?'auto':'smooth'});},[move,quizOn]); // eslint-disable-line react-hooks/exhaustive-deps
 const go=(to:MoveAt)=>{if(to===at)return;if(isQuiz(to))unlockSound();haptic.light();open(to);};
 const advance=()=>{const n=next(quiz);if(n.done){if(n.round.length===ROUND)useMove.getState().noteQuiz(n.score);useStudy.getState().markActive();sound.done();}haptic.light();setQuiz(n);};
 const here=spotOf(move,state.at,state.lowering),spot=t(spotKey(move,here)),saying=sayAt(move,shown,state.at,state.lowering);

 return (
  <section className={`hr is-move${ready?' is-ready':''}`} role="dialog" aria-modal="true" aria-label={quizOn?t('move.quiz'):t(`move.name.${move}` as Key)}>
   <div className="hr-stage" ref={host}/>
   {!ready&&<p className="hr-loading" role="status">{t(failed?'rooms.error':'rooms.loading')}</p>}
   <header className="hr-top">
    <button type="button" className="hr-round" aria-label={t('rooms.close')} onClick={()=>{open('home');haptic.light();}}><X size={22} aria-hidden="true"/></button>
    {quizOn?<h2 className="hr-title">{t('move.quiz')}</h2>
     :<div className="mv-switch" ref={tabs} role="group" aria-label={t(`move.group.${family.id}` as Key)}>{family.moves.map(m=><button key={m} type="button" aria-pressed={move===m} aria-label={t(`move.name.${m}` as Key)} onClick={()=>go(m)}>{t(TAB[m])}</button>)}</div>}
    {quizOn?<span className="hr-spacer"/>:<button type="button" className="hr-round" aria-label={t('move.quiz')} onClick={()=>go(`quiz:${family.id}`)}><Sparkles size={21} aria-hidden="true"/></button>}
   </header>

   <div className="hr-panel" ref={panel}>
    <div className="hr-card">
     {quizOn?(quiz.done?(
      <div className="hr-body hr-done">
       <span className="hr-badge" aria-hidden="true"><Sparkles size={34}/></span>
       <h3 className="hr-name">{t(quiz.score===quiz.round.length?'move.quizPerfect':'move.quizDone')}</h3>
       <p className="hr-text">{t('rooms.quizScore',{k:quiz.score,n:quiz.round.length})}</p>
       <div className="hr-row">
        <button type="button" className="hr-btn" onClick={()=>{setQuiz(newQuiz(pick(group)));haptic.medium();}}>{t('move.quizAgain')}</button>
        <button type="button" className="hr-btn is-primary" onClick={()=>go(move)}>{t('move.quizTry')}</button>
       </div>
      </div>
     ):(
      <div className="hr-body" key={quiz.at}>
       <p className="hr-kicker">{t('live.question',{i:quiz.at+1,n:quiz.round.length})}</p>
       <h3 className="hr-name">{t(`move.ask.${q.id}` as Key)}</h3>
       {right?(
        <>
         <p className="hr-text" role="status"><strong className="hr-yes">{t('rooms.quizRight')}</strong> {t(`move.right.${q.id}` as Key)}</p>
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
       <div className="mv-head"><h3 className="hr-name mv-spot" aria-live="polite">{spotsOf(move).map(s=><span key={s} className={s===here?'is-on':undefined} aria-hidden={s!==here}>{t(spotKey(move,s))}</span>)}</h3>{shown==='muscles'&&<span className="mv-tip">{t('move.tapMuscle')}</span>}</div>
       <input className="hr-range" type="range" min={0} max={1} step={.01} value={state.at} aria-label={t(`move.name.${move}` as Key)} aria-valuetext={spot} onChange={e=>{setKnown(true);scene.current?.setAt(Number(e.target.value));}}/>
       <p className="mv-say">{saysOf(move,shown).map(s=><span key={s} className={s===saying?'is-on':undefined} aria-hidden={s!==saying}>{t(sayKey(move,shown,s))}</span>)}</p>
       <p className="hr-legend">{legendOf(move,shown).map(k=><span key={k.text} style={{'--c':LEGEND[k.color]} as CSSProperties}>{t(k.text)}</span>)}<small>{t('move.note')}</small></p>
      </div>
     )}
    </div>
    {!quizOn&&spec.layers.length>1&&<div className="hr-tabs" style={{gridTemplateColumns:`repeat(${spec.layers.length},minmax(0,1fr))`}} role="tablist" aria-label={t('move.layers')}>
     {LAYERS.filter(l=>spec.layers.includes(l.id)).map(({id,icon:Icon})=><button key={id} type="button" role="tab" aria-selected={shown===id} className="hr-tab" onClick={()=>{setLayer(id);setPicked(null);haptic.light();}}><Icon size={20} aria-hidden="true"/><span>{t(`move.layer.${id}` as Key)}</span></button>)}
    </div>}
   </div>
  </section>
 );
}

function MuscleInfo({id,move,at,muscles,onBack}:{id:string;move:MoveId;at:number;muscles:Muscles;onBack:()=>void}){
 const t=useT(),lang=useLanguage(),name=muscles.name(id),way=muscles.way(id,move,at);
 return (
  <div className="hr-body" role="status">
   <div className="hr-part">
    <div className="hr-said"><h3 className="hr-name">{name}</h3><SayIt name={name} language={lang}/></div>
    <button type="button" className="hr-round is-small" aria-label={t('rooms.back')} onClick={onBack}><X size={18} aria-hidden="true"/></button>
   </div>
   {way&&<p className="hr-legend"><span style={{'--c':LEGEND[way]} as CSSProperties}>{t(`move.now.${way}` as Key)}</span></p>}
   <p className="hr-text">{muscles.does(id)??t('move.role.other')}</p>
   <button type="button" className="hr-btn is-wide" onClick={()=>{muscles.show(id);haptic.medium();}}><BookOpen size={19} aria-hidden="true"/>{t('move.openCard')}</button>
  </div>
 );
}

/** "Musculus brachialis" → "Brachialis": in the quiz every name is a muscle, so the word is only in the way. */
const short=(n:string)=>{const s=n.replace(/^(Musculus|Muscle|Músculo|Muscolo) /,'');return s[0]?.toUpperCase()+s.slice(1);};

/** Muscles that go by the name of their group: several of them do the job together. */
const TEAMS=new Set(['vastus','hamstrings','iliopsoas','wristFlexors','wristExtensors','fingerFlexors','fingerExtensors','toeExtensors','intercostals']);
/** The elbow and the forearm have their own short texts; elsewhere the muscle's card says what it does. */
const TOLD=new Set(['biceps','brachialis','brachioradialis','triceps','anconeus','supinator','pronatorTeres','pronatorQuadratus']);

/** A region's muscles by their part id: names in the app's language, their cards, and what they do here. */
type Muscles=ReturnType<typeof useMuscles>;
type Data=Record<string,Muscle>;
const loaded=new Map<RegionId,Promise<Data>>(),NONE:Data={};
function useMuscles(region:RegionId){
 const index=useAtlas(s=>s.index),cards=useAtlas(s=>s.cards),lang=useLanguage(),t=useT(),nameOf=useConceptName(),[got,setGot]=useState<{region:RegionId;data:Data}|null>(null),data=got?.region===region?got.data:NONE;
 useEffect(()=>{
  let on=true,p=loaded.get(region);if(!p){p=fetch(`atlas/male/rooms/${region}.json`).then(r=>r.json()).then((d:{muscles:Data})=>d.muscles);loaded.set(region,p);}
  p.then(d=>{if(on)setGot({region,data:d});},()=>loaded.delete(region));return()=>{on=false;};
 },[region]);
 return useMemo(()=>{
  const part=(id:string)=>index?index.atlas.parts.findIndex(p=>p.id===id):-1,cardOf=(id:string):MuscleCard|undefined=>cards?.byPart.get(part(id))?.card;
  const full=(id:string)=>{const p=index?.atlas.parts[part(id)],k=p&&index?.concept(p.concept);return nameOf(k??{name:data[id]?.name??''});};
  // Where left and right pull against each other, the side is part of the name.
  const name=(id:string)=>{const c=region==='neck'?undefined:cardOf(id);return c?factText(c.name,lang):full(id);};
  return {
   name,role:(id:string)=>data[id]?.role??null,
   roleName:(role:string)=>{if(TEAMS.has(role))return t(`move.team.${role}` as Key);const id=Object.keys(data).find(k=>data[k].role===role);return id?short(name(id)):'';},
   /** What it does, when the app has words for it. */
   does:(id:string)=>{const r=data[id]?.role;if(r&&TOLD.has(r)&&region==='arm')return t(`move.role.${r}` as Key);const c=cardOf(id);return c?factText(c.action,lang):null;},
   /** Every head of the same muscle lights up together. */
   same:(id:string)=>{const r=data[id]?.role;return r?Object.keys(data).filter(k=>data[k].role===r):[id];},
   way:(id:string,move:MoveId,at:number):'shorter'|'longer'|null=>{const r=data[id]?.role,v=(r?(moveOf(move).roles as Record<string,number>)[r]??0:0)*(at*2-1);return Math.abs(v)<.3?null:v>0?'shorter':'longer';},
   /** Opens the muscle on the body, where its whole card is. */
   show:(id:string)=>{
    const i=part(id);if(!index||i<0)return;const st=useAtlas.getState(),hit=cards?.byPart.get(i),whole=hit&&index.atlas.concepts.find(c=>c.parts.length===hit.side.parts.length&&hit.side.parts.every(p=>c.parts.includes(p)));
    st.openRoom(null);if(whole)st.selectConcept(whole.id,pathTo(index,whole));else st.selectPart(i);
   },
  };
 },[index,cards,lang,nameOf,data,region,t]);
}
