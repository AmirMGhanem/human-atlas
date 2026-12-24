import {create} from 'zustand';
import {Capacitor, registerPlugin} from '@capacitor/core';
import {ACTIVITY, BOARD, achievementId, challengeId, isCountry} from './countries';
import {usePlay, weekXp} from './progress';

// Game Center: Apple runs the accounts, the leaderboards and the friends. The native half is GameCenterPlugin.swift.
// Everything here is optional: signed out, offline or on the web the game plays the same, without leaderboards.

export interface Entry {id:string;rank:number;name:string;score:number;me:boolean}
export interface BoardPage {entries:Entry[];me:Entry|null;total:number}
interface Native {
 signIn:()=>Promise<{signedIn:boolean;name?:string;region?:string;challenges?:boolean}>;
 submit:(o:{score:number;boards:string[]})=>Promise<void>;
 load:(o:{board:string;scope:'global'|'friends';count:number})=>Promise<BoardPage>;
 photo:(o:{id:string})=>Promise<{url:string|null}>;
 award:(o:{ids:string[]})=>Promise<void>;
 challenge?:(o:{id:string})=>Promise<void>;
 addListener?:(name:'activity',f:(e:{id:string})=>void)=>Promise<unknown>;
}
// Test scripts put a stand-in on window before the app loads (dev server only).
const mock=import.meta.env.DEV?(globalThis as {__gameCenter?:Native}).__gameCenter:undefined;
const GC=mock??registerPlugin<Native>('GameCenter');
export type Status='unavailable'|'idle'|'signing'|'in'|'out';
interface GCState {status:Status;name:string;region:string|null;/** iOS 26: friends can be challenged through Game Center. */challenges:boolean}
export const useGameCenter=create<GCState>(()=>({status:mock||Capacitor.isNativePlatform()?'idle':'unavailable',name:'',region:null,challenges:false}));

let signing:Promise<boolean>|null=null;
/** Signs in with the phone's Game Center account; iOS shows its own sheet if it needs to. `again` retries after a no. */
export function signIn(again=false):Promise<boolean>{
 const {status}=useGameCenter.getState();
 if(status==='unavailable')return Promise.resolve(false);
 if(status==='in')return Promise.resolve(true);
 if(status==='out'&&!again)return Promise.resolve(false);
 return signing??=(async()=>{
  useGameCenter.setState({status:'signing'});
  try{
   const r=await GC.signIn();
   useGameCenter.setState({status:r.signedIn?'in':'out',name:r.name??'',region:isCountry(r.region)?r.region:null,challenges:!!r.challenges});
   if(r.signedIn){usePlay.setState({signedIn:true});void syncScores();}
   return r.signedIn;
  }catch{useGameCenter.setState({status:'out'});return false;}finally{signing=null;}
 })();
}

/** The player's country for its leaderboard: their choice, else the phone's region; null = none. */
export function countryOf(choice:string|null,region:string|null):string|null{return choice===''?null:choice??region;}
export const useCountry=()=>countryOf(usePlay(s=>s.country),useGameCenter(s=>s.region));

/** Sends what Game Center should know: the week's XP and badges (sending those again is harmless) and ranked rounds it
 *  hasn't had yet, each once (see `pending`). Returns once the scores are in. */
export async function syncScores(now=Date.now()):Promise<void>{
 if(useGameCenter.getState().status!=='in')return;
 const p=usePlay.getState();if(!p.hydrated)return;
 const xp=weekXp(p,now),c=countryOf(p.country,useGameCenter.getState().region),jobs:Promise<unknown>[]=[];
 if(xp>0)jobs.push(GC.submit({score:xp,boards:[BOARD.week,...(c?[BOARD.country(c)]:[])]}));
 for(const m of ['rush','survival'] as const){
  const s=p.pending[m];if(!s)continue;
  usePlay.setState(q=>({pending:{...q.pending,[m]:undefined}}));
  jobs.push(GC.submit({score:s,boards:[BOARD[m]]}).catch(()=>usePlay.setState(q=>({pending:{...q.pending,[m]:Math.max(q.pending[m]??0,s)}}))));
 }
 if(p.badges.length)jobs.push(GC.award({ids:p.badges.map(achievementId)}));
 await Promise.allSettled(jobs);
}
export const loadBoard=(board:string,scope:'global'|'friends',count=50)=>GC.load({board,scope,count});

/** Apple's sheet for challenging friends; false if it can't be shown. */
export const challengeFriends=(mode:'rush'|'survival')=>GC.challenge?GC.challenge({id:challengeId(mode)}).then(()=>true,()=>false):Promise.resolve(false);
/** Once at launch: listens for the Games app's Play buttons, and signs in players who have done so before. New players are
 *  only asked when they open Play. */
export function initGameCenter(open:(what:'daily'|'rush'|'survival')=>void){
 if(useGameCenter.getState().status==='unavailable')return;
 void GC.addListener?.('activity',({id})=>{const w=id.replace(ACTIVITY,'');if(w==='daily'||w==='rush'||w==='survival')open(w);});
 const go=()=>{if(usePlay.getState().signedIn)void signIn();};
 if(usePlay.getState().hydrated)go();else{const stop=usePlay.subscribe(s=>{if(s.hydrated){stop();go();}});}
}

const photos=new Map<string,Promise<string|null>>();
export function photoOf(id:string):Promise<string|null>{
 let p=photos.get(id);if(!p){p=GC.photo({id}).then(r=>r.url,()=>null);photos.set(id,p);}return p;
}
