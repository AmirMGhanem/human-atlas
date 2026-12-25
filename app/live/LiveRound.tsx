import {useEffect, useId, useRef, useState} from 'react';
import {Check, LogOut, RotateCcw, WifiOff, X} from 'lucide-react';
import {useAtlas, type Game} from '../store';
import {useConceptName, useLanguage, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {Clock, Count, Feedback, Tries} from '../play/Round';
import {sound} from '../play/sound';
import {compact} from '../play/format';
import {Avatar} from './Avatar';
import {leaveRoom, useLive, type RoomState} from './client';
import {Dialog, Reconnecting, Row} from './LiveSection';
import './live.css';

/** A question of a live game, over the 3D body like every round. The clock, the next question and the points come from the
 *  room; taps are judged on the phone at once, so an answer feels as quick as in a round alone. */
export default function LiveRound(){
 const game=useAtlas(s=>s.game),room=useLive(s=>s.room);
 return game&&room?<Playing key={game.rid} game={game} room={room}/>:null;
}

function Playing({game,room}:{game:Game;room:RoomState}){
 const t=useT(),lang=useLanguage(),conceptName=useConceptName(),index=useAtlas(s=>s.index)!,showLatin=useAtlas(s=>s.settings.showLatin);
 const {gameReveal,gameChoose,resetView,setInsets}=useAtlas.getState(),[leaving,setLeaving]=useState(false);
 const panel=useRef<HTMLDivElement>(null),head=useRef<HTMLDivElement>(null),titleId=useId();
 const q=game.questions[game.at],target=index.concept(q.id),name=target?conceptName(target):'',me=room.players.find(p=>p.id===room.you)!,mine=room.me;
 const counting=room.phase==='count',late=room.phase==='ask'&&!!mine?.late,reveal=room.phase==='reveal',asking=game.phase==='ask'&&!counting&&!late;
 const ok=reveal?!!mine?.ok:game.phase==='found',shownLate=reveal&&!!mine?.late;
 useEffect(()=>{
  const el=panel.current;if(!el)return;
  const apply=()=>{
   const r=el.getBoundingClientRect(),top=head.current?.getBoundingClientRect().bottom??0;
   setInsets(r.left>innerWidth/2||r.right<innerWidth/2?{top:20,bottom:20,left:r.right<innerWidth/2?r.right+12:0,right:r.left>innerWidth/2?innerWidth-r.left+12:0}:{bottom:innerHeight-r.top+12,left:0,right:0,top:top+46});
  };
  const ro=new ResizeObserver(apply);ro.observe(el);if(head.current)ro.observe(head.current);window.addEventListener('resize',apply);apply();
  return()=>{ro.disconnect();window.removeEventListener('resize',apply);setInsets({bottom:0,left:0,right:0,top:0});};
 },[setInsets]);
 useEffect(()=>{if(!asking||q.kind!=='find')return;const id=setTimeout(resetView,70);return()=>clearTimeout(id);},[game.at,asking]); // eslint-disable-line react-hooks/exhaustive-deps
 // The ranking takes room when it appears: frame the answer again in what is left above it.
 useEffect(()=>{if(!reveal)return;const id=setTimeout(()=>useAtlas.getState().frame(),90);return()=>clearTimeout(id);},[reveal,room.at]);
 useEffect(()=>{if(!game.nonce)return;if(game.phase==='found')sound.right(Math.max(1,(mine?.streak??0)+1));else sound.wrong();},[game.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented)setLeaving(true);};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[]);
 const others=room.players.filter(p=>p.id!==room.you),done=room.players.filter(p=>p.done).length,on=room.players.filter(p=>p.on).length;
 // The best four; the player's own line always, in place of the fourth if need be.
 const ranked=[...room.players].sort((a,b)=>a.rank-b.rank),board=ranked.slice(0,4);if(!board.includes(me))board[3]=me;
 const picked=mine?.pick&&mine.pick!==q.id?index.concept(mine.pick):null;
 return (
  <section className="rd lr is-live" aria-labelledby={titleId}>
   {game.nonce>0&&<div key={`f${game.nonce}`} className={`rd-flash is-${game.phase==='found'?'right':'wrong'}`} aria-hidden="true"/>}
   <header className="rd-top">
    <button type="button" className="pl-round" aria-label={t('live.leave')} onClick={()=>{setLeaving(true);haptic.light();}}><LogOut size={19} className="lv-out"/></button>
    <div className="rd-hud" ref={head} hidden={counting}>
     <span className="rd-title">{t('live.question',{i:room.at+1,n:room.total})}</span>
     <span className="rd-score" aria-label={t('play.points',{n:me.score})}><Count to={me.score} lang={lang}/></span>
     <span className="lr-place" aria-label={t('live.place',{n:me.rank,m:room.players.length})}><bdi dir="ltr">#{me.rank}</bdi></span>
    </div>
    <button type="button" className="pl-round" aria-label={t('view.reset')} onClick={()=>{resetView();haptic.light();}}><RotateCcw size={19} strokeWidth={2}/></button>
   </header>
   {!counting&&game.phase!=='ready'&&room.phase==='ask'&&<Clock game={game}/>}
   {reveal&&ok&&!!mine?.pts&&<span key={`p${room.at}`} className="rd-pop" aria-hidden="true">+{compact(mine.pts,lang)}</span>}
   <div className="rd-panel" ref={panel}>
    <Reconnecting/>
    {counting?<div className="rd-card is-ready"><p className="rd-kicker">{t('play.getReady')}</p><h2 id={titleId} className="rd-name">{t('mode.live.line')}</h2></div>
    :late?<div className="rd-card is-ready" aria-live="polite"><h2 id={titleId} className="rd-name">{t('live.late')}</h2></div>
    :<>
     {!reveal&&others.length>0&&<ul className="lr-others" aria-label={t('live.answered',{k:done,n:on})}>{others.map(p=><li key={p.id} className={`${p.done?'is-done':''}${p.on?'':' is-off'}`}><Avatar code={p.av}/>{p.done&&<Check size={11} strokeWidth={4} aria-hidden="true"/>}{!p.on&&<WifiOff size={10} strokeWidth={3} aria-hidden="true"/>}</li>)}</ul>}
     <div key={`${room.at}${reveal}`} className={`rd-card is-${asking?'ask':shownLate?'ready':ok?'found':'revealed'}`} aria-live="polite">
      <p className="rd-kicker">{asking?t(q.kind==='find'?'play.find':'play.name'):shownLate?t('play.answer'):ok?t('play.right'):t(!picked&&!game.last?'play.timeUp':'play.answer')}</p>
      {q.kind==='find'||!asking?<h2 id={titleId} className="rd-name">{name}</h2>:<h2 id={titleId} className="sr-visually-hidden">{t('play.name')}</h2>}
      {(q.kind==='find'||!asking)&&!reveal&&showLatin&&target?.latin&&<p className="gm-latin"><bdi dir="ltr">{target.latin}</bdi></p>}
      {q.kind==='find'&&asking&&<Feedback game={game}/>}
      {reveal&&picked&&<p className="gm-hint">{t('live.picked',{name:conceptName(picked)})}</p>}
      {!asking&&!reveal&&<p className="lr-wait">{t('live.answered',{k:done,n:on})}</p>}
     </div>
     {q.kind==='name'&&!reveal&&<div className="rd-choices">{q.choices!.map((id,i)=>{
      const c=index.concept(id),cls=asking?'':id===q.id?'is-right':id===game.picked?'is-wrong':'is-dim';
      return <button key={id} type="button" className={`rd-choice ${cls}`} style={{'--i':i} as React.CSSProperties} disabled={!asking} onClick={()=>{haptic[id===q.id?'medium':'light']();gameChoose(id);}}>
       <span>{c?conceptName(c):''}</span>{!asking&&id===q.id&&<Check size={18} aria-hidden="true"/>}{!asking&&id===game.picked&&id!==q.id&&<X size={18} aria-hidden="true"/>}</button>;})}</div>}
     {q.kind==='find'&&asking&&<div className="rd-row"><Tries tries={game.tries}/><button type="button" className="pl-btn" onClick={()=>{gameReveal();haptic.light();}}>{t('play.skip')}</button></div>}
     {reveal&&<><ol className="bd-list lr-board">{board.map(p=><Row key={p.id} p={p} me={p.id===room.you} gain/>)}</ol><Next/></>}
    </>}
   </div>
   {counting&&<CountIn/>}
   {leaving&&<Dialog label={t('live.leaveAsk')} onClose={()=>setLeaving(false)}>
     <h2 className="pl-title">{t('live.leaveAsk')}</h2>
     <button type="button" className="pl-go" onClick={()=>{setLeaving(false);haptic.light();}}>{t('live.stay')}</button>
     <button type="button" className="pl-btn is-danger" onClick={()=>{leaveRoom();haptic.medium();}}>{t('live.leave')}</button>
    </Dialog>}
  </section>
 );
}
/** 3, 2, 1, by the room's clock, so every phone shows the same number. */
function CountIn(){
 const until=useLive(s=>s.until),t=useT(),left=()=>Math.min(3,Math.ceil((until-performance.now()-250)/1000)),[n,setN]=useState(left);
 useEffect(()=>{const id=setInterval(()=>setN(left()),60);return()=>clearInterval(id);},[until]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(n>0){sound.tick();haptic.light();}else{sound.go();haptic.medium();}},[n]);
 return <div className="rd-count" role="timer" aria-label={t('play.getReady')}>{n>0&&<span key={n}>{n}</span>}</div>;
}
/** How long until the next question: a bar that empties. */
function Next(){
 const until=useLive(s=>s.until),[ms]=useState(()=>Math.max(0,until-performance.now()));
 return <span className="lr-next" aria-hidden="true"><i style={{animationDuration:`${ms}ms`}}/></span>;
}
