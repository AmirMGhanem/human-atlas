import {ROOMS, type RoomId} from './rooms/registry';
import {useAtlas} from './store';
import {useStudy} from './study/sets';
import {usePlay} from './play/progress';
import {MODES, DEFAULT_SETUP, type PlayMode} from './play/engine';
import {startDaily, startPlay} from './play/start';
import {pathTo} from './search';
import {today} from './study/leitner';
import {useRun} from './exam/run';
import {isCode, joinRoom, useLive} from './live/client';
import {myName, useMe} from './live/me';

// Opens the place something outside the app asked for: a result in iPhone search, a Siri or Shortcuts action, the
// Games app, or a link (bodyexplorer://organ/heart, used by in-app events). A target is one short string: 'daily' · a game mode · 'organ:<room>' · 'set:<ready-made set>' ·
// 'structure:<concept>' · 'join:<room code>' (also https://bodyexplorer.net/j/<code>) · 'fact' or 'fact:<day number>' · 'move'. The same strings are written in SearchPlugin.swift and AppActions.swift.

export type Target={kind:'daily'}|{kind:'game';mode:PlayMode}|{kind:'organ';room:RoomId}|{kind:'set';id:string}|{kind:'structure';id:string}|{kind:'join';code:string}|{kind:'fact';day?:number}|{kind:'move'};

export function parseTarget(s:string):Target|null{
 if(s==='daily')return {kind:'daily'};
 if(s==='fact')return {kind:'fact'};
 if(s==='move')return {kind:'move'};
 if((MODES as readonly string[]).includes(s))return {kind:'game',mode:s as PlayMode};
 const at=s.indexOf(':'),kind=s.slice(0,at),id=s.slice(at+1);
 if(at<0||!id)return null;
 if(kind==='join'){const code=id.toUpperCase();return isCode(code)?{kind,code}:null;}
 if(kind==='fact')return /^\d{1,6}$/.test(id)?{kind,day:Number(id)}:null;
 if(kind==='organ')return (ROOMS as readonly string[]).includes(id)?{kind,room:id as RoomId}:null;
 return kind==='set'||kind==='structure'?{kind,id}:null;
}

/** Whether what a target needs is loaded: the action may be what launched the app. */
function ready(t:Target):boolean{
 const s=useAtlas.getState();
 if(!s.index)return false;
 if(t.kind==='structure'||t.kind==='organ'||t.kind==='fact'||t.kind==='move')return true;
 if(t.kind==='join'&&!useMe.getState().hydrated)return false;
 return !!s.study&&useStudy.getState().hydrated&&usePlay.getState().hydrated;
}

let request=0;
/** Opens a target as soon as it can (up to 30 s after a cold start). A newer request replaces one still waiting, and a
 *  round being played is never interrupted. Unknown targets are ignored. */
export function openTarget(raw:string){
 const t=parseTarget(raw);if(!t)return;
 const mine=++request;
 const go=(left:number)=>{
  if(mine!==request)return;
  if(ready(t))show(t);else if(left)setTimeout(()=>go(left-1),250);
 };
 go(120);
}

function show(t:Target){
 const st=useAtlas.getState(),run=useRun.getState().run;
 // An exam isn't saved while it runs, so nothing takes it away, not even an invitation.
 if(run?.phase==='run')return;
 useRun.setState({run:null});
 // An invitation is the exception: friends are waiting. A daily round is saved as it goes.
 if(t.kind==='join'&&st.game?.mode==='live'&&useLive.getState().code===t.code)return;
 if(st.game){if(st.game.phase!=='done'&&t.kind!=='join')return;st.endGame(null);}
 // Flashcards save after every card, so leaving them loses nothing.
 if(st.review)st.endReview();
 st.setAdding(null);
 switch(t.kind){
  case 'daily':if(!startDaily())st.openPlay('home');return;
  // Always the setup that counts for the leaderboards and challenges.
  case 'game':if(!startPlay(t.mode,DEFAULT_SETUP))st.openPlay('home');return;
  // Without a nickname the player is asked for one first, with the code filled in.
  case 'join':st.openPlay('live');if(myName())joinRoom(t.code);else useLive.setState({code:t.code,trouble:null});return;
  case 'organ':st.openRoom(t.room);return;
  case 'move':st.openRoom('move');return;
  // The day the notification was for, so an old one opens what it promised; never a day still to come.
  case 'fact':st.openStudy(t.day!==undefined&&t.day<today()?{kind:'fact',day:t.day}:{kind:'fact'});return;
  case 'set':if(st.study!.sets.some(s=>s.id===t.id))st.openStudy({kind:'ready',id:t.id});else st.openStudy();return;
  case 'structure':{
   const c=st.index!.concept(t.id);if(!c)return;
   st.openPlay(null);st.selectConcept(c.id,pathTo(st.index!,c));
  }
 }
}
