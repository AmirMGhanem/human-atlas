import {useEffect, useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {useAtlas} from '../store';
import {useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {BADGES, badgeProgress, type Badge} from './engine';
import {factsOf, usePlay} from './progress';
import {syncScores} from './gamecenter';

/** The badge's own medal (public/play/badges, drawn by app-store/src/badges.mjs; the same art as in Game Center). */
export const BadgeArt=({id,on}:{id:Badge;on:boolean})=><img className={`bg-art${on?'':' is-off'}`} src={`play/badges/${id}.webp`} alt="" draggable={false}/>;

export default function Badges(){
 const t=useT(),open=useAtlas(s=>s.openPlay),state=usePlay(),have=state.badges;
 const [p]=useState(()=>badgeProgress(factsOf(state)));
 // Organ rooms and streaks can earn a badge outside a round.
 useEffect(()=>{if(usePlay.getState().hydrated&&usePlay.getState().checkBadges().length)void syncScores();},[]);
 return (
  <section className="pl bg" aria-labelledby="bg-title">
   <div className="pl-scroll">
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('play.back')} onClick={()=>{open('home');haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button></div>
    <h2 id="bg-title" className="pl-title">{t('badges.title')}</h2>
    <p className="bd-note">{t('badges.count',{k:have.length,n:BADGES.length})}</p>
    <ul className="bg-grid">{BADGES.map(b=>{const on=have.includes(b);return (
     <li key={b} className={on?'is-on':''}><BadgeArt id={b} on={on}/><b>{t(`badge.${b}`)}</b><span>{t(`badge.${b}.how`)}</span>
      {!on&&p[b]>0&&<span className="bg-bar" role="img" aria-label={`${Math.round(p[b]*100)}%`}><i style={{transform:`scaleX(${p[b]})`}}/></span>}</li>);})}</ul>
   </div>
  </section>
 );
}
