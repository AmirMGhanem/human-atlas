import {level, rng, sideless, type Answer, type Findable, type Level, type Scene} from '../study/game';

// The game's rules, free of UI and storage: what a round is made of, how it scores, and how scores become stars,
// XP and levels. The store (../store.ts) runs a round; progress.ts remembers the results.

/** daily: the day's five · live: a room with friends (app/live), scored by the server · find: tap the named structure · name: pick the name of the lit one · rush: as many as
 *  possible in 90 seconds · survival: three hearts, and it gets harder. */
export type Mode='daily'|'live'|'find'|'name'|'rush'|'survival';
export const MODES=['find','name','rush','survival'] as const;
export type PlayMode=typeof MODES[number];
export type Kind='find'|'name';
export interface Question {id:string;kind:Kind;/** Answer options (concept ids, shuffled) of a 'name' question. */choices?:string[]}

export type Topic='all'|'muscles'|'bones'|'organs'|'vessels'|'nerves';
export const TOPICS:Topic[]=['all','muscles','bones','organs','vessels','nerves'];
const SCENES_OF:Record<Exclude<Topic,'all'>,Scene[]>={muscles:['muscles'],bones:['bones'],organs:['organs','heart'],vessels:['arteries','veins'],nerves:['nerves']};
export const inTopic=(topic:Topic,f:Findable)=>topic==='all'||SCENES_OF[topic].includes(f.scene);

/** What the player chose before starting. `set` plays one study set or ready-made set instead of a topic. */
export interface Setup {topic:Topic;/** Exactly these structures (weak spots). Never remembered as a mode's last setup. */ids?:string[];set?:{kind:'set'|'ready';id:string};level:'mixed'|Level;count:number;/** Seconds per question; 0 = no limit. */seconds:number;ask:'both'|Kind}
export const COUNTS=[5,10,20] as const;
export const SECONDS=[0,30,15] as const;
export const DEFAULT_SETUP:Setup={topic:'all',level:'easy',count:10,seconds:0,ask:'both'};
/** Rush and Survival scores are only comparable when everyone plays the same thing: every topic, both question types. */
export const ranked=(mode:Mode,s:Setup)=>(mode==='rush'||mode==='survival')&&s.topic==='all'&&!s.set&&!s.ids&&s.ask==='both';

export const RUSH_MS=90_000;
export const HEARTS=3;
/** Survival's clock per question. */
export const SURVIVAL_MS:Record<Kind,number>={find:25_000,name:12_000};
/** A live room's clock per question; the server has the same numbers and the last word. */
export const LIVE_MS:Record<Kind,number>={find:25_000,name:12_000};
export const limitOfLive=(kind:Kind)=>LIVE_MS[kind];
export const limitOf=(mode:Mode,kind:Kind,s:Setup|null)=>mode==='survival'?SURVIVAL_MS[kind]:mode==='find'||mode==='name'?(s?.seconds??0)*1000:0;

// ---------- making a round ----------
/** What the engine needs to know about structures without holding the atlas itself. */
export interface World {
 /** English name; decides sides and duplicates. */
 name:(id:string)=>string;
 /** Name on screen: two options must never read the same in the player's language. */
 label:(id:string)=>string;
 pos:(id:string)=>readonly [number,number,number];
 /** The same structure on the other side of the body, if there is one. */
 mirror:(id:string)=>string|undefined;
 /** Whether two structures share any piece: the whole deltoid is no wrong answer to one of its parts. */
 overlap:(a:string,b:string)=>boolean;
}
export function shuffle<T>(list:readonly T[],random:()=>number):T[]{
 const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;
}
/** One of each structure: left and right count as the same question. */
export function distinct(pool:readonly Findable[],w:World):Findable[]{
 const seen=new Set<string>();return pool.filter(f=>{const k=sideless(w.name(f.id));return !seen.has(k)&&!!seen.add(k);});
}
/** Structures a setup draws from. */
export const poolFor=(all:readonly Findable[],s:Pick<Setup,'topic'|'level'>)=>all.filter(f=>inTopic(s.topic,f)&&(s.level==='mixed'||level(f.seen)===s.level));

const sideOf=(name:string)=>/\bleft\b/i.test(name)?'left':/\bright\b/i.test(name)?'right':null;
const family=(s:Scene)=>s==='heart'?'organs':s==='veins'?'arteries':s;
/** Three believable wrong answers plus the right one, shuffled: neighbours of the same kind, on the same side so the
 *  side never gives it away. Null when there aren't enough. */
export function choicesFor(target:Findable,pool:readonly Findable[],w:World,random:()=>number):string[]|null{
 const side=sideOf(w.name(target.id)),p=w.pos(target.id);
 const used=new Set([sideless(w.name(target.id))]),labels=new Set([w.label(target.id)]);
 const near=pool.filter(f=>family(f.scene)===family(target.scene)).map(f=>{
  const s=sideOf(w.name(f.id)),id=side&&s&&s!==side?w.mirror(f.id)??f.id:f.id,q=w.pos(id);
  return {id,d:Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])};
 }).sort((a,b)=>a.d-b.d);
 const cands:string[]=[];
 for(const {id} of near){
  const k=sideless(w.name(id)),l=w.label(id);if(used.has(k)||labels.has(l)||w.overlap(id,target.id))continue;
  used.add(k);labels.add(l);cands.push(id);if(cands.length>=9)break;
 }
 if(cands.length<3)return null;
 return shuffle([target.id,...shuffle(cands,random).slice(0,3)],random);
}

/** Survival climbs: five easy, seven medium, then hard. Rush warms up with easy ones, then mixes. */
const ramp=(mode:Mode,i:number,random:()=>number):Level=>mode==='survival'?(i<5?'easy':i<12?'medium':'hard'):i<4?'easy':(['easy','medium','medium','hard'] as const)[Math.floor(random()*4)];
const LONG=120;

/** The questions of a round. Rush and Survival get more than anyone can answer, coming back to a structure only once the
 *  pool runs dry. */
export function makeRound(mode:PlayMode,s:Setup,all:readonly Findable[],w:World,random:()=>number=Math.random,options:readonly Findable[]=all):Question[]{
 const ask=(f:Findable,want:Kind):Question=>{
  if(want==='name'){const choices=choicesFor(f,options,w,random);if(choices)return {id:f.id,kind:'name',choices};}
  return {id:f.id,kind:'find'};
 };
 if(mode==='find'||mode==='name')return distinct(shuffle(poolFor(all,s),random),w).slice(0,s.count).map(f=>ask(f,mode));
 const base=distinct(shuffle(all.filter(f=>inTopic(s.topic,f)),random),w);
 if(!base.length)return [];
 const out:Question[]=[];let left:Findable[]=[];
 for(let i=0;i<LONG;i++){
  if(!left.length)left=base.filter(f=>f.id!==out.at(-1)?.id||base.length===1);
  const want=ramp(mode,i,random);
  // The wanted level, else the easiest left (a topic may have no easy structures at all).
  const at=left.findIndex(f=>level(f.seen)===want),k=at>=0?at:left.reduce((b,f,j)=>f.seen>left[b].seen?j:b,0);
  const [f]=left.splice(k,1);
  out.push(ask(f,s.ask==='both'?(i%2?'name':'find'):s.ask));
 }
 return out;
}

// ---------- scoring ----------
const BASE:Record<Level,number>={easy:100,medium:150,hard:200};
const TRY=[1,.6,.3];
/** Answering inside this time earns a speed bonus, up to half as much again. */
const PAR:Record<Kind,number>={find:20_000,name:10_000};
/** Consecutive first-try answers (this one included) multiply the points. */
export const multiplier=(combo:number)=>combo>=10?4:combo>=6?3:combo>=3?2:1;
export function points(q:{level:Level;kind:Kind;tries:number;ms:number;combo:number}):number{
 const base=BASE[q.level]*(q.kind==='name'?.7:1)*(TRY[q.tries-1]??TRY[2]);
 const fast=1+.5*Math.max(0,1-q.ms/PAR[q.kind]);
 return Math.round(base*fast/5)*5*multiplier(q.combo);
}
export const scoreOf=(answers:readonly Answer[])=>answers.reduce((n,a)=>n+(a.points??0),0);
/** First-try answers in a row at the end of the list (to resume a saved daily with its combo). */
export function comboOf(answers:readonly Answer[]){let n=0;for(let i=answers.length-1;i>=0&&answers[i].found&&answers[i].tries<=1;i--)n++;return n;}

/** 0–3 stars. Set rounds by accuracy; Rush and Survival by how many were found. */
export function stars(mode:Mode,answers:readonly Answer[],total:number):number{
 const right=answers.filter(a=>a.found).length;
 if(mode==='rush')return right>=18?3:right>=10?2:right>=5?1:0;
 if(mode==='survival')return right>=25?3:right>=12?2:right>=5?1:0;
 const acc=total?answers.reduce((n,a)=>n+(a.found?(a.tries<=1?1:.5):0),0)/total:0;
 return acc>=.9?3:acc>=.65?2:acc>=.35?1:0;
}

// ---------- XP and levels ----------
export const DAILY_BONUS=50;
/** Live rooms give up to 1,000 points a question, about four times as many as the other modes, for about the same XP. */
export const xpFor=(mode:Mode,score:number)=>mode==='live'?Math.ceil(score/40):Math.ceil(score/10)+(mode==='daily'?DAILY_BONUS:0);
/** Total XP at which a level begins: 0, 100, 300, 600, 1000… each level takes 100 more than the last. */
export const xpAt=(lv:number)=>50*lv*(lv-1);
export const levelOf=(xp:number)=>Math.floor((1+Math.sqrt(1+Math.max(0,xp)/12.5))/2);
export const RANKS=['curious','explorer','student','navigator','dissector','professor','legend'] as const;
export type Rank=typeof RANKS[number];
const RANK_AT=[1,3,6,10,15,20,30];
export const rankOf=(lv:number):Rank=>RANKS[RANK_AT.reduce((r,at,i)=>lv>=at?i:r,0)];

/** Weeks start on Monday 00:00 UTC everywhere, the moment the weekly leaderboard starts over. */
export const weekOf=(now:number)=>Math.floor((Math.floor(now/86_400_000)+3)/7);
export const weekEnds=(week:number)=>(week*7+4)*86_400_000;

// ---------- badges ----------
/** Each badge is also a Game Center achievement (points in app-store/gamecenter.py). */
export const BADGES=['first','daily','streak7','streak30','flawless','combo10','rush10','rush20','survive20','survive40','level10','level20','found100','found1000','organs'] as const;
export type Badge=typeof BADGES[number];
export interface Facts {rounds:number;dailies:number;streak:number;flawless:boolean;bestCombo:number;rushRight:number;survivalRight:number;level:number;right:number;organs:number}
export const ORGANS_TOTAL=5;
/** How far each badge is, 0–1; 1 = earned. */
export function badgeProgress(f:Facts):Record<Badge,number>{
 const p=(v:number,of:number)=>Math.min(1,v/of);
 return {first:p(f.rounds,1),daily:p(f.dailies,1),streak7:p(f.streak,7),streak30:p(f.streak,30),flawless:f.flawless?1:0,combo10:p(f.bestCombo,10),
  rush10:p(f.rushRight,10),rush20:p(f.rushRight,20),survive20:p(f.survivalRight,20),survive40:p(f.survivalRight,40),level10:p(f.level,10),level20:p(f.level,20),
  found100:p(f.right,100),found1000:p(f.right,1000),organs:p(f.organs,ORGANS_TOTAL)};
}
export {rng};
