import {useMemo} from 'react';
import {create} from 'zustand';
import {useAtlas} from '../store';
import {useStudy, type StudySet} from '../study/sets';
import type {ReadySet} from '../study/data';
import type {Answer} from '../study/game';
import {ownCopy} from '../study/plan';
import {today} from '../study/leitner';
import {usePlay} from '../play/progress';
import {DEFAULT_SETUP} from '../play/engine';
import {nameOf, startPlay} from '../play/start';
import {localeOf, type Language} from '../languages';
import type {Tint} from '../viewer';
import {areaState, keyOf, knowledge, outcome, weakest, type Known} from './knowledge';
import {examDay, makePlan, type PlanDay, type Task} from './planner';
import {useExam} from './store';

// The exam features' view of the app's data.

/** Remembers what a finished round showed about each structure. */
export const learnFrom=(answers:readonly Answer[])=>useExam.getState().learn(answers.map(a=>({key:keyOf(nameOf(a.id)),o:outcome(a)})));

const NOTHING:ReadonlyMap<string,Known>=new Map();
/** What the student knows, by structure name without its side. */
export function useKnown(on=true):ReadonlyMap<string,Known>{
 const know=useExam(s=>s.know),sets=useStudy(s=>s.sets),history=usePlay(s=>s.history),index=useAtlas(s=>s.index);
 return useMemo(()=>on&&index?knowledge({know,cards:sets.flatMap(s=>s.items),missedBefore:history.flatMap(p=>p.missed)},nameOf):NOTHING,[on,index,know,sets,history]);
}

/** Structures that can be asked about, by key: both sides of each. */
export function useByKey():ReadonlyMap<string,string[]>{
 const study=useAtlas(s=>s.study),index=useAtlas(s=>s.index);
 return useMemo(()=>{
  const m=new Map<string,string[]>();
  // Names come from the index, which can arrive after the study data.
  if(!index)return m;
  for(const f of study?.findable.values()??[]){const k=keyOf(nameOf(f.id));m.set(k,[...m.get(k)??[],f.id]);}
  return m;
 },[study,index]);
}

/** Colours for the body: every part of every structure there is something to say about. Weak wins where they overlap. */
export function useTint(known:ReadonlyMap<string,Known>,on=true):ReadonlyMap<number,Tint>|null{
 const index=useAtlas(s=>s.index),only=useMapOnly(s=>s.only),byKey=useByKey();
 return useMemo(()=>on&&index?tintOf(known,byKey,id=>index.concept(id)?.parts??[],only):null,[on,index,known,byKey,only]);
}
const RANK:Record<Known,number>={known:0,learning:1,weak:2};
export function tintOf(known:ReadonlyMap<string,Known>,byKey:ReadonlyMap<string,string[]>,partsOf:(id:string)=>readonly number[],only?:ReadonlySet<string>|null):Map<number,Tint>{
 const out=new Map<number,Tint>();
 for(const [k,l] of known){
  if(only&&!only.has(k))continue;
  for(const id of byKey.get(k)??[])for(const p of partsOf(id)){const old=out.get(p);if(!old||RANK[l]>RANK[old])out.set(p,l);}
 }
 return out;
}
/** Which structures the map shows (a filter, or the free three), null = all. */
export const useMapOnly=create<{only:ReadonlySet<string>|null}>()(()=>({only:null}));

export interface Spot {key:string;id:string}
/** Weak structures that can be shown and asked about, worst first. */
export function useWeakSpots(known:ReadonlyMap<string,Known>):Spot[]{
 const know=useExam(s=>s.know),byKey=useByKey();
 return useMemo(()=>weakest(known,know).flatMap(key=>{const id=byKey.get(key)?.[0];return id?[{key,id}]:[];}),[known,know,byKey]);
}

/** A round of exactly these structures: named from four choices. */
export function practise(ids:readonly string[]):boolean{
 return startPlay('name',{...DEFAULT_SETUP,ids:[...ids].slice(0,10),level:'mixed',count:10,ask:'name'});
}

/** Areas the exam is on. */
export function usePlanAreas():ReadySet[]{
 const study=useAtlas(s=>s.study),scope=useExam(s=>s.scope);
 return useMemo(()=>study?.sets.filter(s=>!scope.length||scope.includes(s.category))??[],[study,scope]);
}
/** The plan as it stands today; null without a coming exam. */
export function usePlan(known:ReadonlyMap<string,Known>):{days:PlanDay[];left:number}|null{
 const date=useExam(s=>s.date),areas=usePlanAreas(),day=today(),exam=examDay(date);
 return useMemo(()=>exam===null||exam<day||!areas.length?null:{left:exam-day,days:makePlan(day,exam,areas.map(a=>areaState(a,known,nameOf)))},[exam,day,areas,known]);
}

/** Whether a task of today's plan is done. */
export function taskDone(t:Task,x:{day:number;own:(set:string)=>StudySet|null;practised:number;exams:readonly {at:number}[]}):boolean{
 if(t.kind==='weak')return x.practised===x.day;
 if(t.kind==='exam')return x.exams.some(e=>today(new Date(e.at))===x.day);
 const items=x.own(t.set)?.items??[],seen=items.filter(i=>i.seen===x.day).length;
 return seen>0&&(seen>=Math.min(t.n,items.length)||!items.some(i=>!i.seen||i.due<=x.day));
}
export function useOwn(){
 const sets=useStudy(s=>s.sets),study=useAtlas(s=>s.study),index=useAtlas(s=>s.index);
 return useMemo(()=>(id:string)=>{const r=study?.sets.find(s=>s.id===id);return r&&index?ownCopy(r,sets,c=>!!index.concept(c)):null;},[sets,study,index]);
}

export const dayDate=(day:number)=>{const d=new Date(day*864e5);return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),12);};
export const dateText=(lang:Language,d:Date|number,o:Intl.DateTimeFormatOptions={day:'numeric',month:'long'})=>new Intl.DateTimeFormat(localeOf(lang),{...o,numberingSystem:'latn'} as Intl.DateTimeFormatOptions).format(d);
