import {useCallback, useEffect, useMemo, useState} from 'react';
import {ArrowLeft, Check, ChevronDown, RefreshCw, Trophy} from 'lucide-react';
import {useAtlas} from '../store';
import {useLanguage, useT} from '../i18n';
import {localeOf} from '../languages';
import {haptic} from '../ui/haptics';
import {usePlay, weekXp} from './progress';
import {weekEnds, weekOf} from './engine';
import {BOARD, COUNTRIES, flagOf} from './countries';
import {loadBoard, photoOf, signIn, syncScores, useCountry, useGameCenter, type BoardPage, type Entry} from './gamecenter';
import {Segment} from './SetupScreen';
import {compact} from './format';

type Tab='week'|'rush'|'survival';type Scope='global'|'friends'|'country';

/** The leaderboards: this week's XP (world, friends, country) and the all-time bests of Rush and Survival. */
export default function Boards(){
 const t=useT(),lang=useLanguage(),open=useAtlas(s=>s.openPlay),status=useGameCenter(s=>s.status),country=useCountry();
 const [tab,setTab]=useState<Tab>('week'),[scope,setScope]=useState<Scope>('global'),[picking,setPicking]=useState(false);
 const [page,setPage]=useState<BoardPage|'loading'|'error'>('loading'),[tries,setTries]=useState(0);
 const names=useMemo(()=>new Intl.DisplayNames([localeOf(lang)],{type:'region'}),[lang]);
 const where:Scope=tab!=='week'&&scope==='country'?'global':scope,week=usePlay(s=>weekXp(s)),best=usePlay(s=>s.rankedBest);
 useEffect(()=>{
  if(status!=='in')return;
  if(where==='country'&&!country){setPage('loading');return;}
  let live=true;setPage('loading');
  void syncScores().then(()=>loadBoard(where==='country'?BOARD.country(country!):BOARD[tab],where==='friends'?'friends':'global')).then(p=>{if(live)setPage(p);},()=>{if(live)setPage('error');});
  return()=>{live=false;};
 },[status,tab,where,country,tries]);
 const days=Math.ceil((weekEnds(weekOf(Date.now()))-Date.now())/86_400_000);
 return (
  <section className="pl bd" aria-labelledby="bd-title">
   <div className="pl-scroll">
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('play.back')} onClick={()=>{open('home');haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button></div>
    <h2 id="bd-title" className="pl-title">{t('boards.title')}</h2>
    {status!=='in'?<SignIn/>:<>
     <Segment value={tab} options={(['week','rush','survival'] as const).map(v=>({v,label:t(`boards.${v}`)}))} onPick={v=>{setTab(v);haptic.light();}}/>
     <div className="bd-scopes" role="group" aria-label={t('boards.who')}>
      {(tab==='week'?['global','friends','country'] as const:['global','friends'] as const).map(v=><button key={v} type="button" aria-pressed={where===v} onClick={()=>{setScope(v);haptic.light();}}>{v==='country'&&country?`${flagOf(country)} ${names.of(country)}`:t(`boards.${v}`)}</button>)}
     </div>
     <p className="bd-note">{tab==='week'?t('boards.weekNote',{n:days}):t('boards.bestNote')}
      {where==='country'&&<button type="button" className="bd-change" onClick={()=>setPicking(true)}>{t('boards.changeCountry')}<ChevronDown size={15} aria-hidden="true"/></button>}</p>
     {where==='country'&&!country?<div className="bd-empty"><p>{t('boards.noCountry')}</p><button type="button" className="pl-btn" onClick={()=>setPicking(true)}>{t('boards.pickCountry')}</button></div>
      :page==='loading'?<ol className="bd-list" aria-busy="true">{Array.from({length:7},(_,i)=><li key={i} className="bd-row is-loading"><span/></li>)}</ol>
      :page==='error'?<div className="bd-empty"><p>{t('boards.error')}</p><button type="button" className="pl-btn" onClick={()=>setTries(n=>n+1)}><RefreshCw size={18} aria-hidden="true"/>{t('boards.retry')}</button></div>
      :<List page={page} empty={t(where==='friends'?'boards.emptyFriends':'boards.empty')} mine={tab==='week'?week:best[tab]??0}/>}
    </>}
   </div>
   {picking&&<CountryPicker names={names} onClose={()=>setPicking(false)}/>}
  </section>
 );
}

function List({page,empty,mine}:{page:BoardPage;empty:string;mine:number}){
 const t=useT(),inList=page.entries.some(e=>e.me);
 if(!page.entries.length)return <div className="bd-empty"><Trophy size={40} strokeWidth={1.4} aria-hidden="true"/><p>{empty}</p></div>;
 return (
  <>
   <ol className="bd-list">{page.entries.map(e=><Row key={e.id} e={e}/>)}</ol>
   {!inList&&page.me&&<ol className="bd-list is-mine"><Row e={page.me}/></ol>}
   {!page.me&&mine===0&&<p className="bd-note">{t('boards.playToJoin')}</p>}
  </>
 );
}
function Row({e}:{e:Entry}){
 const lang=useLanguage(),t=useT(),[photo,setPhoto]=useState<string|null>(null);
 useEffect(()=>{let live=true;void photoOf(e.id).then(u=>{if(live)setPhoto(u);});return()=>{live=false;};},[e.id]);
 return (
  <li className={`bd-row${e.me?' is-me':''}${e.rank<=3?` is-top${e.rank}`:''}`}>
   <span className="bd-rank">{compact(e.rank,lang)}</span>
   <span className="bd-face" aria-hidden="true">{photo?<img src={photo} alt=""/>:[...e.name][0]?.toUpperCase()}</span>
   <span className="bd-name"><bdi>{e.name}</bdi>{e.me&&<small>{t('boards.you')}</small>}</span>
   <span className="bd-score">{compact(e.score,lang)}</span>
  </li>
 );
}

function SignIn(){
 const t=useT(),status=useGameCenter(s=>s.status),[asked,setAsked]=useState(false);
 const go=useCallback(async()=>{haptic.light();if(!await signIn(true))setAsked(true);},[]);
 return (
  <div className="bd-empty is-tall">
   <Trophy size={52} strokeWidth={1.3} aria-hidden="true"/>
   <p>{t(status==='unavailable'?'boards.onPhone':asked||status==='out'?'boards.signInSettings':'boards.signInBody')}</p>
   {status!=='unavailable'&&<button type="button" className="pl-go" disabled={status==='signing'} onClick={go}>{t(status==='signing'?'boards.signing':'boards.signIn')}</button>}
  </div>
 );
}

function CountryPicker({names,onClose}:{names:Intl.DisplayNames;onClose:()=>void}){
 const t=useT(),lang=useLanguage(),current=useCountry(),set=usePlay(s=>s.setCountry);
 const list=useMemo(()=>COUNTRIES.map(c=>({c,name:names.of(c)??c})).sort((a,b)=>a.name.localeCompare(b.name,localeOf(lang))),[names,lang]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();onClose();}};window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);},[onClose]);
 return (
  <div className="rd-pause" role="dialog" aria-modal="true" aria-label={t('boards.pickCountry')} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
   <div className="rd-pause-box bd-pick">
    <h3 className="pl-title">{t('boards.pickCountry')}</h3>
    <ul>
     {list.map(({c,name})=><li key={c}><button type="button" aria-pressed={c===current} onClick={()=>{set(c);onClose();haptic.light();}}><span aria-hidden="true">{flagOf(c)}</span>{name}{c===current&&<Check size={18} aria-hidden="true"/>}</button></li>)}
    </ul>
    <button type="button" className="pl-btn" onClick={()=>{set('');onClose();}}>{t('boards.hideCountry')}</button>
   </div>
  </div>
 );
}
