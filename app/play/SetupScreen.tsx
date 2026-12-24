import {useMemo, useState} from 'react';
import {ArrowLeft, Heart, Play as PlayIcon, Timer, Trophy, Volume2, VolumeX} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {setText} from '../study/data';
import {useLanguage, useSetLabel, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {toast} from '../ui/Toast';
import {practiceLeft} from '../entitlements';
import {usePro} from '../pro';
import {COUNTS, DEFAULT_SETUP, ranked, SECONDS, TOPICS, type PlayMode, type Setup} from './engine';
import {usePlay} from './progress';
import {MIN_ROUND, playableOf, roundSize, setupSize, startPlay} from './start';
import {unlockSound} from './sound';
import {compact} from './format';
import {artOf} from './art';

const LEVELS=['easy','medium','hard','mixed'] as const;
const MAX_SETS_SHOWN=8;

/** Choose what to play, then start. Remembers the last choice of each mode. */
export default function SetupScreen({mode,set}:{mode:PlayMode;set?:Setup['set']}){
 const t=useT(),lang=useLanguage(),setLabel=useSetLabel(),open=useAtlas(s=>s.openPlay),study=useAtlas(s=>s.study),sets=useStudy(s=>s.sets);
 const best=usePlay(s=>s.best[mode]),soundOn=usePlay(s=>s.sound),setSound=usePlay(s=>s.setSound);
 useStudy(s=>s.practice);usePro(s=>s.pro||!s.available);
 const left=practiceLeft(),endless=mode==='rush'||mode==='survival';
 const own=useMemo(()=>sets.filter(s=>roundSize(playableOf(s.items.map(i=>i.concept)))>=MIN_ROUND).slice(0,MAX_SETS_SHOWN),[sets,study]);
 const [s,setS]=useState<Setup>(()=>{
  const last=usePlay.getState().setups[mode]??DEFAULT_SETUP;
  if(set)return {...last,set};
  // A remembered set may have been deleted since.
  return last.set&&setupSize(last)<MIN_ROUND?{...last,set:undefined}:last;
 });
 const change=(p:Partial<Setup>)=>{setS(v=>({...v,...p}));haptic.light();};
 const topics=useMemo(()=>TOPICS.filter(x=>setupSize({...DEFAULT_SETUP,level:'mixed',topic:x})>=MIN_ROUND+2),[study]); // eslint-disable-line react-hooks/exhaustive-deps
 const levels=useMemo(()=>new Set(LEVELS.filter(l=>s.set||setupSize({...s,level:l})>=MIN_ROUND)),[s.topic,s.set,study]); // eslint-disable-line react-hooks/exhaustive-deps
 // Not every topic has every difficulty (no artery is easy to spot): fall back to the mix.
 const eff:Setup=levels.has(s.level)?s:{...s,level:'mixed'};
 const size=setupSize(endless?{...eff,level:'mixed'}:eff),count=Math.min(eff.count,size);
 const ready=s.set?.kind==='ready'?study?.sets.find(x=>x.id===s.set!.id):undefined;
 const start=()=>{
  unlockSound();const r=startPlay(mode,eff);
  if(r===true)haptic.medium();else if(r===false)toast(t('game.unavailable'));
 };
 return (
  <section className={`pl ps is-${mode}`} aria-labelledby="ps-title">
   <div className="pl-scroll">
    <div className="ps-top">
     <button type="button" className="pl-round" aria-label={t('play.back')} onClick={()=>{open('home');haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button>
     <button type="button" className="pl-round" aria-label={t('play.sound')} aria-pressed={soundOn} onClick={()=>{setSound(!soundOn);if(!soundOn)unlockSound();haptic.light();}}>{soundOn?<Volume2 size={21}/>:<VolumeX size={21}/>}</button>
    </div>
    <div className="ps-hero">
     <img src={artOf(mode)} alt="" draggable={false}/>
     <div>
      <h2 id="ps-title" className="pl-title">{t(`mode.${mode}`)}</h2>
      <p className="ps-rule">{t(`mode.${mode}.rule`)}</p>
      {best?<p className="ps-best"><Trophy size={15} aria-hidden="true"/>{t('play.best',{score:compact(best,lang)})}</p>:null}
     </div>
    </div>

    <Group title={t('setup.topic')}>
     <div className="ps-chips">
      {ready&&<Chip on onClick={()=>{}}>{setText(ready.name,lang)}</Chip>}
      {topics.map(x=><Chip key={x} on={!s.set&&s.topic===x} onClick={()=>change({topic:x,set:undefined})}>{t(`topic.${x}`)}</Chip>)}
      {own.map(x=><Chip key={x.id} on={s.set?.kind==='set'&&s.set.id===x.id} onClick={()=>change({set:{kind:'set',id:x.id}})}>{setLabel(x.name)}</Chip>)}
     </div>
    </Group>
    {endless?(
     <Group title={t('setup.ask')}>
      <Segment value={eff.ask} options={(['both','find','name'] as const).map(v=>({v,label:t(`ask.${v}`)}))} onPick={ask=>change({ask})}/>
     </Group>
    ):(
     <>
      {!s.set&&<Group title={t('setup.level')}>
       <Segment value={eff.level} options={LEVELS.map(v=>({v,label:t(`level.${v}`),off:!levels.has(v)}))} onPick={level=>change({level})}/>
      </Group>}
      <Group title={t('setup.count')}>
       <Segment value={COUNTS.find(c=>c>=count)??COUNTS[0]} options={COUNTS.map((v,i)=>({v,label:compact(Math.min(v,size),lang),off:i>0&&size<=COUNTS[i-1]}))} onPick={c=>change({count:c})}/>
      </Group>
      <Group title={t('setup.time')}>
       <Segment value={eff.seconds} options={SECONDS.map(v=>({v,label:v?t('setup.seconds',{n:v}):t('setup.noLimit')}))} onPick={seconds=>change({seconds})}/>
      </Group>
     </>
    )}
    {endless&&<p className={`ps-ranked${ranked(mode,eff)?' is-on':''}`}><Trophy size={16} aria-hidden="true"/>{ranked(mode,eff)?t('setup.ranked'):t('setup.unranked')}</p>}
   </div>
   <div className="ps-foot">
    {left!==null&&<p className="ps-left">{t('pro.left',{n:left})}</p>}
    <button type="button" className="pl-go" onClick={start} disabled={size<MIN_ROUND}>
     <PlayIcon size={22} fill="currentColor" aria-hidden="true"/>{t('play.start')}
     {mode==='rush'&&<span className="pl-go-meta"><Timer size={17} aria-hidden="true"/>{t('setup.seconds',{n:90})}</span>}
     {mode==='survival'&&<span className="pl-go-meta" aria-hidden="true">{[0,1,2].map(i=><Heart key={i} size={16} fill="currentColor"/>)}</span>}
    </button>
   </div>
  </section>
 );
}

function Group({title,children}:{title:string;children:React.ReactNode}){
 return <div className="ps-group" role="group" aria-label={title}><h3 className="ps-h">{title}</h3>{children}</div>;
}
const Chip=({on,onClick,children}:{on:boolean;onClick:()=>void;children:React.ReactNode})=><button type="button" className="ps-chip" aria-pressed={on} onClick={onClick}>{children}</button>;
export function Segment<T extends string|number>({value,options,onPick}:{value:T;options:{v:T;label:string;off?:boolean}[];onPick:(v:T)=>void}){
 return <div className="ps-seg">{options.map(o=><button key={o.v} type="button" aria-pressed={o.v===value} disabled={o.off} onClick={()=>onPick(o.v)}>{o.label}</button>)}</div>;
}
