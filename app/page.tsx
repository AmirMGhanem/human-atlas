import {useEffect,useRef,useState} from 'react';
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
import {cardFor, loadCards} from './study/cards';
import {useStudy} from './study/sets';
import {markerBus} from './ui/Pins';
import Pins from './ui/Pins';
import StudySheet from './ui/StudySheet';
import AddToSet from './ui/AddToSet';
import ReviewPanel from './ui/ReviewPanel';
import Toast from './ui/Toast';
import ShowingSet from './ui/ShowingSet';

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
 const shownSetConcepts=useStudy(s=>showingSet?s.sets.find(x=>x.id===showingSet)?.items.map(i=>i.concept).join(' ')??'':'');
 const frameNonce=useAtlas(s=>s.frameNonce),resetNonce=useAtlas(s=>s.resetNonce),settings=useAtlas(s=>s.settings),explode=useAtlas(s=>s.explode);
 // Share of systems loaded (0–1) until the first full frame is drawn, then null. Text is translated at render time.
 const [progress,setProgress]=useState<number|null>(0),[error,setError]=useState(''),[arriving,setArriving]=useState(false),[away,setAway]=useState(false);
 const systemReduce=usePrefersReducedMotion(),reduceMotion=settings.motion==='reduce'||(settings.motion==='system'&&systemReduce);
 // Document language and direction follow the UI language (Hebrew is right-to-left).
 useEffect(()=>{document.documentElement.lang=settings.language;document.documentElement.dir=settings.language==='he'?'rtl':'ltr';},[settings.language]);
 // Dev overrides for measuring; they follow the Graphics setting until touched.
 const [spin,setSpin]=useState(false),[dpr,setDpr]=useState(QUALITY[settings.quality].dpr),[lod,setLod]=useState<'full'|'low'|'auto'>(QUALITY[settings.quality].lod);
 useEffect(()=>{setDpr(QUALITY[settings.quality].dpr);setLod(QUALITY[settings.quality].lod);},[settings.quality]);

 // (Re)load the anatomy whenever the body changes; the store drops the old index on switch.
 useEffect(()=>{
  let live=true;setError('');setProgress(0);
  loadAtlas(settings.body).then(a=>{if(live)useAtlas.getState().setIndex(buildIndex(a));},e=>{if(live)setError(String(e?.message??e));});
  // Cards are extra: a missing or broken file leaves the app working without them.
  loadCards(settings.body).then(c=>{if(live)useAtlas.getState().setCards(c);},()=>{});
  return()=>{live=false;};
 },[settings.body]);
 useEffect(()=>{
  if(!index||!host.current)return;
  const s=useAtlas.getState;
  const v=new Viewer(host.current,index.atlas,{
   // Haptics fire in InfoDrawer whenever the selected concept changes.
   // During a flashcard review the model can be turned but taps never pick (that would give the answer away).
   onTap:part=>{if(s().review)return;if(part<0)s().clearSelection();else s().selectPart(part);},
   onDoubleTap:()=>s().resetView(),
   onTwoFingerDoubleTap:()=>s().stepOut(),
   onProgress:(n,total)=>setProgress(n/total),
   onReady:ms=>{setProgress(null);console.log('[ready]',(ms/1000).toFixed(2),'s since launch');},
   onError:setError,
   onAway:setAway,
   onMarkers:markerBus.emit,
  },{stats:STATS,dpr});
  viewer.current=v;
  // Dev builds only: handles for the browser test scripts.
  if(STATS)Object.assign(window as object,{__viewer:v,__store:useAtlas,__study:useStudy});
  return()=>{v.dispose();viewer.current=null;};
  // dpr, lod and motion are applied live below rather than rebuilding the viewer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[index]);

 // Store → viewer.
 const explodeParts=explode&&index?index.concept(explode.concept)?.parts??null:null;
 // What is highlighted: the flashcard being reviewed, else a study set shown on the body, else the selection.
 const reviewConcept=review?.queue[0]??null;
 const card=!review&&selection?cardFor(cards,index,selection.concept):null;
 useEffect(()=>{
  const parts=reviewConcept?index?.concept(reviewConcept)?.parts??null:showingSet?shownSetConcepts.split(' ').filter(Boolean).flatMap(c=>index?.concept(c)?.parts??[]):selectionParts({index,selection});
  // While a group is exploded it shows in its own colours; only a structure picked inside it is highlighted.
  const highlight=parts&&!(!review&&explode&&selection?.concept===explode.concept);
  // A muscle card brings its attachment bones forward, tinted, whatever the bone layer.
  const context=card?new Set(card.sides.flatMap(sd=>[...sd.origin.bones,...sd.insertion.bones])):null;
  viewer.current?.setView({layer:sys=>layers[groupOfSystem(sys)],selected:highlight?new Set(parts):null,focus:!review&&explodeParts?new Set(explodeParts):null,context,showIntimate:settings.showIntimate});
 },[index,layers,selection,settings.showIntimate,explode?.concept,explodeParts,reviewConcept,showingSet,shownSetConcepts,card]); // eslint-disable-line react-hooks/exhaustive-deps
 // Origin and insertion pins for the card on screen.
 useEffect(()=>{
  if(!card){viewer.current?.setMarkers(null);return;}
  viewer.current?.setMarkers(card.sides.flatMap(sd=>(['origin','insertion'] as const).flatMap(end=>{
   const a=sd[end];if(!a.pin)return [];
   return [{id:`${sd.side}-${end}`,pos:a.pin,part:a.bones[0]??sd.parts[0],parts:[...sd.parts,...a.bones]}];
  })));
 },[card]);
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
  const rc=st.review?.queue[0],shown=st.showingSet?useStudy.getState().sets.find(x=>x.id===st.showingSet):null;
  const parts=rc?st.index?.concept(rc)?.parts??null:st.frameTarget?st.frameTarget:shown?shown.items.flatMap(i=>st.index?.concept(i.concept)?.parts??[]):selectionParts(st);
  if(st.review&&!rc){viewer.current?.resetView();return;}
  if(!st.review&&st.explode&&!st.explode.closing)viewer.current?.frameExplodedGroup();
  else if(parts)viewer.current?.frameParts(parts);
 },[frameNonce,insets.left,insets.right,insets.bottom]);
 useEffect(()=>{if(resetNonce)viewer.current?.resetView();},[resetNonce]);
 useEffect(()=>{viewer.current?.setReducedMotion(reduceMotion);},[reduceMotion,index]);
 useEffect(()=>{if(viewer.current)viewer.current.spin=spin;},[spin,index]);
 useEffect(()=>{viewer.current?.setPixelRatio(dpr);},[dpr,index]);
 useEffect(()=>{viewer.current?.setLod(lod);},[lod,index]);

 return <main className="app">
  <div className={`viewport${arriving?' is-arriving':''}`} ref={host} key={settings.body}/>
  <Splash progress={progress} error={error} onLeave={()=>setArriving(true)}/>
  {index&&!review&&<LayerPanel/>}
  {index&&!review&&<InfoDrawer card={card}/>}
  {index&&!review&&<Pins/>}
  {index&&!review&&<TopBar away={away}/>}
  {index&&<ReviewPanel/>}
  <StudySheet/>
  <AddToSet/>
  <Toast/>
  {index&&!review&&<ShowingSet/>}
  <SearchSheet/>
  {index&&<Tips ready={arriving}/>}
  <SettingsSheet/>
  <CreditsSheet/>
  {STATS&&<div className="dev-tools">
   <button onClick={()=>setSpin(s=>!s)}>{spin?'Stop':'Spin'}</button>
   <button onClick={()=>setDpr(d=>DPRS[(DPRS.indexOf(d)+1)%DPRS.length])}>DPR {dpr}</button>
   <button onClick={()=>setLod(l=>l==='auto'?'full':l==='full'?'low':'auto')}>LOD {lod}</button>
  </div>}
 </main>;
}
