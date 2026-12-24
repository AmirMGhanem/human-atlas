import {create} from 'zustand';
import {createJSONStorage, persist, type StateStorage} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';
import {grade as gradeState, NEW_STATE, today, type Grade, type ReviewState} from './leitner';
import {MAX_ITEMS, MAX_NAME, MAX_NOTE, type SharedSet} from './share';
import type {Answer} from './game';

// Study sets are the student's own work, so they live in native storage (UserDefaults on iOS, via Capacitor Preferences)
// rather than the WebView's localStorage, which iOS may clear under storage pressure. Every write goes to a backup key
// first; a main copy that fails to parse falls back to the backup.

export interface StudyItem extends ReviewState {concept:string;note:string;added:number}
export interface StudySet {id:string;name:string;/** ISO date (yyyy-mm-dd) of the exam, if set. */exam:string;items:StudyItem[];created:number;updated:number}
export const MAX_SETS=100;
/** Today's daily challenge as far as it got (resumable), and finished days' results for the streak and stats. */
/** Today's round so far; `tries` = wrong taps on the current question, so closing the app doesn't give fresh tries. */
export interface DailyRecord {day:number;answers:Answer[];tries?:number}
const KEEP_DAYS=400;

interface StudyState {
 sets:StudySet[];
 /** Last set something was added to: the default in the add-to-set picker. */
 lastSetId:string|null;
 hydrated:boolean;
 createSet:(name:string)=>string;
 renameSet:(id:string,name:string)=>void;
 setExam:(id:string,exam:string)=>void;
 /** Removes a set and returns it with its position, for undo. */
 deleteSet:(id:string)=>{set:StudySet;at:number}|null;
 restoreSet:(set:StudySet,at:number)=>void;
 addItem:(setId:string,concept:string)=>boolean;
 removeItem:(setId:string,concept:string)=>void;
 moveItem:(setId:string,from:number,to:number)=>void;
 setNote:(setId:string,concept:string,note:string)=>void;
 grade:(setId:string,concept:string,g:Grade)=>void;
 resetProgress:(setId:string)=>void;
 importSet:(shared:SharedSet)=>string;
 /** The daily round in progress or finished today (older days are only kept as results). */
 daily:DailyRecord|null;
 /** Finished daily rounds: day → found count and time. */
 dailyLog:{day:number;found:number;total:number;ms:number}[];
 saveDaily:(rec:DailyRecord,total:number)=>void;
 /** Days (local day numbers) with any study: a review, a game round or the daily challenge. Newest last. */
 activity:number[];
 markActive:(day?:number)=>void;
 /** Practice rounds started today (free users get a few a day; see entitlements.ts). */
 practice:{day:number;count:number};
 notePractice:(day?:number)=>void;
 /** When the app last asked for an App Store rating (day numbers), so it never asks too often. */
 ratingAsked:number[];
 noteRatingAsked:(day:number)=>void;
 /** First day the study features were used, for "not in the first days" rules. */
 firstDay:number|null;
}

const KEY='body-explorer.study',BACKUP=KEY+'.backup';
/** Exported for tests. */
export const nativeStorage:StateStorage={
 getItem:async name=>{
  const main=(await Preferences.get({key:name})).value;
  if(main){try{JSON.parse(main);return main;}catch{/* corrupt: fall back to the backup */}}
  return (await Preferences.get({key:BACKUP})).value;
 },
 setItem:async(name,value)=>{await Preferences.set({key:BACKUP,value});await Preferences.set({key:name,value});},
 removeItem:async name=>{await Preferences.remove({key:name});await Preferences.remove({key:BACKUP});},
};

const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const cleanName=(name:string)=>name.trim().replace(/\s+/g,' ').slice(0,MAX_NAME);
const newItem=(concept:string,note=''):StudyItem=>({concept,note:note.slice(0,MAX_NOTE),added:Date.now(),...NEW_STATE});

export const useStudy=create<StudyState>()(persist((set,get)=>{
 const update=(id:string,fn:(s:StudySet)=>StudySet)=>set(st=>({sets:st.sets.map(s=>s.id===id?{...fn(s),updated:Date.now()}:s)}));
 return {
  sets:[],lastSetId:null,hydrated:false,daily:null,dailyLog:[],activity:[],ratingAsked:[],firstDay:null,practice:{day:0,count:0},
  notePractice:(day=today())=>get().hydrated&&set(st=>({practice:{day,count:(st.practice.day===day?st.practice.count:0)+1}})),
  // Writes wait for hydration: persist would otherwise save the empty defaults over the stored sets.
  saveDaily:(rec,total)=>get().hydrated&&set(st=>{
   const done=rec.answers.length>=total;
   const log=done&&!st.dailyLog.some(l=>l.day===rec.day)
    ?[...st.dailyLog,{day:rec.day,found:rec.answers.filter(a=>a.found).length,total,ms:rec.answers.reduce((n,a)=>n+a.ms,0)}].slice(-KEEP_DAYS):st.dailyLog;
   return {daily:{day:rec.day,answers:rec.answers.slice(0,total),tries:done?0:Math.max(0,rec.tries??0)},dailyLog:log};
  }),
  markActive:(day=today())=>get().hydrated&&set(st=>st.activity.at(-1)===day?{}:{activity:[...st.activity.filter(d=>d!==day),day].sort((a,b)=>a-b).slice(-KEEP_DAYS),firstDay:st.firstDay??day}),
  noteRatingAsked:day=>set(st=>({ratingAsked:[...st.ratingAsked,day].slice(-10)})),
  createSet:name=>{
   const id=newId(),now=Date.now();
   set(st=>({sets:[{id,name:cleanName(name)||'Study set',exam:'',items:[],created:now,updated:now},...st.sets].slice(0,MAX_SETS),lastSetId:id}));
   return id;
  },
  renameSet:(id,name)=>{const n=cleanName(name);if(n)update(id,s=>({...s,name:n}));},
  setExam:(id,exam)=>update(id,s=>({...s,exam:/^\d{4}-\d{2}-\d{2}$/.test(exam)?exam:''})),
  deleteSet:id=>{
   const at=get().sets.findIndex(s=>s.id===id);if(at<0)return null;
   const removed=get().sets[at];
   set(st=>({sets:st.sets.filter(s=>s.id!==id),lastSetId:st.lastSetId===id?null:st.lastSetId}));
   return {set:removed,at};
  },
  restoreSet:(s,at)=>set(st=>{if(st.sets.some(x=>x.id===s.id))return st;const sets=[...st.sets];sets.splice(Math.min(at,sets.length),0,s);return {sets};}),
  addItem:(setId,concept)=>{
   const s=get().sets.find(x=>x.id===setId);
   if(!s||s.items.some(i=>i.concept===concept)||s.items.length>=MAX_ITEMS){if(s)set({lastSetId:setId});return false;}
   update(setId,x=>({...x,items:[...x.items,newItem(concept)]}));set({lastSetId:setId});return true;
  },
  removeItem:(setId,concept)=>update(setId,s=>({...s,items:s.items.filter(i=>i.concept!==concept)})),
  moveItem:(setId,from,to)=>update(setId,s=>{
   if(from<0||from>=s.items.length||to<0||to>=s.items.length||from===to)return s;
   const items=[...s.items];const [it]=items.splice(from,1);items.splice(to,0,it);return {...s,items};
  }),
  setNote:(setId,concept,note)=>update(setId,s=>({...s,items:s.items.map(i=>i.concept===concept?{...i,note:note.slice(0,MAX_NOTE)}:i)})),
  grade:(setId,concept,g)=>{const day=today();update(setId,s=>({...s,items:s.items.map(i=>i.concept===concept?{...i,...gradeState(i,g,day)}:i)}));get().markActive(day);},
  resetProgress:setId=>update(setId,s=>({...s,items:s.items.map(i=>({...i,...NEW_STATE}))})),
  importSet:shared=>{
   const id=get().createSet(shared.name);
   update(id,s=>({...s,items:shared.items.slice(0,MAX_ITEMS).map(x=>newItem(x.concept,x.note))}));
   return id;
  },
 };
},{
 name:KEY,version:1,storage:createJSONStorage(()=>nativeStorage),
 partialize:s=>({sets:s.sets,lastSetId:s.lastSetId,daily:s.daily,dailyLog:s.dailyLog,activity:s.activity,ratingAsked:s.ratingAsked,firstDay:s.firstDay,practice:s.practice}),
 // Version 1 is the first stored shape; later versions add their upgrade steps here.
 migrate:(saved,version)=>migrateStudy(saved,version) as never,
 // Repair on every load too, not only on version changes: a half-written or hand-edited store must never crash the app.
 merge:(saved,current)=>({...current,...migrateStudy(saved,1)}),
 onRehydrateStorage:()=>()=>useStudy.setState({hydrated:true}),
}));

/** Upgrades stored data from any earlier version and repairs anything malformed rather than failing to load. */
export function migrateStudy(saved:unknown,version:number):Pick<StudyState,'sets'|'lastSetId'|'daily'|'dailyLog'|'activity'|'ratingAsked'|'firstDay'|'practice'>{
 void version;
 const raw=(saved??{}) as Record<string,unknown>;
 const sets=Array.isArray(raw.sets)?raw.sets.filter(isSet).map(repairSet):[];
 const days=(v:unknown)=>Array.isArray(v)?[...new Set(v.filter((d):d is number=>Number.isInteger(d)))].sort((a,b)=>a-b).slice(-KEEP_DAYS):[];
 const answer=(a:unknown):a is Answer=>!!a&&typeof (a as Answer).id==='string'&&typeof (a as Answer).found==='boolean';
 const d=raw.daily as DailyRecord|undefined;
 const daily=d&&Number.isInteger(d.day)&&Array.isArray(d.answers)?{day:d.day,answers:d.answers.filter(answer).map(a=>({id:a.id,found:a.found,tries:num(a.tries,1),ms:Math.max(0,num(a.ms)),...(num(a.points)>0?{points:num(a.points)}:{})})),tries:Math.max(0,num(d.tries))}:null;
 const dailyLog=Array.isArray(raw.dailyLog)?(raw.dailyLog as StudyState['dailyLog']).filter(l=>l&&Number.isInteger(l.day)).map(l=>({day:l.day,found:num(l.found),total:num(l.total,5),ms:num(l.ms)})).slice(-KEEP_DAYS):[];
 return {sets,lastSetId:typeof raw.lastSetId==='string'?raw.lastSetId:null,daily,dailyLog,activity:days(raw.activity),ratingAsked:days(raw.ratingAsked),firstDay:Number.isInteger(raw.firstDay)?raw.firstDay as number:null,practice:practiceOf(raw.practice)};
}
const isSet=(s:unknown):s is StudySet=>!!s&&typeof (s as StudySet).id==='string'&&Array.isArray((s as StudySet).items);
const practiceOf=(v:unknown)=>{const p=v as {day?:unknown;count?:unknown}|null;return p&&Number.isInteger(p.day)&&Number.isInteger(p.count)?{day:p.day as number,count:Math.max(0,p.count as number)}:{day:0,count:0};};
const num=(v:unknown,d=0)=>typeof v==='number'&&Number.isFinite(v)?v:d;
function repairSet(s:StudySet):StudySet{
 const seen=new Set<string>();
 const items=s.items.filter(i=>i&&typeof i.concept==='string'&&!seen.has(i.concept)&&seen.add(i.concept)).map(i=>({
  concept:i.concept,note:typeof i.note==='string'?i.note:'',added:num(i.added),box:Math.max(0,Math.min(4,num(i.box))),due:num(i.due),seen:num(i.seen),
 }));
 return {id:s.id,name:typeof s.name==='string'&&s.name.trim()?s.name:'Study set',exam:typeof s.exam==='string'?s.exam:'',items,created:num(s.created),updated:num(s.updated)};
}
