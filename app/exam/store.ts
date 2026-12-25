import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';
import {today} from '../study/leitner';
import type {SetCategory} from '../study/data';
import {record, type Trace} from './knowledge';
import type {ExamResult} from './practical';
import {examDay, type Task} from './planner';

// The student's exam: its date, practice exams taken, what they know, today's part of the plan, and the counters of the
// free limits. Kept in native storage on the phone, like the study sets. It never leaves the device.

export const CATEGORIES:readonly SetCategory[]=['upper-limb','lower-limb','head-neck','trunk','organs','vessels-nerves'];
export const KEEP_EXAMS=60;

export interface Saved {
 know:Record<string,Trace>;
 /** Exams handed in, newest first. */
 exams:ExamResult[];
 /** Exam date, yyyy-mm-dd, '' = none. */
 date:string;
 /** What the exam is on; empty = the whole body. */
 scope:SetCategory[];
 /** The question about an exam was answered or put away. */
 asked:boolean;
 /** First day of the plan (the free days count from here). */
 planStart:number|null;
 /** Today's part of the plan, fixed for the day so finishing something doesn't move the goal. */
 todays:{day:number;of:string;tasks:Task[]}|null;
 /** Day weak spots were last practised. */
 practised:number;
 /** Day the Pro offer was last closed. */
 offerClosed:number|null;
 /** Play-together rooms created today that really started. */
 rooms:{day:number;codes:string[]};
 /** Wants to be told before a free trial ends. */
 trialReminder:boolean;
}
interface ExamState extends Saved {
 hydrated:boolean;
 learn:(answers:readonly {key:string;o:string}[],day?:number)=>void;
 handIn:(r:ExamResult)=>void;
 setExam:(date:string,scope:SetCategory[],day?:number)=>void;
 set:(p:Partial<Saved>)=>void;
 /** Counts a room once, when its first game starts. "Play again" in the same room adds nothing. */
 roomStarted:(code:string,day?:number)=>void;
}
export const EMPTY:Saved={know:{},exams:[],date:'',scope:[],asked:false,planStart:null,todays:null,practised:0,offerClosed:null,rooms:{day:0,codes:[]},trialReminder:false};

export const useExam=create<ExamState>()(persist((set,get)=>({
 ...EMPTY,hydrated:false,
 learn:(answers,day=today())=>get().hydrated&&set(s=>({know:record(s.know,answers,day)})),
 handIn:r=>set(s=>({exams:[r,...s.exams].slice(0,KEEP_EXAMS)})),
 setExam:(date,scope,day=today())=>set(s=>{
  const old=examDay(s.date),next=examDay(date);
  // A new plan starts with a first exam date, or once the last exam is over; moving the date keeps the one there is.
  const fresh=next!==null&&(s.planStart===null||old!==null&&old<day);
  return {date:next===null?'':date,scope:CATEGORIES.filter(c=>scope.includes(c)),asked:true,planStart:fresh?day:s.planStart,todays:null};
 }),
 set:p=>set(p),
 roomStarted:(code,day=today())=>set(s=>{const codes=s.rooms.day===day?s.rooms.codes:[];return codes.includes(code)?s:{rooms:{day,codes:[...codes,code]}};}),
}),{
 name:'body-explorer.exam',version:1,
 storage:createJSONStorage(()=>({
  getItem:async k=>(await Preferences.get({key:k})).value,
  setItem:async(k,value)=>{await Preferences.set({key:k,value});},
  removeItem:async k=>{await Preferences.remove({key:k});},
 })),
 partialize:s=>Object.fromEntries((Object.keys(EMPTY) as (keyof Saved)[]).map(k=>[k,s[k]])) as unknown as ExamState,
 merge:(saved,cur)=>({...cur,...repair(saved)}),
 onRehydrateStorage:()=>()=>useExam.setState({hydrated:true}),
}));

const int=(v:unknown,d=0)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.round(v)):d;
const strings=(v:unknown)=>Array.isArray(v)?v.filter((x):x is string=>typeof x==='string'):[];
/** Anything malformed falls back to its default instead of breaking the app. */
export function repair(saved:unknown):Saved{
 const r=(saved&&typeof saved==='object'?saved:{}) as Record<string,unknown>,obj=(v:unknown)=>(v&&typeof v==='object'?v:{}) as Record<string,unknown>;
 const know:Saved['know']={};
 for(const [k,v] of Object.entries(obj(r.know))){const h=obj(v).h;if(typeof h==='string'&&/^[01h]{1,5}$/.test(h))know[k]={h,d:int(obj(v).d)};}
 const exams=(Array.isArray(r.exams)?r.exams:[]).map(obj).filter(e=>int(e.at)&&int(e.total)).map((e):ExamResult=>({at:int(e.at),scope:(typeof e.scope==='string'?e.scope:'all') as ExamResult['scope'],
  right:Math.min(int(e.right),int(e.total)),total:int(e.total),ms:int(e.ms),weak:typeof e.weak==='string'?e.weak:null,missed:strings(e.missed)})).slice(0,KEEP_EXAMS);
 const t=obj(r.todays),tasks=(Array.isArray(t.tasks)?t.tasks:[]).map(obj).flatMap((x):Task[]=>x.kind==='weak'||x.kind==='exam'?[{kind:x.kind}]:x.kind==='learn'&&typeof x.set==='string'?[{kind:'learn',set:x.set,n:int(x.n,1)}]:[]);
 return {know,exams,date:typeof r.date==='string'&&examDay(r.date)!==null?r.date:'',scope:CATEGORIES.filter(c=>strings(r.scope).includes(c)),asked:r.asked===true,
  planStart:typeof r.planStart==='number'?int(r.planStart):null,todays:tasks.length?{day:int(t.day),of:String(t.of??''),tasks}:null,practised:int(r.practised),
  offerClosed:typeof r.offerClosed==='number'?int(r.offerClosed):null,rooms:{day:int(obj(r.rooms).day),codes:strings(obj(r.rooms).codes)},trialReminder:r.trialReminder===true};
}
