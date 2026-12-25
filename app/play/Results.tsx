import {useEffect, useState} from 'react';
import {BookmarkPlus, Check, Flame, RotateCcw, Share2, SlidersHorizontal, Star, Trophy, X} from 'lucide-react';
import {Share} from '@capacitor/share';
import {Capacitor} from '@capacitor/core';
import {useAtlas, type Game} from '../store';
import {useStudy} from '../study/sets';
import {clock, dailyNumber, found, grid, totalMs} from '../study/game';
import {streakOf} from '../study/streak';
import {isMissesSet, useConceptName, useLanguage, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {toast} from '../ui/Toast';
import {drawCard, shareCard} from '../ui/shareCard';
import {levelOf, rankOf, stars, type PlayMode} from './engine';
import type {Outcome} from './progress';
import {LevelBar} from './PlayHome';
import {BadgeArt} from './Badges';
import {Count, dotClass} from './Round';
import ReminderOffer from './ReminderOffer';
import {BOARD} from './countries';
import {challengeFriends, loadBoard, useGameCenter} from './gamecenter';
import {startPlay} from './start';
import {sound, unlockSound} from './sound';
import {compact} from './format';
import {APP_LINK} from '../links';

/** The end of a round: stars, score, what it earned, where it ranks, and what to look at again. */
export default function Results({game,outcome}:{game:Game;outcome:Outcome|null}){
 const t=useT(),lang=useLanguage(),conceptName=useConceptName(),index=useAtlas(s=>s.index),{endGame,openPlay}=useAtlas.getState();
 const streak=streakOf(useStudy(s=>s.activity)),daily=game.mode==='daily',endless=game.mode==='rush'||game.mode==='survival';
 const n=found(game.answers),total=game.answers.length,ms=totalMs(game.answers),won=stars(game.mode,game.answers,game.queue.length);
 const missed=[...new Set(game.answers.filter(a=>!a.found||a.tries>1).map(a=>a.id))];
 const [shared,setShared]=useState(false),[saved,setSaved]=useState(false),[lit,setLit]=useState(outcome?0:won);
 const leveled=!!outcome&&levelOf(outcome.after)>levelOf(outcome.before);
 // One short sequence: the stars land one by one, then the level.
 useEffect(()=>{
  if(!outcome)return;const ids:ReturnType<typeof setTimeout>[]=[];
  sound.done();
  for(let i=0;i<won;i++)ids.push(setTimeout(()=>{setLit(i+1);sound.star(i);haptic.light();},500+i*260));
  if(leveled||outcome.badges.length)ids.push(setTimeout(()=>{sound.levelUp();haptic.medium();},800+won*260));
  return()=>ids.forEach(clearTimeout);
 },[]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')endGame();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[endGame]);

 const share=async()=>{
  haptic.light();
  if((game.mode==='rush'||game.mode==='survival')&&outcome?.ranked&&useGameCenter.getState().challenges&&await challengeFriends(game.mode))return;
  if(daily){
   const text=shareText(t,game,n,ms);
   const card=drawCard(game.answers,{lang,title:t('game.shareTitle',{n:dailyNumber(game.day)}),score:t('game.score',{k:n,n:total}),time:clock(ms),streak:streak>0?t('game.streak',{n:streak}):null,footer:t('share.cardFooter')});
   const r=await shareCard(card,text,`body-explorer-daily-${dailyNumber(game.day)}`);
   if(r==='shared'){setShared(true);return;}if(r==='cancelled')return;
   return copy(text);
  }
  const text=`${t('play.challenge',{score:compact(game.score,lang),mode:t(`mode.${game.mode as PlayMode}`)})}\n${APP_LINK}`.replace(/[\u2066-\u2069]/g,'');
  try{if(Capacitor.isNativePlatform())await Share.share({text});else if(navigator.share)await navigator.share({text});else return copy(text);setShared(true);}catch{/* closed the share sheet */}
 };
 const copy=async(text:string)=>{try{await navigator.clipboard.writeText(text);toast(t('share.copied'));setShared(true);}catch{/* nothing else to try */}};
 const save=()=>{
  const st=useStudy.getState(),name=t('play.missesSet'),set=st.sets.find(s=>isMissesSet(s.name))?.id??st.createSet(name);
  for(const id of missed)useStudy.getState().addItem(set,id);
  setSaved(true);haptic.medium();toast(t('play.missesSaved',{name}));
 };
 const again=()=>{unlockSound();if(game.setup&&game.mode!=='daily'&&startPlay(game.mode as PlayMode,game.setup)===true)haptic.medium();};

 return (
  <section className={`pl rs is-${game.mode}`} aria-labelledby="rs-title">
   <div className="pl-scroll">
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('game.finish')} onClick={()=>endGame()}><X size={21}/></button></div>
    <div className="rs-stars" role="img" aria-label={t('play.stars',{n:won})}>{[0,1,2].map(i=><Star key={i} size={i===1?74:56} strokeWidth={1.4} fill="currentColor" className={i<lit?'is-lit':''}/>)}</div>
    <h2 id="rs-title" className="rs-title">{daily?t('game.dailyN',{n:dailyNumber(game.day)}):t(won>=3?'play.great':won>=1?'play.good':'play.tryAgain')}</h2>
    {(game.score>0||outcome)&&<p className="rs-score">{outcome?<Count to={game.score} lang={lang} ms={1100}/>:compact(game.score,lang)}<span>{t('play.pointsWord')}</span></p>}
    {outcome?.isBest&&!daily&&(outcome.previous!==null?<p className="rs-best"><Trophy size={16} aria-hidden="true"/>{t('play.newBest',{score:compact(outcome.previous,lang)})}</p>:null)}
    <ul className="rs-facts">
     <li><b>{endless?n:`${n}/${game.queue.length}`}</b><span>{t('play.factRight')}</span></li>
     <li><b>{game.bestCombo}</b><span>{t('play.factCombo')}</span></li>
     <li><b>{clock(ms)}</b><span>{t('play.factTime')}</span></li>
    </ul>
    {outcome&&<div className="rs-xp">
     <p className="rs-xp-line"><b>{t('play.xp',{n:outcome.xp})}</b>{leveled&&<span className="rs-up">{t('play.levelUp',{n:levelOf(outcome.after),rank:t(`rank.${rankOf(levelOf(outcome.after))}`)})}</span>}</p>
     <LevelBar xp={outcome.after} from={leveled?0:outcome.before}/>
    </div>}
    {outcome?.badges.map(b=><div key={b} className="rs-badge"><BadgeArt id={b} on/><p><b>{t(`badge.${b}`)}</b><span>{t('badges.new')}</span></p></div>)}
    {outcome&&<Rank game={game} counted={outcome.ranked} onOpen={()=>{endGame('boards');}}/>}
    {daily&&streak>0&&<p className="rs-streak"><Flame size={18} aria-hidden="true"/>{t('game.streak',{n:streak})}<span>{t('game.tomorrow')}</span></p>}
    {daily&&<ReminderOffer/>}
    {game.answers.length>0&&<div className="rs-list">
     <div className="rs-list-head"><h3 className="ps-h">{t('play.answers')}</h3>
      {missed.length>0&&<button type="button" className="rs-save" disabled={saved} onClick={save}>{saved?<Check size={17} aria-hidden="true"/>:<BookmarkPlus size={17} aria-hidden="true"/>}{t(saved?'play.saved':'play.saveMisses')}</button>}
     </div>
     <ol>{game.answers.map((a,i)=>{const c=index?.concept(a.id);return (
      <li key={a.id+i}><i className={`rs-dot ${dotClass(a)}`} aria-hidden="true"/><span className="rs-item">{c?conceptName(c):a.id}</span><span className="rs-meta">{a.found?(a.points?`+${compact(a.points,lang)}`:a.tries<=1?t('game.firstTry'):t('game.tryN',{n:a.tries})):t('game.notFound')}</span></li>);})}</ol>
    </div>}
   </div>
   <div className="ps-foot rs-foot">
    {daily?<button type="button" className="pl-go" onClick={share}>{shared?<Check size={20} aria-hidden="true"/>:<Share2 size={20} aria-hidden="true"/>}{t('game.share')}</button>
     :<button type="button" className="pl-go" onClick={again}><RotateCcw size={21} aria-hidden="true"/>{t('game.again')}</button>}
    <div className="rs-more">
     {daily?<button type="button" className="pl-btn" onClick={()=>{endGame();haptic.light();}}>{t('play.moreModes')}</button>
      :<><button type="button" className="pl-btn" onClick={share}>{shared?<Check size={18} aria-hidden="true"/>:<Share2 size={18} aria-hidden="true"/>}{t('play.challengeBtn')}</button>
       <button type="button" className="pl-btn" onClick={()=>{endGame(null);if(game.mode!=='daily')openPlay({setup:game.mode as PlayMode,set:game.setup?.set});haptic.light();}}><SlidersHorizontal size={18} aria-hidden="true"/>{t('play.change')}</button></>}
    </div>
   </div>
  </section>
 );
}

/** Where the player stands: on the mode's own board after a round that counts, else this week's XP. */
function Rank({game,counted,onOpen}:{game:Game;counted:boolean;onOpen:()=>void}){
 const t=useT(),status=useGameCenter(s=>s.status),[rank,setRank]=useState<number|null>(null);
 useEffect(()=>{
  if(status!=='in')return;let live=true;
  // Game Center needs a moment to take in the score just sent.
  const id=setTimeout(()=>{loadBoard(counted?BOARD[game.mode as 'rush'|'survival']:BOARD.week,'global',1).then(p=>{if(live)setRank(p.me?.rank??null);},()=>{});},1600);
  return()=>{live=false;clearTimeout(id);};
 },[status]); // eslint-disable-line react-hooks/exhaustive-deps
 if(rank===null)return null;
 return <button type="button" className="rs-rank" onClick={onOpen}><Trophy size={18} aria-hidden="true"/>{t(counted?'play.rankMode':'play.rankWeek',{n:rank})}</button>;
}

/** Spoiler-free: the grid and the score, never the structures' names. */
function shareText(t:ReturnType<typeof useT>,game:Game,n:number,ms:number){
 const title=t('game.shareTitle',{n:dailyNumber(game.day)}).replace(/[\u2066-\u2069]/g,'');
 return `${title}\n${n}/${game.queue.length} · ${clock(ms)}\n${grid(game.answers)}\n${APP_LINK}`;
}
