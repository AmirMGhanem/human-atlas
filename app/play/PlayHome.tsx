import {useEffect, useMemo} from 'react';
import {Award, Check, Flame, Play as PlayIcon, Trophy, History as HistoryIcon} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {today} from '../study/leitner';
import {dailyNumber} from '../study/game';
import {streakOf} from '../study/streak';
import {useLanguage, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {toast} from '../ui/Toast';
import {BADGES, levelOf, MODES, rankOf, xpAt} from './engine';
import {usePlay} from './progress';
import {dailyQueue, startDaily} from './start';
import {unlockSound} from './sound';
import {signIn} from './gamecenter';
import {compact} from './format';
import {artOf} from './art';
import SetupScreen from './SetupScreen';
import Boards from './Boards';
import Badges from './Badges';
import History from './History';
import LiveSection, {MyAvatar} from '../live/LiveSection';
import {Avatar} from '../live/Avatar';
import {useLive} from '../live/client';
import './play.css';

/** The Play section: its home, or the setup, leaderboards or badges opened from it. */
export default function PlaySection(){
 const place=useAtlas(s=>s.play),open=useAtlas(s=>s.openPlay);
 // New players are asked for Game Center here, where the leaderboards live, never at launch.
 useEffect(()=>{void signIn();},[]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented&&useLive.getState().status==='off')open(place==='home'?null:'home');};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[open,place]);
 if(!place)return null;
 if(place==='live')return <LiveSection/>;
 if(place==='boards')return <Boards/>;
 if(place==='badges')return <Badges/>;
 if(place==='history')return <History/>;
 if(typeof place==='object')return <SetupScreen key={place.setup} mode={place.setup} set={place.set}/>;
 return <Home/>;
}

/** Three friends for the card that invites to play together. */
const CROWD=['390000120120','592100003014','130402010042'];

function Home(){
 const t=useT(),lang=useLanguage(),open=useAtlas(s=>s.openPlay),study=useAtlas(s=>s.study);
 const daily=useStudy(s=>s.daily),streak=streakOf(useStudy(s=>s.activity),today());
 const best=usePlay(s=>s.best),badges=usePlay(s=>s.badges);
 const day=today(),queue=useMemo(()=>study?dailyQueue(day):[],[study,day]);
 const answers=daily?.day===day?daily.answers:[],done=queue.length>0&&answers.length>=queue.length;
 const playDaily=()=>{unlockSound();if(startDaily())haptic.medium();else toast(t('game.unavailable'));};
 return (
  <section className="pl" aria-label={t('play.title')}>
   <div className="pl-scroll">
    <header className="pl-head">
     <h2 className="pl-title">{t('play.title')}</h2>
     {streak>0&&<span className="pl-streak"><Flame size={18} aria-hidden="true"/>{t('game.streak',{n:streak})}</span>}
     <MyAvatar className="pl-me-small"/>
    </header>
    <LevelBar/>
    <button type="button" className={`pl-daily${done?' is-done':''}`} onClick={playDaily}>
     <span className="pl-daily-text">
      <span className="pl-daily-title">{t('game.dailyN',{n:dailyNumber(day)})}</span>
      <span className="pl-daily-sub">{done?t('play.dailyDone'):t('home.dailyBody')}</span>
      <span className="pl-marks" aria-hidden="true">{queue.map((id,i)=>{const a=answers[i];return <i key={id} className={a?(a.found?(a.tries<=1?'is-first':'is-later'):'is-missed'):''}/>;})}</span>
     </span>
     <span className="pl-pill">{done?<><Check size={18} aria-hidden="true"/>{t('home.seeResults')}</>:<><PlayIcon size={17} fill="currentColor" aria-hidden="true"/>{answers.length?t('home.resume'):t('home.play')}</>}</span>
    </button>
    <button type="button" className="pl-together" onClick={()=>{open('live');haptic.light();}}>
     <span className="pl-together-text"><b>{t('mode.live')}</b><span>{t('mode.live.line')}</span></span>
     <span className="pl-crowd" aria-hidden="true">{CROWD.map(c=><Avatar key={c} code={c}/>)}</span>
    </button>
    <div className="pl-links">
     <button type="button" className="pl-link" onClick={()=>{open('boards');haptic.light();}}>
      <span className="pl-link-icon is-trophy"><Trophy size={20} aria-hidden="true"/></span><b>{t('boards.title')}</b>
     </button>
     <button type="button" className="pl-link" onClick={()=>{open('badges');haptic.light();}}>
      <span className="pl-link-icon is-badge"><Award size={20} aria-hidden="true"/><small>{badges.length}</small></span><b>{t('badges.title')}</b>
     </button>
     <button type="button" className="pl-link" onClick={()=>{open('history');haptic.light();}}>
      <span className="pl-link-icon is-history"><HistoryIcon size={20} aria-hidden="true"/></span><b>{t('history.title')}</b>
     </button>
    </div>
    <ul className="pl-modes">
     {MODES.map(m=>(
      <li key={m}>
       <button type="button" className={`pl-mode is-${m}`} onClick={()=>{open({setup:m});haptic.light();}}>
        <img src={artOf(m)} alt="" draggable={false}/>
        <span className="pl-mode-text">
         <span className="pl-mode-name">{t(`mode.${m}`)}</span>
         <span className="pl-mode-line">{t(`mode.${m}.line`)}</span>
         {best[m]?<span className="pl-mode-best"><Trophy size={13} aria-hidden="true"/>{compact(best[m]!,lang)}</span>:null}
        </span>
       </button>
      </li>
     ))}
    </ul>
   </div>
  </section>
 );
}

/** Level, rank and the way to the next level. */
export function LevelBar({xp,from}:{xp?:number;from?:number}){
 const t=useT(),stored=usePlay(s=>s.xp),now=xp??stored,lv=levelOf(now),lo=xpAt(lv),hi=xpAt(lv+1);
 const at=(v:number)=>Math.max(0,Math.min(1,(v-lo)/(hi-lo)));
 return (
  <div className="lv">
   <span className="lv-badge" aria-hidden="true">{lv}</span>
   <div className="lv-main">
    <p className="lv-line"><b>{t(`rank.${rankOf(lv)}`)}</b><span>{t('play.toNext',{n:hi-now,lv:lv+1})}</span></p>
    <div className="lv-bar" role="img" aria-label={t('play.level',{n:lv})}>
     <i style={{'--from':from===undefined?at(now):at(from),'--to':at(now)} as React.CSSProperties}/>
    </div>
   </div>
  </div>
 );
}
