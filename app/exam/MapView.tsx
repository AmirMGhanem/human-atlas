import {useEffect, useMemo, useRef, useState, type RefObject} from 'react';
import {ArrowLeft, Check, ChevronUp, CircleDashed, Lock, Target, X} from 'lucide-react';
import {useAtlas} from '../store';
import {setText} from '../study/data';
import type {Viewer} from '../viewer';
import {markerBus} from '../ui/Pins';
import {useConceptName, useLanguage, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {nameOf} from '../play/start';
import {FREE_SPOTS, unlimited} from '../entitlements';
import {openPro} from '../offer';
import {usePro} from '../pro';
import {areaState, keyOf, type Known} from './knowledge';
import {place} from './ExamScreen';
import {practise, useMapOnly, useWeakSpots} from './use';
import '../play/play.css';
import '../ui/studypage.css';
import './exam.css';

type Tap=(part:number)=>void;
const taps=new Set<Tap>();
/** Taps on the body while the map is open (page.tsx sends them). */
export const mapBus={tap:(part:number)=>{for(const l of taps)l(part);}};

const LEVELS:readonly Known[]=['weak','learning','known'];
/** Each level has its own sign as well as its colour. */
const Sign=({level,size=14}:{level:Known;size?:number})=><i className={`mp-sign is-${level}`} aria-hidden="true">{level==='weak'?<X size={size} strokeWidth={3.6}/>:level==='known'?<Check size={size} strokeWidth={3.6}/>:<CircleDashed size={size} strokeWidth={3.2}/>}</i>;
export {Sign};

/** The body coloured by what the student knows, with the worst spots pinned and listed. Free shows the three worst. */
export default function MapView({viewer,known}:{viewer:RefObject<Viewer|null>;known:ReadonlyMap<string,Known>}){
 const t=useT(),lang=useLanguage(),conceptName=useConceptName(),index=useAtlas(s=>s.index)!,study=useAtlas(s=>s.study),{openStudy,setInsets}=useAtlas.getState();
 const access=usePro(),all=unlimited(access),spots=useWeakSpots(known),shown=all?spots:spots.slice(0,FREE_SPOTS),more=spots.length-shown.length;
 const [filter,setFilter]=useState<Known|null>(null),[tapped,setTapped]=useState<{key:string;id:string}|null>(null),[big,setBig]=useState(false);
 const moved=useRef(false),panel=useRef<HTMLDivElement>(null),head=useRef<HTMLElement>(null),pins=useRef<(HTMLDivElement|null)[]>([]);
 const n=useMemo(()=>{const c={weak:0,learning:0,known:0};for(const l of known.values())c[l]++;return c;},[known]);
 const areas=useMemo(()=>(study?.sets??[]).map(a=>({a,s:areaState(a,known,nameOf)})).filter(x=>x.s.weak+x.s.learning+x.s.known>0).sort((x,y)=>y.s.weak-x.s.weak||y.s.learning-x.s.learning),[study,known]);
 const label=(id:string)=>{const c=index.concept(id);return c?conceptName(c):'';};

 // What is coloured: the free three, or everything, or one level.
 const only=all?filter:null,topKeys=shown.slice(0,3).map(s=>s.key).join('|');
 useEffect(()=>{useMapOnly.setState({only:all?(only?new Set([...known].filter(([,l])=>l===only).map(([k])=>k)):null):new Set(topKeys.split('|'))});},[all,only,known,topKeys]);
 useEffect(()=>()=>useMapOnly.setState({only:null}),[]);
 useEffect(()=>{
  const el=panel.current;if(!el)return;let id=0;
  // The body is fitted again as the panel grows, until the student has moved to a spot.
  const apply=()=>{clearTimeout(id);id=window.setTimeout(()=>{if(!moved.current)viewer.current?.resetView(0);},40);const r=el.getBoundingClientRect(),side=r.left>innerWidth/2||r.right<innerWidth/2;
   setInsets(side?{top:16,bottom:16,left:r.right<innerWidth/2?r.right+12:0,right:r.left>innerWidth/2?innerWidth-r.left+12:0}:{bottom:Math.min(innerHeight*.5,innerHeight-r.top)+10,left:0,right:0,top:(head.current?.getBoundingClientRect().bottom??0)+4});};
  const ro=new ResizeObserver(apply);ro.observe(el);window.addEventListener('resize',apply);apply();
  return()=>{clearTimeout(id);ro.disconnect();window.removeEventListener('resize',apply);setInsets({bottom:0,left:0,right:0,top:0});viewer.current?.resetView(0);};
 },[setInsets,viewer]);
 // Numbered pins on the three worst.
 useEffect(()=>{
  const v=viewer.current;if(!v)return;
  const id=setTimeout(()=>{
   const m=shown.slice(0,3).flatMap((s,i)=>{const own=index.concept(s.id)?.parts??[];
    // Most structures come in pairs: the pins take turns between the two sides, so they don't cover each other.
    const side=own.filter(p=>{const b=index.atlas.parts[p].bounds;return (b[0][0]+b[1][0])*(i%2?1:-1)>0;}),parts=side.length?side:own,at=v.spot(parts,8);return at?[{id:`spot-${i}`,pos:at.pos,part:at.part,parts}]:[];});
   v.setMarkers(m.length?m:null);
  },60);
  return()=>{clearTimeout(id);v.setMarkers(null);};
 },[topKeys,only,index,viewer]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>markerBus.on(ms=>pins.current.forEach((el,i)=>{if(el)place(el,ms.find(m=>m.id===`spot-${i}`));})),[]);
 useEffect(()=>{
  const on:Tap=part=>{
   const own=part<0?null:index.atlas.parts[part],id=own?.path.slice().reverse().find(c=>known.has(keyOf(nameOf(c)))),key=id&&keyOf(nameOf(id));
   setTapped(id&&key&&(all||topKeys.split('|').includes(key))?{key,id}:null);if(id)haptic.light();
  };
  taps.add(on);return()=>{taps.delete(on);};
 },[index,known,all,topKeys]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')openStudy();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[openStudy]);

 const show=(id:string,key:string)=>{moved.current=true;setTapped({key,id});setBig(false);const parts=index.concept(id)?.parts??[],at=viewer.current?.spot(parts,8);if(at)viewer.current?.frameSpot(at);haptic.light();};
 const empty=!known.size;
 return (
  <section className={`sy mp${big?' is-big':''}`} aria-labelledby="mp-title">
   <div className="ex-pins" aria-hidden="true">{[0,1,2].map(i=><div key={i} ref={el=>{pins.current[i]=el;}} className="ex-pin is-weak is-gone"><b>{i+1}</b><i/></div>)}</div>
   <header className="mp-top" ref={head}>
    <button type="button" className="pl-round" aria-label={t('study.back')} onClick={()=>{openStudy();haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button>
    <h2 id="mp-title">{t('map.title')}</h2><span className="mp-gap" aria-hidden="true"/>
   </header>
   <div className="mp-panel" ref={panel}>
    {!empty&&<button type="button" className="mp-grip" aria-expanded={big} aria-label={t('map.list')} onClick={()=>{setBig(b=>!b);haptic.light();}}><ChevronUp size={20} aria-hidden="true"/></button>}
    <div className="mp-scroll">
     {empty?<p className="mp-empty">{t('map.empty')}</p>:<>
      <div className="mp-legend" role="group" aria-label={t('map.legend')}>{LEVELS.map(l=><button key={l} type="button" aria-pressed={filter===l} onClick={()=>{haptic.light();if(all)setFilter(f=>f===l?null:l);else openPro('map');}}><Sign level={l}/><b>{n[l]}</b><span>{t(`map.${l}`)}</span></button>)}</div>
      {tapped&&<p className="mp-tapped" role="status"><Sign level={known.get(tapped.key)??'learning'}/><b>{label(tapped.id)}</b><span>{t(`map.${known.get(tapped.key)??'learning'}`)}</span></p>}
      {spots.length?<><h3 className="sy-h">{t('map.top')}</h3>
       <ol className="mp-spots">{shown.slice(0,big?60:3).map((s,i)=><li key={s.key}><button type="button" onClick={()=>show(s.id,s.key)}><i aria-hidden="true">{i+1}</i><span>{label(s.id)}</span></button></li>)}</ol>
       {all?<button type="button" className="pl-go" onClick={()=>{if(practise(spots.map(s=>s.id)))haptic.medium();}}><Target size={20} aria-hidden="true"/>{t('map.practise')}</button>
        :<button type="button" className="mp-lock" onClick={()=>{haptic.light();openPro('map');}}><Lock size={18} aria-hidden="true"/><span><b>{more>0?t('map.more',{n:more}):t('map.full')}</b><small>{t('map.lockBody')}</small></span></button>}
      </>:<p className="mp-empty">{t('map.none')}</p>}
      {big&&all&&areas.length>0&&<><h3 className="sy-h">{t('ex.byArea')}</h3>
       <ul className="mp-areas">{areas.map(({a,s})=>{const sum=s.weak+s.learning+s.known+s.fresh;return <li key={a.id}><button type="button" onClick={()=>{openStudy({kind:'ready',id:a.id});haptic.light();}}><b>{setText(a.name,lang)}</b>
        <span className="mp-bar" role="img" aria-label={LEVELS.map(l=>`${t(`map.${l}`)} ${s[l]}`).join(', ')}>{LEVELS.map(l=><i key={l} className={`is-${l}`} style={{width:`${s[l]/sum*100}%`}}/>)}</span></button></li>;})}</ul></>}
     </>}
    </div>
   </div>
  </section>
 );
}
