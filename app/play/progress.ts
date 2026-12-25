import {create} from 'zustand';
import {createJSONStorage, persist, type StateStorage} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';
import {BADGES, badgeProgress, DEFAULT_SETUP, levelOf, MODES, ranked, stars, TOPICS, weekOf, xpFor, type Badge, type Facts, type Mode, type PlayMode, type Setup, type Topic} from './engine';
import type {Answer} from '../study/game';
import {today} from '../study/leitner';
import {streakOf} from '../study/streak';
import {useStudy} from '../study/sets';
import {useRooms} from '../rooms/progress';

// The player's game progress, in native storage like the study sets: XP, this week's XP, bests, badges and the last
// setup of each mode. It never leaves the device, except scores the player sends to Game Center by signing in.

/** A finished round, for the history. */
export interface Past {at:number;mode:Mode;score:number;right:number;total:number;stars:number;/** What it was about; 'set' = a study set. */topic:Topic|'set';missed:string[]}
export const KEEP_ROUNDS=100;

interface Saved {
 xp:number;week:{week:number;xp:number};
 best:Partial<Record<Mode,number>>;
 /** Best scores of rounds that count for the leaderboards. */
 rankedBest:Partial<Record<'rush'|'survival',number>>;
 /** Best ranked score Game Center hasn't received yet. Each score sent uses up a try in a friends' challenge, so a round is
  *  sent once and never again. */
 pending:Partial<Record<'rush'|'survival',number>>;
 /** Has signed in to Game Center before: then it's done at launch, so the Games app can open a round. */
 signedIn:boolean;
 bestCombo:number;rushRight:number;survivalRight:number;rounds:number;right:number;flawless:boolean;
 badges:Badge[];
 /** Finished rounds, newest first. */
 history:Past[];
 setups:Partial<Record<PlayMode,Setup>>;
 sound:boolean;
 /** Country for the country leaderboard (ISO code), null = follow the phone's region, '' = none. */
 country:string|null;
}
export interface Outcome {score:number;xp:number;before:number;after:number;stars:number;/** Previous best of this mode, null the first time. */previous:number|null;isBest:boolean;badges:Badge[];ranked:boolean}
interface PlayState extends Saved {
 hydrated:boolean;
 /** Books a finished round and says what it earned. */
 finish:(r:{mode:Mode;setup:Setup|null;answers:readonly Answer[];total:number;score:number;bestCombo:number;complete:boolean;/** Extra XP, for winning a live room. */bonus?:number},now?:number)=>Outcome;
 /** Badges earned elsewhere (organ rooms, streaks): returns the new ones. */
 checkBadges:()=>Badge[];
 setSetup:(mode:PlayMode,s:Setup)=>void;
 setSound:(on:boolean)=>void;
 setCountry:(c:string|null)=>void;
}
const EMPTY:Saved={xp:0,week:{week:0,xp:0},best:{},rankedBest:{},pending:{},bestCombo:0,rushRight:0,survivalRight:0,rounds:0,right:0,flawless:false,badges:[],history:[],setups:{},sound:true,country:null,signedIn:false};

export function factsOf(s:Saved):Facts{
 const st=useStudy.getState(),rooms=useRooms.getState().rooms;
 return {rounds:s.rounds,dailies:st.dailyLog.length,streak:streakOf(st.activity),flawless:s.flawless,bestCombo:s.bestCombo,rushRight:s.rushRight,survivalRight:s.survivalRight,
  level:levelOf(s.xp),right:s.right,organs:Object.values(rooms).filter(r=>(r?.best??null)!==null).length};
}
const earned=(s:Saved)=>{const p=badgeProgress(factsOf(s));return BADGES.filter(b=>p[b]>=1&&!s.badges.includes(b));};
/** XP earned in the current week. */
export const weekXp=(s:Pick<Saved,'week'>,now=Date.now())=>s.week.week===weekOf(now)?s.week.xp:0;

const storage:StateStorage={
 getItem:async k=>(await Preferences.get({key:k})).value,
 setItem:async(k,value)=>{await Preferences.set({key:k,value});},
 removeItem:async k=>{await Preferences.remove({key:k});},
};

export const usePlay=create<PlayState>()(persist((set,get)=>({
 ...EMPTY,hydrated:false,
 finish:(r,now=Date.now())=>{
  const s=get(),right=r.answers.filter(a=>a.found).length,xp=right||r.complete?xpFor(r.mode,r.score)+(r.bonus??0):0,counts=ranked(r.mode,r.setup??DEFAULT_SETUP);
  const previous=s.best[r.mode]??null,week=weekOf(now),m=r.mode as 'rush'|'survival';
  const next:Saved={...s,xp:s.xp+xp,week:{week,xp:weekXp(s,now)+xp},
   best:{...s.best,[r.mode]:Math.max(previous??0,r.score)},
   rankedBest:counts?{...s.rankedBest,[m]:Math.max(s.rankedBest[m]??0,r.score)}:s.rankedBest,
   pending:counts&&r.score>0?{...s.pending,[m]:Math.max(s.pending[m]??0,r.score)}:s.pending,
   bestCombo:Math.max(s.bestCombo,r.bestCombo),rounds:s.rounds+1,right:s.right+right,
   rushRight:r.mode==='rush'?Math.max(s.rushRight,right):s.rushRight,survivalRight:r.mode==='survival'?Math.max(s.survivalRight,right):s.survivalRight,
   flawless:s.flawless||((r.mode==='find'||r.mode==='name')&&r.complete&&r.total>=10&&r.answers.every(a=>a.found&&a.tries<=1))};
  if(r.answers.length)next.history=[{at:now,mode:r.mode,score:r.score,right,total:r.answers.length,stars:stars(r.mode,r.answers,r.total),topic:r.setup?.set||r.setup?.ids?'set' as const:r.setup?.topic??'all',
   missed:[...new Set(r.answers.filter(a=>!a.found).map(a=>a.id))].slice(0,20)},...s.history].slice(0,KEEP_ROUNDS);
  const badges=earned(next);next.badges=[...s.badges,...badges];
  set(next);
  return {score:r.score,xp,before:s.xp,after:next.xp,stars:stars(r.mode,r.answers,r.total),previous,isBest:r.score>0&&r.score>(previous??0),badges,ranked:counts};
 },
 checkBadges:()=>{const b=earned(get());if(b.length)set(s=>({badges:[...s.badges,...b]}));return b;},
 setSetup:(mode,s)=>set(st=>({setups:{...st.setups,[mode]:s}})),
 setSound:sound=>set({sound}),
 setCountry:country=>set({country}),
}),{
 name:'body-explorer.play',version:1,storage:createJSONStorage(()=>storage),
 partialize:s=>Object.fromEntries((Object.keys(EMPTY) as (keyof Saved)[]).map(k=>[k,s[k]])) as unknown as PlayState,
 merge:(saved,cur)=>({...cur,...repairPlay(saved)}),
 onRehydrateStorage:()=>()=>usePlay.setState({hydrated:true}),
}));

const n0=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:0;
/** Anything malformed in storage falls back to its default instead of breaking the game. */
export function repairPlay(saved:unknown):Saved{
 const r=(saved??{}) as Record<string,unknown>,obj=(v:unknown)=>(v&&typeof v==='object'?v:{}) as Record<string,unknown>;
 const nums=<K extends string>(v:unknown,keys:readonly K[])=>Object.fromEntries(keys.filter(k=>n0(obj(v)[k])).map(k=>[k,n0(obj(v)[k])])) as Partial<Record<K,number>>;
 const setups:Saved['setups']={};
 for(const m of MODES){const s=obj(r.setups)[m];if(s)setups[m]=repairSetup(s);}
 return {xp:n0(r.xp),week:{week:n0(obj(r.week).week),xp:n0(obj(r.week).xp)},best:nums(r.best,['daily','live',...MODES] as const),rankedBest:nums(r.rankedBest,['rush','survival'] as const),pending:nums(r.pending,['rush','survival'] as const),
  bestCombo:n0(r.bestCombo),rushRight:n0(r.rushRight),survivalRight:n0(r.survivalRight),rounds:n0(r.rounds),right:n0(r.right),flawless:r.flawless===true,
  badges:Array.isArray(r.badges)?BADGES.filter(b=>(r.badges as unknown[]).includes(b)):[],history:Array.isArray(r.history)?r.history.map(repairPast).filter((x):x is Past=>!!x).slice(0,KEEP_ROUNDS):[],setups,sound:r.sound!==false,signedIn:r.signedIn===true,country:typeof r.country==='string'?r.country:null};
}
function repairPast(v:unknown):Past|null{
 const p=(v??{}) as Partial<Past>;
 if(!n0(p.at)||!(p.mode==='daily'||p.mode==='live'||MODES.includes(p.mode as PlayMode)))return null;
 return {at:n0(p.at),mode:p.mode!,score:n0(p.score),right:n0(p.right),total:n0(p.total),stars:Math.min(3,n0(p.stars)),topic:p.topic==='set'||TOPICS.includes(p.topic as Topic)?p.topic!:'all',
  missed:Array.isArray(p.missed)?p.missed.filter(x=>typeof x==='string'):[]};
}
/** Everything played, newest first. Daily challenges from before the history existed come from the study log (no score). */
export function pastRounds(history:readonly Past[],dailyLog:readonly {day:number;found:number;total:number}[]):(Past|Omit<Past,'score'>)[]{
 const have=new Set(history.filter(p=>p.mode==='daily').map(p=>today(new Date(p.at))));
 const noon=(day:number)=>{const d=new Date(day*864e5);return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),12).getTime();};
 const old=dailyLog.filter(l=>!have.has(l.day)).map(l=>({at:noon(l.day),mode:'daily' as const,right:l.found,total:l.total,stars:l.total?Math.floor(l.found/l.total*3):0,topic:'all' as const,missed:[]}));
 return [...history,...old].sort((a,b)=>b.at-a.at);
}
export function repairSetup(v:unknown):Setup{
 const s=(v??{}) as Partial<Setup>,d=DEFAULT_SETUP;
 const set=s.set&&(s.set.kind==='set'||s.set.kind==='ready')&&typeof s.set.id==='string'?{kind:s.set.kind,id:s.set.id}:undefined;
 return {topic:TOPICS.includes(s.topic!)?s.topic!:d.topic,...(set?{set}:{}),level:(['mixed','easy','medium','hard'] as const).find(l=>l===s.level)??d.level,
  count:n0(s.count)?Math.min(20,s.count!):d.count,seconds:n0(s.seconds),ask:(['both','find','name'] as const).find(a=>a===s.ask)??d.ask};
}
