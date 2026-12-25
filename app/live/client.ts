import {create} from 'zustand';
import {useAtlas} from '../store';
import {answers as live} from './bridge';
import {limitOfLive, type Setup} from '../play/engine';
import {encode} from './look';
import {myName, useMe, wearable} from './me';
import {LIVE_URL} from '../links';
import {roomsLeft} from '../entitlements';
import {useExam} from '../exam/store';
import {openPro} from '../offer';

// A live room on this phone. The server (worker-rooms/ in the website repo) keeps the clock, the questions and the score and
// sends the whole room after every change, so this file only has to keep a connection open and show the latest state. The
// round itself runs in the normal game (store.ts, mode 'live'): the 3D body, taps and answers work as in every other mode.

export const PROTOCOL=1,MIN_PLAYERS=2,MAX_PLAYERS=10;
export const isCode=(s:string)=>/^[BCDFGHJKMNPQRSTVWXZ2-9]{4}$/.test(s);
/** What was typed, as a code could look: capitals, and none of the letters codes don't use. */
export const tidyCode=(s:string)=>s.toUpperCase().replace(/[^BCDFGHJKMNPQRSTVWXZ2-9]/g,'').slice(0,4);

export interface Player {id:number;name:string;av:string;on:boolean;score:number;rank:number;was:number;right:number;done:boolean;ok?:boolean;pts?:number}
export interface RoomState {
 code:string;phase:'lobby'|'count'|'ask'|'reveal'|'done';setup:Pick<Setup,'topic'|'level'|'count'>;host:number;you:number;game:number;at:number;total:number;left:number;
 q?:{id:string;kind:'find'|'name';choices?:string[]};players:Player[];
 me?:{tries:number;done:boolean;late:boolean;ok:boolean;pts:number;pick:string|null;streak:number};
 /** After the last question: [structure, tries, right, ms, points] for each of this player's answers. */
 log?:[string,number,0|1,number,number][];best?:number;
}
export type Trouble='gone'|'full'|'update'|'later'|'offline'|'busy'|'out'|'lost'|'name';
interface Live {
 /** off · joining (first time) · in · back (connection lost, trying again) */
 status:'off'|'joining'|'in'|'back';
 room:RoomState|null;code:string|null;trouble:Trouble|null;
 /** performance.now() when the current phase ends. */
 until:number;
}
export const useLive=create<Live>()(()=>({status:'off',room:null,code:null,trouble:null,until:0}));

let ws:WebSocket|null=null,key='',tries=0,lostAt=0;
let beat:ReturnType<typeof setInterval>|undefined,pong:ReturnType<typeof setTimeout>|undefined,again:ReturnType<typeof setTimeout>|undefined;
/** Answers given while the connection was down, for the question they belong to. */
let outbox:{q:number;m:object}[]=[];
const GIVE_UP_MS=90_000,BEAT_MS=15_000;

function drop(){
 clearInterval(beat);clearTimeout(pong);clearTimeout(again);
 const w=ws;ws=null;if(w){w.onopen=w.onmessage=w.onclose=w.onerror=null;try{w.close();}catch{/* was never open */}}
}
/** Ends the connection for good and says why, if there is something to say. */
function stop(trouble:Trouble|null){
 drop();key='';outbox=[];useMe.setState({seat:null});useLive.setState({status:'off',room:null,code:null,trouble});
 const s=useAtlas.getState();if(s.game?.mode==='live')s.endGame('live');
}
const raw=(m:object)=>{if(ws?.readyState!==WebSocket.OPEN)return false;ws.send(JSON.stringify(m));return true;};

function connect(code:string){
 drop();let w:WebSocket;
 try{w=ws=new WebSocket(`${LIVE_URL.replace(/^http/,'ws')}/${code}`);}catch{failed(code);return;}
 pong=setTimeout(()=>failed(code),9000);
 w.onopen=()=>{
  raw({t:'hi',v:PROTOCOL,name:myName(),av:encode(wearable(useMe.getState().look)),...(key?{key}:{})});
  beat=setInterval(()=>check(6000),BEAT_MS);
 };
 w.onmessage=e=>{
  clearTimeout(pong);pong=undefined;if(e.data==='q')return;
  let m:{t:string;why?:Trouble|'bad';key?:string}&RoomState;try{m=JSON.parse(e.data);}catch{return;}
  if(m.t==='in'){key=m.key!;tries=0;lostAt=0;useMe.setState({seat:{code,key,at:Date.now()}});}
  else if(m.t==='room'){
   const until=performance.now()+m.left;useLive.setState({status:'in',room:m,code:m.code,trouble:null,until});follow(m,until);
   for(const o of outbox.splice(0))if(m.phase==='ask'&&o.q===m.at)raw(o.m);
  }
  else if(m.t==='name')useLive.setState({trouble:'name'});
  else if(m.t==='no')stop(m.why==='bad'||!m.why?'lost':m.why);
 };
 w.onclose=()=>failed(code);
}
function failed(code:string){
 drop();const s=useLive.getState();if(s.status==='off')return;
 // Never got in: no point in keeping someone waiting at the door.
 if(!key){useLive.setState({status:'off',code:null,trouble:'offline'});return;}
 lostAt||=Date.now();
 if(Date.now()-lostAt>GIVE_UP_MS){const seat=useMe.getState().seat;stop('lost');useMe.setState({seat});return;}
 useLive.setState({status:'back'});
 again=setTimeout(()=>connect(code),Math.min(5000,400*2**tries++));
}
/** Asks the server for a sign of life; without one the connection is replaced. */
function check(ms:number){
 const code=useLive.getState().code;if(!code)return;
 if(ws?.readyState!==WebSocket.OPEN){if(ws?.readyState!==WebSocket.CONNECTING){tries=0;connect(code);}return;}
 ws.send('p');clearTimeout(pong);pong=setTimeout(()=>{tries=0;failed(code);},ms);
}
if(typeof document!=='undefined'){
 // iOS cuts connections of apps in the background, often without telling them.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&useLive.getState().status!=='off'){lostAt=0;check(2500);}});
 window.addEventListener('online',()=>{if(useLive.getState().status==='back'){tries=0;check(2500);}});
}

/** The room this phone opened, until its first game starts. */
let opened:string|null=null;
export async function createRoom(setup:RoomState['setup']){
 if(useLive.getState().status!=='off')return;
 if(roomsLeft()===0){openPro('rooms');return;}
 useLive.setState({status:'joining',trouble:null});
 const ctl=new AbortController(),id=setTimeout(()=>ctl.abort(),10_000);
 try{
  const r=await fetch(LIVE_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({v:PROTOCOL,setup}),signal:ctl.signal});
  const d=await r.json() as {code?:string;error?:string};
  if(d.code){key='';opened=d.code;useLive.setState({code:d.code});connect(d.code);return;}
  useLive.setState({status:'off',trouble:d.error==='update'?'update':d.error==='later'?'later':'busy'});
 }catch{useLive.setState({status:'off',trouble:'offline'});}finally{clearTimeout(id);}
}
export function joinRoom(code:string){
 const s=useLive.getState();if(s.status!=='off'){if(s.code===code)return;leaveRoom();}
 const seat=useMe.getState().seat;key=seat?.code===code?seat.key:'';tries=0;lostAt=0;
 useLive.setState({status:'joining',room:null,code,trouble:null});connect(code);
}
export function leaveRoom(){raw({t:'bye'});stop(null);}
export const say=(m:{t:'start'|'lobby'}|{t:'setup';setup:RoomState['setup']}|{t:'kick';id:number})=>raw(m);
/** A changed nickname or avatar, for the others in the room. */
export const sayMe=()=>raw({t:'me',name:myName(),av:encode(wearable(useMe.getState().look))});
/** A room this phone was in a moment ago and may still go back to. */
export const seatOpen=(s:{at:number}|null,now=Date.now())=>!!s&&now-s.at<25*60_000;

live.send=m=>{const q=useLive.getState().room?.at??0;if(!raw({...m,q}))outbox.push({q,m:{...m,q}});};

/** Brings the game on screen in line with the room. */
function follow(r:RoomState,until:number){
 const a=useAtlas.getState(),q=r.q;let g=a.game?.mode==='live'?a.game:null;
 // The lobby and the podium belong to the Play section (LiveSection.tsx).
 if(r.phase==='lobby'||r.phase==='done'){if(g)a.endGame('live');return;}
 if(!q)return;
 // Only a room that was really played in counts towards the day's free ones.
 if(opened===r.code){opened=null;useExam.getState().roomStarted(r.code);}
 if(!g||g.day!==r.game){a.startGame({mode:'live',day:r.game,questions:[q],countdown:true});g=useAtlas.getState().game!;}
 // Counting down, or joined in the middle of a question: wait for the next one.
 if(r.phase==='count'||r.phase==='ask'&&r.me?.late)return;
 if(g.phase==='ready'||g.at!==r.at){
  const questions=[...g.questions];while(questions.length<=r.at)questions.push(q);questions[r.at]=q;
  const limit=limitOfLive(q.kind);
  g={...g,questions,queue:questions.map(x=>x.id),at:r.at,phase:'ask',tries:r.me?.tries??0,picked:null,last:null,won:0,limit,started:r.phase==='ask'?until-limit:performance.now()-limit,endsAt:null};
  useAtlas.setState(s=>({game:g,...(q.kind==='name'?{frameNonce:s.frameNonce+1}:{})}));
 }
 // Over for this player (answered before a reconnect, joined late) or for everyone: show the answer.
 const mine=r.me;
 if(g.phase==='ask'&&(r.phase==='reveal'||mine?.done)){
  const shown=mine?.ok?'found' as const:'revealed' as const;
  useAtlas.setState(s=>({game:{...g!,phase:shown,picked:mine?.pick??null},...(shown==='revealed'?{frameNonce:s.frameNonce+1}:{})}));
 }
}
