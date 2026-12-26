import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {loadAtlas} from './atlas';
import {buildIndex} from './atlas-index';
import {EXPLODE_CLOSE_MS,groupOfSystem,selectionParts,useAtlas,type Quality} from './store';
import CreditsSheet from './ui/CreditsSheet';
import InfoDrawer from './ui/InfoDrawer';
import LayerPanel from './ui/LayerPanel';
import SettingsSheet from './ui/SettingsSheet';
import SearchSheet from './ui/SearchSheet';
import Splash from './ui/Splash';
import Tips from './ui/Tips';
import TopBar from './ui/TopBar';
import {Viewer} from './viewer';
import {haptic} from './ui/haptics';
import {dirOf} from './languages';
import {applyPack, loadPack} from './names';
import {loadStudyData} from './study/data';
import {loadAbout, loadFacts} from './study/texts';
import {layersFor} from './study/game';
import Round from './play/Round';
import PlaySection from './play/PlayHome';
import {usePlay} from './play/progress';
import {initGameCenter} from './play/gamecenter';
import {openTarget} from './open';
import {initSpotlight} from './spotlight';
import NavBar from './ui/NavBar';
import {useMove} from './move/state';
import {cardFor, loadCards} from './study/cards';
import {useStudy} from './study/sets';
import {markerBus} from './ui/Pins';
import Pins from './ui/Pins';
import StudyPage from './ui/StudyPage';
import AddToSet from './ui/AddToSet';
import ReviewPanel from './ui/ReviewPanel';
import Toast from './ui/Toast';
import ShowingSet from './ui/ShowingSet';
import ProSheet from './ui/ProSheet';
import ExamScreen from './exam/ExamScreen';
import MapView, {mapBus} from './exam/MapView';
import {useRun} from './exam/run';
import {useKnown, useTint} from './exam/use';
import {bodyPicture} from './exam/picture';
import {useExam} from './exam/store';
import {usePro} from './pro';
import {initPro} from './pro';
import {initReminders} from './reminders';

// Loaded when first opened: each room has its own 3D scene.
const Rooms=lazy(()=>import('./rooms/Rooms'));
const MoveSection=lazy(()=>import('./move/MoveSection'));

// Dev stats + perf toggles stay on until the release build sets VITE_STATS=0.
const STATS=import.meta.env.VITE_STATS!=='0';
const DPRS=[1,1.5,2,3];
const QUALITY:Record<Quality,{dpr:number;lod:'auto'|'low'}>={high:{dpr:3,lod:'auto'},balanced:{dpr:2,lod:'auto'},battery:{dpr:1.5,lod:'low'}};

function usePrefersReducedMotion(){
 const q='(prefers-reduced-motion: reduce)';
 const [reduce,setReduce]=useState(()=>matchMedia(q).matches);
 useEffect(()=>{const m=matchMedia(q),on=()=>setReduce(m.matches);m.addEventListener('change',on);return()=>m.removeEventListener('change',on);},[]);
 return reduce;
}

export default function Home(){
 const host=useRef<HTMLDivElement>(null),viewer=useRef<Viewer|null>(null);
 const index=useAtlas(s=>s.index),layers=useAtlas(s=>s.layers),selection=useAtlas(s=>s.selection),insets=useAtlas(s=>s.insets);
 const cards=useAtlas(s=>s.cards),review=useAtlas(s=>s.review),showingSet=useAtlas(s=>s.showingSet);
 const game=useAtlas(s=>s.game),study=useAtlas(s=>s.study),sheet=useAtlas(s=>s.sheet),room=useAtlas(s=>s.room),moveAt=useMove(s=>s.at),play=useAtlas(s=>s.play),studyAt=useAtlas(s=>s.studyAt);
 const run=useRun(s=>s.run),examOn=!!run,mapOn=sheet==='study'&&studyAt.kind==='map'&&!examOn;
 // Purchases, reminders, Game Center and iPhone search start once, beside the anatomy load (all no-ops off the device).
 useEffect(()=>{void initPro();initReminders();initGameCenter(openTarget);initSpotlight();},[]);
 // A wrong tap in the game tints what was tapped for a moment, so the player sees what they hit.
 const [flash,setFlash]=useState<number[]|null>(null);
 const shownSetConcepts=useStudy(s=>showingSet?s.sets.find(x=>x.id===showingSet)?.items.map(i=>i.concept).join(' ')??'':'');
 const frameNonce=useAtlas(s=>s.frameNonce),resetNonce=useAtlas(s=>s.resetNonce),settings=useAtlas(s=>s.settings),explode=useAtlas(s=>s.explode);
 // Share of systems loaded (0–1) until the first full frame is drawn, then null. Text is translated at render time.
 const [progress,setProgress]=useState<number|null>(0),[error,setError]=useState(''),[arriving,setArriving]=useState(false),[splashGone,setSplashGone]=useState(false),[away,setAway]=useState(false);
 const systemReduce=usePrefersReducedMotion(),reduceMotion=settings.motion==='reduce'||(settings.motion==='system'&&systemReduce);
 // Document language and direction follow the UI language (Hebrew is right-to-left).
 useEffect(()=>{document.documentElement.lang=settings.language;document.documentElement.dir=dirOf(settings.language);},[settings.language]);
 // Dev overrides for measuring; they follow the Graphics setting until touched.
 const [spin,setSpin]=useState(false),[dpr,setDpr]=useState(QUALITY[settings.quality].dpr),[lod,setLod]=useState<'full'|'low'|'auto'>(QUALITY[settings.quality].lod);
 useEffect(()=>{setDpr(QUALITY[settings.quality].dpr);setLod(QUALITY[settings.quality].lod);},[settings.quality]);

 // (Re)load the anatomy whenever the body changes; the store drops the old index on switch.
 useEffect(()=>{
  let live=true;setError('');setProgress(0);
  loadAtlas(settings.body).then(a=>{if(live)useAtlas.getState().setIndex(buildIndex(a));},e=>{if(live)setError(String(e?.message??e));});
  // Cards are extra: a missing or broken file leaves the app working without them.
  loadCards(settings.body).then(c=>{if(live)useAtlas.getState().setCards(c);},()=>{});
  // Ready-made sets and the game: also extra.
  loadStudyData(settings.body).then(d=>{if(live)useAtlas.getState().setStudy(d);},()=>{});
  return()=>{live=false;};
 },[settings.body]);
 // Names and card facts in the UI language. English needs no pack; a pack that fails leaves English showing.
 useEffect(()=>{
  let live=true;const lang=settings.language,st=useAtlas.getState;
  if(lang==='en'){st().setNames(null);return;}
  loadPack(settings.body,lang).then(p=>{
   if(!live)return;
   st().setNames({lang,map:p.names});
   const c=st().cards;if(c)st().setCards(applyPack(c,p));
  },()=>{if(live)st().setNames(null);});
  return()=>{live=false;};
 },[settings.body,settings.language,!!cards]); // eslint-disable-line react-hooks/exhaustive-deps
 // Facts and longer texts wait for the first full frame. Without them the app shows what it did before.
 const shown=progress===null;
 useEffect(()=>{
  if(!shown)return;
  let live=true;const {body,language}=settings,put=useAtlas.getState().setTexts;
  loadFacts(body,language).then(facts=>{if(live)put({facts});},()=>{});
  loadAbout(body,language).then(about=>{if(live)put({about});},()=>{});
  return()=>{live=false;};
 },[shown,settings.body,settings.language]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{
  if(!index||!host.current)return;
  const s=useAtlas.getState;
  const v=new Viewer(host.current,index.atlas,{
   // Haptics fire in InfoDrawer whenever the selected concept changes.
   // During a flashcard review the model can be turned but taps never pick (that would give the answer away).
   // During a "Find it" round a tap is an answer.
   onTap:part=>{
    if(s().game){
     const v=s().gameTap(part);if(!v||v.kind==='miss')return;
     if(v.kind==='correct'){haptic.medium();setFlash(null);return;}
     haptic.light();
     const c=s().index?.concept(v.tapped),parts=c&&c.parts.length<=40?c.parts:[part];
     setFlash(parts);
     return;
    }
    if(s().review||useRun.getState().run)return;
    if(s().sheet==='study'&&s().studyAt.kind==='map'){mapBus.tap(part);return;}
    if(part<0)s().clearSelection();else s().selectPart(part);
   },
   // In a round the first tap of a double tap has already answered; resetting too would hide where it landed.
   onDoubleTap:()=>{if(!s().game&&!useRun.getState().run)s().resetView();},
   onTwoFingerDoubleTap:()=>{if(!useRun.getState().run)s().stepOut();},
   onProgress:(n,total)=>setProgress(n/total),
   onReady:ms=>{setProgress(null);console.log('[ready]',(ms/1000).toFixed(2),'s since launch');},
   onError:setError,
   onAway:setAway,
   onMarkers:markerBus.emit,
  },{stats:STATS,dpr});
  viewer.current=v;
  // Dev builds only: handles for the browser test scripts.
  if(STATS)Object.assign(window as object,{__viewer:v,__store:useAtlas,__study:useStudy,__play:usePlay,__exam:useExam,__run:useRun,__pro:usePro});
  bodyPicture.take=(tint,w,h)=>v.picture({layer:x=>x==='skeletal'?'on':'off',selected:null,tint,showIntimate:false},w,h);
  return()=>{v.dispose();viewer.current=null;bodyPicture.take=null;};
  // dpr, lod and motion are applied live below rather than rebuilding the viewer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[index]);

 useEffect(()=>{if(!flash)return;const id=setTimeout(()=>setFlash(null),900);return ()=>clearTimeout(id);},[flash]);
 useEffect(()=>{if(!game||game.phase!=='ask')setFlash(null);},[game?.phase,game?.at]); // eslint-disable-line react-hooks/exhaustive-deps

 // Store → viewer.
 const explodeParts=explode&&index?index.concept(explode.concept)?.parts??null:null;
 const known=useKnown(mapOn),tint=useTint(known,mapOn);
 // What is highlighted: the flashcard being reviewed, else a study set shown on the body, else the selection.
 const reviewConcept=review?.queue[0]??null;
 const card=!review&&selection?cardFor(cards,index,selection.concept):null;
 const gameTarget=game?game.queue[game.at]:null,gameAsks=game&&game.phase==='ask'?game.questions[game.at].kind:null,
  // A "name" question lights the structure from the start; a "find" question only once answered.
  gameShown=!!game&&(game.phase==='found'||game.phase==='revealed'||gameAsks==='name');
 const station=run?.stations[run.at]?.id??null,marked=run?.phase==='look';
 useEffect(()=>{
  if(!index)return;
  // An exam shows the layers its pin needs, and lights the structure only when it is looked at again afterwards.
  if(station){
   const c=index.concept(station),scene=study?.findable.get(station)?.scene??'muscles',want=layersFor(scene,(c?.parts??[]).map(i=>index.atlas.parts[i].system));
   viewer.current?.setView({layer:s=>want[s]??'off',selected:marked&&c?new Set(c.parts):null,showIntimate:false});
   return;
  }
  // The weak-spots map: the skeleton, and on it only what there is something to say about.
  if(mapOn){viewer.current?.setView({layer:s=>s==='skeletal'?'on':'off',selected:null,tint,showIntimate:false});return;}
  // A round shows only what its question needs (the scene's layers), and lights the answer once found or shown.
  if(game&&index){
   const target=gameTarget?index.concept(gameTarget):undefined;
   const scene=gameTarget?study?.findable.get(gameTarget)?.scene:undefined;
   const sys=target?target.parts.map(i=>index.atlas.parts[i].system):[];
   const want=scene?layersFor(scene,sys):{muscular:'on' as const,skeletal:'on' as const};
   viewer.current?.setView({layer:s=>want[s]??'off',selected:gameShown&&target?new Set(target.parts):null,focus:null,
    context:flash?new Set(flash):null,showIntimate:false});
   return;
  }
  const parts=reviewConcept?index?.concept(reviewConcept)?.parts??null:showingSet?shownSetConcepts.split(' ').filter(Boolean).flatMap(c=>index?.concept(c)?.parts??[]):selectionParts({index,selection});
  // While a group is exploded it shows in its own colours; only a structure picked inside it is highlighted.
  const highlight=parts&&!(!review&&explode&&selection?.concept===explode.concept);
  // A muscle card brings its attachment bones forward, tinted, whatever the bone layer.
  const context=card?new Set(card.sides.flatMap(sd=>[...sd.origin.bones,...sd.insertion.bones])):null;
  viewer.current?.setView({layer:sys=>layers[groupOfSystem(sys)],selected:highlight?new Set(parts):null,focus:!review&&explodeParts?new Set(explodeParts):null,context,showIntimate:settings.showIntimate});
 },[index,layers,selection,settings.showIntimate,explode?.concept,explodeParts,reviewConcept,showingSet,shownSetConcepts,card,game?.phase,game?.rid,gameTarget,flash,study,station,marked,mapOn,tint]); // eslint-disable-line react-hooks/exhaustive-deps
 // Origin and insertion pins for the card on screen.
 useEffect(()=>{
  if(examOn||mapOn)return;
  if(!card||game){viewer.current?.setMarkers(null);return;}
  viewer.current?.setMarkers(card.sides.flatMap(sd=>(['origin','insertion'] as const).flatMap(end=>{
   const a=sd[end];if(!a.pin)return [];
   return [{id:`${sd.side}-${end}`,pos:a.pin,part:a.bones[0]??sd.parts[0],parts:[...sd.parts,...a.bones]}];
  })));
 },[card,!!game,examOn,mapOn]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{viewer.current?.setExplode(explodeParts,explode?.amount??0,explode?.animate===false||reduceMotion?0:explode?.closing?EXPLODE_CLOSE_MS:600);},[explodeParts,explode?.amount,explode?.animate,explode?.closing,reduceMotion]); // eslint-disable-line react-hooks/exhaustive-deps
 // Picking something outside the exploded group (search, the breadcrumb, stepping out past it) puts the group back together.
 useEffect(()=>{
  if(!explode||explode.closing||!selection||!explodeParts)return;
  const inGroup=new Set(explodeParts),parts=selectionParts({index,selection})??[];
  if(!parts.every(i=>inGroup.has(i)))useAtlas.getState().explodeEnd();
 },[selection]); // eslint-disable-line react-hooks/exhaustive-deps
 // Frame on selection change, and again when the drawer opening changes the free screen area.
 useEffect(()=>{viewer.current?.setInsets(insets);},[insets,index]);
 // While exploded, picking a part inside the group highlights it without zooming in: the camera keeps the whole group.
 useEffect(()=>{
  const st=useAtlas.getState();
  if(useRun.getState().run)return;
  const g=st.game;
  if(g){
   const naming=g.questions[g.at].kind==='name'&&g.phase!=='ready'&&g.phase!=='done';
   const t=g.phase==='revealed'||naming?st.index?.concept(g.queue[g.at]):null;
   if(t)viewer.current?.frameParts(t.parts,undefined,true);
   return;
  }
  const rc=st.review?.queue[0],shown=st.showingSet?useStudy.getState().sets.find(x=>x.id===st.showingSet):null;
  const parts=rc?st.index?.concept(rc)?.parts??null:st.frameTarget?st.frameTarget:shown?shown.items.flatMap(i=>st.index?.concept(i.concept)?.parts??[]):selectionParts(st);
  if(st.review&&!rc){viewer.current?.resetView();return;}
  if(!st.review&&st.explode&&!st.explode.closing)viewer.current?.frameExplodedGroup();
  else if(parts)viewer.current?.frameParts(parts);
 },[frameNonce,insets.left,insets.right,insets.bottom,insets.top,gameAsks]);
 useEffect(()=>{if(resetNonce)viewer.current?.resetView();},[resetNonce]);
 useEffect(()=>{viewer.current?.setReducedMotion(reduceMotion);},[reduceMotion,index]);
 useEffect(()=>{if(viewer.current)viewer.current.spin=spin;},[spin,index]);
 useEffect(()=>{viewer.current?.setPixelRatio(dpr);},[dpr,index]);
 useEffect(()=>{viewer.current?.setLod(lod);},[lod,index]);

 const busy=!!review||!!game||examOn||mapOn;
 return <main className="app">
  <div className={`viewport${arriving?' is-arriving':''}`} ref={host} key={settings.body}/>
  <Splash progress={progress} error={error} onLeave={()=>setArriving(true)} onGone={()=>setSplashGone(true)}/>
  {index&&!busy&&<LayerPanel/>}
  {index&&!busy&&<InfoDrawer card={card}/>}
  {index&&!busy&&<Pins/>}
  {index&&!busy&&<TopBar away={away}/>}
  {index&&!busy&&!showingSet&&splashGone&&settings.tipsSeen&&(room==='home'||room==='move'&&moveAt==='home'||play==='home'||!room&&!play&&(sheet==='study'?studyAt.kind==='home':!sheet&&!selection))&&<NavBar/>}
  {index&&<ReviewPanel/>}
  {index&&run&&<ExamScreen run={run} viewer={viewer}/>}
  {index&&mapOn&&<MapView viewer={viewer} known={known}/>}
  {index&&<Round/>}
  {index&&sheet==='study'&&!mapOn&&!examOn&&<StudyPage/>}
  <AddToSet/>
  <Toast/>
  {index&&!busy&&<ShowingSet/>}
  <SearchSheet/>
  {index&&!game&&!examOn&&<Tips ready={arriving}/>}
  <SettingsSheet/>
  <CreditsSheet/>
  {index&&play&&!game&&!examOn&&<PlaySection/>}
  {room&&<Suspense fallback={<div className="hr"/>}>{room==='move'?<MoveSection reduceMotion={reduceMotion} dpr={Math.min(2,dpr)}/>:<Rooms room={room} reduceMotion={reduceMotion} dpr={Math.min(2,dpr)}/>}</Suspense>}
  <ProSheet/>
  {STATS&&<div className="dev-tools">
   <button onClick={()=>setSpin(s=>!s)}>{spin?'Stop':'Spin'}</button>
   <button onClick={()=>setDpr(d=>DPRS[(DPRS.indexOf(d)+1)%DPRS.length])}>DPR {dpr}</button>
   <button onClick={()=>setLod(l=>l==='auto'?'full':l==='full'?'low':'auto')}>LOD {lod}</button>
  </div>}
 </main>;
}
