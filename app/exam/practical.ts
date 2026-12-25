import type {Findable} from '../study/game';
import {choicesFor, distinct, shuffle, type World} from '../play/engine';

// The practical exam: numbered pins on the body, one clock for the whole exam, no hints, and nothing is marked until it is
// handed in. Pure rules; run.ts runs an exam and the screens are in ExamRun.tsx and ExamResult.tsx.

export interface Station {id:string;choices:string[]}
/** What an exam is about: everything, one body region, or one of the student's sets. */
export type Scope='all'|`cat:${string}`|`set:${string}`;
export const SIZES=[10,20,40] as const;
/** Time per station, in one clock: a student can spend it where they like. */
export const STATION_MS=45_000;
/** A pin on a sliver couldn't be read. */
const MIN_PIN=400;
/** Fewer stations than this isn't an exam. */
export const MIN_STATIONS=5;

interface Area {id:string;items:readonly string[]}
/** The first area a structure belongs to. */
export const areaOf=(id:string,areas:readonly Area[])=>areas.find(a=>a.items.includes(id))?.id??null;

export const pinnable=(pool:readonly Findable[],w:World)=>distinct(pool.filter(f=>f.seen>=MIN_PIN),w);

/** Stations in random order, about three from each of a few areas: one question alone wouldn't show what is weak. */
export function makeExam(pool:readonly Findable[],areas:readonly Area[],n:number,w:World,random:()=>number=Math.random,options:readonly Findable[]=pool):Station[]{
 const by=new Map<string|null,Findable[]>();
 for(const f of pinnable(shuffle(pool,random),w)){const a=areaOf(f.id,areas);by.set(a,[...by.get(a)??[],f]);}
 const rest=shuffle([...by.values()],random),open=rest.splice(0,Math.ceil(n/3)),out:Station[]=[];
 // Structures without three believable wrong answers are passed over; an area that runs dry makes room for another.
 for(let i=0;open.length&&out.length<n;){
  if(i>=open.length)i=0;
  const f=open[i].pop();
  if(!f){const next=rest.pop();if(next)open[i]=next;else open.splice(i,1);continue;}
  const choices=choicesFor(f,options,w,random);if(choices){out.push({id:f.id,choices});i++;}
 }
 return shuffle(out,random);
}

export interface ExamResult {
 /** When it was handed in (ms). */
 at:number;scope:Scope;right:number;total:number;ms:number;
 /** Area (ready-made set) with the most to gain, null when nothing was missed. */
 weak:string|null;
 missed:string[];
}
export const percent=(r:{right:number;total:number})=>r.total?Math.round(r.right/r.total*100):0;

export interface AreaScore {id:string;right:number;total:number}
export function areaScores(stations:readonly Station[],picked:readonly (string|null)[],areas:readonly Area[]):AreaScore[]{
 const m=new Map<string,AreaScore>();
 stations.forEach((s,i)=>{const a=areaOf(s.id,areas);if(!a)return;const x=m.get(a)??{id:a,right:0,total:0};x.total++;if(picked[i]===s.id)x.right++;m.set(a,x);});
 // Weakest first; among equals, the one with more missed.
 return [...m.values()].sort((a,b)=>a.right/a.total-b.right/b.total||(b.total-b.right)-(a.total-a.right));
}
/** The weak area to name. One unlucky question says little, so an area with at least two is preferred. */
export function weakArea(scores:readonly AreaScore[]):string|null{
 const lost=scores.filter(s=>s.right<s.total);return (lost.find(s=>s.total>=2)??lost[0])?.id??null;
}

export function mark(stations:readonly Station[],picked:readonly (string|null)[],areas:readonly Area[],at:number,ms:number,scope:Scope):ExamResult{
 const missed=stations.filter((s,i)=>picked[i]!==s.id).map(s=>s.id);
 return {at,scope,right:stations.length-missed.length,total:stations.length,ms,weak:weakArea(areaScores(stations,picked,areas)),missed};
}
