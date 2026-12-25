import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, Copy, Crown, LoaderCircle, LogOut, Pencil, Play as PlayIcon, Plus, QrCode, RotateCcw, Share2, SlidersHorizontal, UserPlus, Volume2, VolumeX, WifiOff, X} from 'lucide-react';
import {Share} from '@capacitor/share';
import {Capacitor} from '@capacitor/core';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {useConceptName, useLanguage, useT, type Key} from '../i18n';
import {haptic} from '../ui/haptics';
import {toast} from '../ui/Toast';
import {APP_LINK, joinUrl} from '../links';
import {COUNTS, DEFAULT_SETUP, levelOf, rankOf, TOPICS, type Topic} from '../play/engine';
import {usePlay, type Outcome} from '../play/progress';
import {syncScores} from '../play/gamecenter';
import {LevelBar} from '../play/PlayHome';
import {BadgeArt} from '../play/Badges';
import {Count, dotClass} from '../play/Round';
import {Segment} from '../play/SetupScreen';
import {sound, unlockSound} from '../play/sound';
import {compact, listed} from '../play/format';
import {goodMoment} from '../rating';
import {FREE_ROOMS, roomsLeft} from '../entitlements';
import {learnFrom} from '../exam/use';
import {useExam} from '../exam/store';
import {openPro} from '../offer';
import {usePro} from '../pro';
import {Avatar} from './Avatar';
import AvatarSheet from './AvatarSheet';
import {encode} from './look';
import {createRoom, isCode, joinRoom, leaveRoom, MAX_PLAYERS, MIN_PLAYERS, say, sayMe, seatOpen, tidyCode, useLive, type Player, type RoomState} from './client';
import {myName, useMe, useMyName, wearable} from './me';
import {qrPath, QR_SIZE} from './qr';
import './live.css';

/** "Play together": the way into a room, the room before a game, and the podium after it. The game itself is LiveRound.tsx. */
export default function LiveSection(){
 const room=useLive(s=>s.room);
 if(!room)return <Hub/>;
 return room.phase==='done'?<Podium key={`${room.code}${room.game}`} room={room}/>:<Lobby room={room}/>;
}

/** The player's avatar as a button that opens the drawer. */
export function MyAvatar({className='',onDone}:{className?:string;onDone?:()=>void}){
 const t=useT(),look=useMe(s=>s.look),[open,setOpen]=useState(false);
 usePlay(s=>s.xp); // a new level may unlock something
 return <>
  <button type="button" className={`lv-me ${className}`} aria-label={t('live.avatar')} onClick={()=>{setOpen(true);haptic.light();}}><Avatar code={encode(wearable(look))}/><span className="lv-pen"><Pencil size={14} strokeWidth={2.6} aria-hidden="true"/></span></button>
  {open&&<AvatarSheet onClose={()=>{setOpen(false);onDone?.();}}/>}
 </>;
}

function Hub(){
 const t=useT(),open=useAtlas(s=>s.openPlay),{status,code:asked,trouble}=useLive(),name=useMyName(),setName=useMe(s=>s.setName),seat=useMe(s=>s.seat);
 const [code,setCode]=useState(asked&&status==='off'?asked:''),[need,setNeed]=useState(false),input=useRef<HTMLInputElement>(null),busy=status!=='off',left=roomsLeft(usePro(),useExam(s=>s.rooms));
 useEffect(()=>{if(asked&&status==='off')setCode(asked);},[asked,status]);
 // A refused nickname has to be changed before anything else works.
 const wrongName=trouble==='name';
 const go=(f:()=>void)=>{
  if(!myName()){setNeed(true);input.current?.focus();haptic.light();return;}
  unlockSound();(document.activeElement as HTMLElement|null)?.blur?.();haptic.medium();f();
 };
 const join=()=>go(()=>{if(isCode(code))joinRoom(code);});
 return (
  <section className="pl lh is-live" aria-labelledby="lh-title">
   <div className="pl-scroll">
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('play.back')} onClick={()=>{if(busy)leaveRoom();useLive.setState({code:null,trouble:null});open('home');haptic.light();}}><ArrowLeft size={21} className="ico-flip"/></button></div>
    <h2 id="lh-title" className="pl-title">{t('mode.live')}</h2>
    <p className="ps-rule lh-rule">{t('mode.live.rule')}</p>
    <div className="lh-me">
     <MyAvatar/>
     <label className="lh-name"><span>{t('live.name')}</span>
      <input ref={input} value={name} maxLength={24} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-invalid={need||wrongName} aria-describedby="lh-name-note"
       onChange={e=>{setName(e.target.value);setNeed(false);if(wrongName)useLive.setState({trouble:null});}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
      <small id="lh-name-note" role="status">{need?t('live.nameNeeded'):wrongName?t('live.err.name'):''}</small>
     </label>
    </div>
    {trouble&&!wrongName&&<p className="lh-trouble" role="alert">{trouble==='offline'||trouble==='lost'?<WifiOff size={19} aria-hidden="true"/>:null}<span>{t(`live.err.${trouble}`)}</span></p>}
    {seatOpen(seat)&&!busy&&<button type="button" className="pl-btn lh-back" onClick={()=>go(()=>joinRoom(seat!.code))}><RotateCcw size={18} aria-hidden="true"/>{t('live.back',{code:seat!.code})}</button>}
    <button type="button" className="pl-go lh-create" disabled={busy} onClick={()=>left===0?openPro('rooms'):go(()=>{const l=usePlay.getState().setups.find;void createRoom({topic:l&&!l.set?l.topic:'all',level:l?.level??DEFAULT_SETUP.level,count:l?.count??DEFAULT_SETUP.count});})}>
     {busy?<><LoaderCircle size={22} className="lv-spin" aria-hidden="true"/>{t('live.connecting')}</>:<><Plus size={24} strokeWidth={3} aria-hidden="true"/>{t('live.create')}</>}
    </button>
    {left===0&&<p className="lh-note lh-limit">{t('pro.whyRooms',{n:FREE_ROOMS})}</p>}
    <form className="lh-join" onSubmit={e=>{e.preventDefault();join();}}>
     <label htmlFor="lh-code">{t('live.orJoin')}</label>
     <div className="lh-join-row">
      <input id="lh-code" className="lh-code" dir="ltr" value={code} onChange={e=>setCode(tidyCode(e.target.value))} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" placeholder="····"/>
      <button type="submit" className="pl-btn is-primary" disabled={busy||!isCode(code)}>{t('live.join')}</button>
     </div>
    </form>
    <p className="lh-note">{t('live.private')}</p>
   </div>
  </section>
 );
}

async function copy(text:string,done:string){try{await navigator.clipboard.writeText(text);toast(done);}catch{/* nothing else to try */}}

function Lobby({room}:{room:RoomState}){
 const t=useT(),lang=useLanguage(),status=useLive(s=>s.status),trouble=useLive(s=>s.trouble),soundOn=usePlay(s=>s.sound),setSound=usePlay(s=>s.setSound);
 const [code,showQr]=useState(false),[ask,setAsk]=useState<Player|null>(null);
 const host=room.players.find(p=>p.id===room.host),isHost=room.host===room.you,here=room.players.filter(p=>p.on).length,ready=here>=MIN_PLAYERS;
 // Someone new: a small sound, so the host needn't watch the screen.
 const had=useRef(room.players.length);
 useEffect(()=>{if(room.players.length>had.current){sound.go();haptic.light();}had.current=room.players.length;},[room.players.length]);
 useEffect(()=>{if(trouble==='name')toast(t('live.err.name'));},[trouble,t]);
 const change=(p:Partial<RoomState['setup']>)=>{say({t:'setup',setup:{...room.setup,...p}});haptic.light();};
 const invite=async()=>{
  haptic.light();const text=t('live.inviteText',{code:room.code}).replace(/[\u2066-\u2069]/g,'');
  // One message with the link in it: handed over separately, some apps keep only the words or only the link.
  const message=`${text}\n${joinUrl(room.code)}`;
  try{if(Capacitor.isNativePlatform())await Share.share({text:message});else if(navigator.share)await navigator.share({text:message});else await copy(message,t('share.copied'));}catch{/* closed the share sheet */}
 };
 const n=room.players.length,free=n>=MAX_PLAYERS?0:Math.max(1,4-n);
 return (
  <section className="pl lb is-live" aria-labelledby="lb-title">
   <div className="pl-scroll">
    <div className="ps-top">
     <button type="button" className="pl-round" aria-label={t('live.leave')} onClick={()=>{leaveRoom();haptic.light();}}><LogOut size={20} className="lv-out"/></button>
     <button type="button" className="pl-round" aria-label={t('play.sound')} aria-pressed={soundOn} onClick={()=>{setSound(!soundOn);if(!soundOn)unlockSound();haptic.light();}}>{soundOn?<Volume2 size={21}/>:<VolumeX size={21}/>}</button>
    </div>
    <div className="lb-code">
     <h2 id="lb-title">{t('live.code')}</h2>
     <p dir="ltr" aria-label={room.code.split('').join(' ')}>{room.code.split('').map((c,i)=><b key={i}>{c}</b>)}</p>
     <div className="lb-ways">
      <button type="button" className="pl-btn is-primary" onClick={invite}><UserPlus size={20} aria-hidden="true"/>{t('live.invite')}</button>
      <button type="button" className="pl-round" aria-label={t('live.qr')} onClick={()=>{showQr(true);haptic.light();}}><QrCode size={21}/></button>
      <button type="button" className="pl-round" aria-label={t('live.copy')} onClick={()=>{haptic.light();void copy(room.code,t('share.copied'));}}><Copy size={20}/></button>
     </div>
    </div>
    <Reconnecting/>
    <h3 className="ps-h">{t('live.players',{k:room.players.length,n:MAX_PLAYERS})}</h3>
    <ul className="lb-players">
     {room.players.map(p=>{const me=p.id===room.you;return (
      <li key={p.id} className={p.on?'':'is-off'}>
       {me?<MyAvatar className="lb-face" onDone={sayMe}/>:<span className="lb-face"><Avatar code={p.av}/></span>}
       {p.id===room.host&&<span className="lb-crown" role="img" aria-label={t('live.host')}><Crown size={14} fill="currentColor"/></span>}
       <b><bdi>{p.name}</bdi></b><span>{me?t('live.you'):!p.on?t('live.away'):p.id===room.host?t('live.host'):''}</span>
       {isHost&&!me&&<button type="button" className="lb-kick" aria-label={t('live.remove',{name:p.name})} onClick={()=>{setAsk(p);haptic.light();}}><X size={15} strokeWidth={3}/></button>}
      </li>);})}
     {Array.from({length:free},(_,i)=><li key={`f${i}`} className="is-free"><button type="button" className="lb-face" aria-label={t('live.invite')} tabIndex={i?-1:0} aria-hidden={i>0} onClick={invite}><Plus size={26} strokeWidth={2.4}/></button><b aria-hidden="true">{t('live.free')}</b></li>)}
    </ul>
    {isHost?<div className="lb-setup">
     <div className="ps-group" role="group" aria-label={t('setup.topic')}><h3 className="ps-h">{t('setup.topic')}</h3>
      <div className="ps-chips">{TOPICS.map(x=><button key={x} type="button" className="ps-chip" aria-pressed={room.setup.topic===x} onClick={()=>change({topic:x})}>{t(`topic.${x}`)}</button>)}</div></div>
     <div className="ps-group" role="group" aria-label={t('setup.level')}><h3 className="ps-h">{t('setup.level')}</h3>
      <Segment value={room.setup.level} options={(['easy','medium','hard','mixed'] as const).map(v=>({v,label:t(`level.${v}`)}))} onPick={level=>change({level})}/></div>
     <div className="ps-group" role="group" aria-label={t('setup.count')}><h3 className="ps-h">{t('setup.count')}</h3>
      <Segment value={room.setup.count as typeof COUNTS[number]} options={COUNTS.map(v=>({v,label:compact(v,lang)}))} onPick={count=>change({count})}/></div>
    </div>:<p className="lb-plan">{listed([t(`topic.${room.setup.topic}`),t(`level.${room.setup.level}`),t('study.items',{n:room.setup.count})],lang)}</p>}
    <p className="lh-note">{t('live.ownLanguage')}</p>
   </div>
   <div className="ps-foot">
    {isHost?<button type="button" className="pl-go" disabled={!ready||status!=='in'} onClick={()=>{unlockSound();say({t:'start'});haptic.medium();}}>
      {ready?<><PlayIcon size={22} fill="currentColor" aria-hidden="true"/>{t('play.start')}</>:<>{t('live.needTwo')}</>}</button>
     :<p className="lb-wait" role="status"><LoaderCircle size={20} className="lv-spin" aria-hidden="true"/><span>{ready?t('live.hostStarts',{name:host?.name??''}):t('live.needTwo')}</span></p>}
   </div>
   {code&&<Dialog label={t('live.qr')} onClose={()=>showQr(false)}>
     <svg className="lb-qr" viewBox={`-3 -3 ${QR_SIZE+6} ${QR_SIZE+6}`} role="img" aria-label={t('live.qr')} shapeRendering="crispEdges"><rect x="-3" y="-3" width={QR_SIZE+6} height={QR_SIZE+6} rx="2" fill="#fff"/><path d={qrPath(joinUrl(room.code))} fill="#0B1217"/></svg>
     <p className="lb-qr-code" dir="ltr">{room.code}</p><p className="lh-note">{t('live.qrHint')}</p>
     <button type="button" className="pl-btn" onClick={()=>showQr(false)}>{t('game.finish')}</button>
    </Dialog>}
   {ask&&<Dialog label={t('live.removeAsk',{name:ask.name})} onClose={()=>setAsk(null)}>
     <span className="lv-ask"><Avatar code={ask.av}/></span><h2 className="pl-title lv-ask-title">{t('live.removeAsk',{name:ask.name})}</h2>
     <button type="button" className="pl-btn is-danger" onClick={()=>{say({t:'kick',id:ask.id});setAsk(null);haptic.medium();}}>{t('live.removeDo')}</button>
     <button type="button" className="pl-btn" onClick={()=>setAsk(null)}>{t('study.cancel')}</button>
    </Dialog>}
  </section>
 );
}

export function Dialog({label,onClose,children}:{label:string;onClose:()=>void;children:React.ReactNode}){
 const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const before=document.activeElement as HTMLElement|null;box.current?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}};window.addEventListener('keydown',key,true);
  return()=>{window.removeEventListener('keydown',key,true);before?.focus?.();};
 },[]); // eslint-disable-line react-hooks/exhaustive-deps
 return <div className="rd-pause lv-dialog" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="rd-pause-box" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={box}>{children}</div></div>;
}
/** Shown while the connection is being restored; everything else stays as it was. */
export function Reconnecting(){
 const t=useT(),back=useLive(s=>s.status==='back');
 return <div role="status" className="lv-back-region">{back&&<p className="lv-back"><LoaderCircle size={17} className="lv-spin" aria-hidden="true"/>{t('live.reconnecting')}</p>}</div>;
}

// ---------- the podium ----------
/** Books the player's own result, once per game and phone. */
function book(room:RoomState):Outcome|null{
 const id=`${room.code}${room.game}`,me=room.players.find(p=>p.id===room.you);
 if(!me||!room.log?.length||useMe.getState().booked===id)return null;
 useMe.setState({booked:id});useStudy.getState().markActive();
 const answers=room.log.map(l=>({id:l[0],tries:l[1],found:!!l[2],ms:l[3],points:l[4]}));
 learnFrom(answers);
 const o=usePlay.getState().finish({mode:'live',setup:{...DEFAULT_SETUP,topic:room.setup.topic as Topic},answers,total:room.total,score:me.score,bestCombo:room.best??0,complete:answers.length>=room.total,bonus:me.rank===1&&room.players.length>1&&me.score>0?30:0});
 void syncScores();if(me.rank===1)goodMoment();
 return o;
}

function Podium({room}:{room:RoomState}){
 const t=useT(),lang=useLanguage(),conceptName=useConceptName(),index=useAtlas(s=>s.index),[outcome,setOutcome]=useState<Outcome|null>(null),status=useLive(s=>s.status);
 const list=[...room.players].sort((a,b)=>a.rank-b.rank),me=room.players.find(p=>p.id===room.you)!,host=room.players.find(p=>p.id===room.host),isHost=room.host===room.you;
 const enough=room.players.filter(p=>p.on).length>=MIN_PLAYERS,won=me.rank===1&&me.score>0;
 useEffect(()=>{
  const o=book(room);if(o)setOutcome(o);unlockSound();
  const a=setTimeout(()=>{sound.done();haptic.medium();},350),b=o&&(o.badges.length||levelOf(o.after)>levelOf(o.before))?setTimeout(()=>sound.levelUp(),1900):undefined;
  return()=>{clearTimeout(a);clearTimeout(b);};
 },[]); // eslint-disable-line react-hooks/exhaustive-deps
 const share=async()=>{
  haptic.light();const text=`${t('live.share',{n:me.rank,m:room.players.length,score:compact(me.score,lang)})}\n${APP_LINK}`.replace(/[\u2066-\u2069]/g,'');
  try{if(Capacitor.isNativePlatform())await Share.share({text});else if(navigator.share)await navigator.share({text});else await copy(text,t('share.copied'));}catch{/* closed the share sheet */}
 };
 const top=[list[1],list[0],list[2]],leveled=!!outcome&&levelOf(outcome.after)>levelOf(outcome.before);
 return (
  <section className="pl rs is-live" aria-labelledby="pod-title">
   {won&&<div className="pod-confetti" aria-hidden="true">{Array.from({length:26},(_,i)=><i key={i} style={{'--x':`${(i*37)%100}%`,'--d':`${(i%9)*130}ms`,'--h':(i*67)%360,'--r':`${(i*83)%360}deg`} as React.CSSProperties}/>)}</div>}
   <div className="pl-scroll">
    <div className="ps-top"><button type="button" className="pl-round" aria-label={t('live.leave')} onClick={()=>{leaveRoom();haptic.light();}}><X size={21}/></button></div>
    <h2 id="pod-title" className="rs-title pod-title">{won?t('live.win'):t('live.came',{n:me.rank})}</h2>
    <ol className="pod-stand">{top.map((p,i)=>p?<li key={p.id} className={`is-p${p.rank}${p.id===me.id?' is-me':''}`} style={{order:i}}>
      <span className="pod-face"><Avatar code={p.av}/>{p.rank===1&&<Crown size={26} fill="currentColor" className="pod-crown" aria-hidden="true"/>}</span>
      <b><bdi>{p.name}</bdi></b><span className="pod-block"><em>{p.rank}</em><Count to={p.score} lang={lang} ms={1100}/></span></li>:null)}</ol>
    {list.length>3&&<ol className="bd-list pod-rest">{list.slice(3).map(p=><Row key={p.id} p={p} me={p.id===me.id}/>)}</ol>}
    <Reconnecting/>
    {outcome&&<div className="rs-xp">
     <p className="rs-xp-line"><b>{t('play.xp',{n:outcome.xp})}</b>{leveled&&<span className="rs-up">{t('play.levelUp',{n:levelOf(outcome.after),rank:t(`rank.${rankOf(levelOf(outcome.after))}`)})}</span>}</p>
     <LevelBar xp={outcome.after} from={leveled?0:outcome.before}/></div>}
    {outcome?.badges.map(b=><div key={b} className="rs-badge"><BadgeArt id={b} on/><p><b>{t(`badge.${b}`)}</b><span>{t('badges.new')}</span></p></div>)}
    {!!room.log?.length&&<div className="rs-list"><h3 className="ps-h">{t('play.answers')}</h3>
     <ol>{room.log.map(([id,tries,ok,,pts],i)=>{const c=index?.concept(id);return <li key={i}><i className={`rs-dot ${dotClass({id,tries,found:!!ok,ms:0})}`} aria-hidden="true"/><span className="rs-item">{c?conceptName(c):id}</span><span className="rs-meta">{ok?<bdi dir="ltr">+{compact(pts,lang)}</bdi>:t('game.notFound')}</span></li>;})}</ol></div>}
   </div>
   <div className="ps-foot rs-foot">
    {isHost?<button type="button" className="pl-go" disabled={!enough||status!=='in'} onClick={()=>{unlockSound();say({t:'start'});haptic.medium();}}>{enough?<><RotateCcw size={21} aria-hidden="true"/>{t('game.again')}</>:t('live.needTwo')}</button>
     :<p className="lb-wait" role="status"><LoaderCircle size={20} className="lv-spin" aria-hidden="true"/><span>{t('live.waitHost',{name:host?.name??''})}</span></p>}
    <div className="rs-more">
     <button type="button" className="pl-btn" onClick={share}><Share2 size={18} aria-hidden="true"/>{t('game.share')}</button>
     {isHost&&<button type="button" className="pl-btn" onClick={()=>{say({t:'lobby'});haptic.light();}}><SlidersHorizontal size={18} aria-hidden="true"/>{t('play.change')}</button>}
    </div>
   </div>
  </section>
 );
}
export function Row({p,me,gain=false}:{p:Player;me:boolean;gain?:boolean}){
 const lang=useLanguage();
 return <li className={`bd-row lv-row${me?' is-me':''}${p.on?'':' is-off'}`}><span className="bd-rank">{p.rank}</span><span className="bd-face"><Avatar code={p.av}/></span><span className="bd-name"><bdi>{p.name}</bdi></span>
  {gain&&(p.pts?<bdi dir="ltr" className="lv-gain">+{compact(p.pts,lang)}</bdi>:p.ok===false?<X size={17} strokeWidth={3} className="lv-missed" aria-hidden="true"/>:null)}<span className="bd-score"><Count to={p.score} lang={lang} ms={700}/></span></li>;
}
