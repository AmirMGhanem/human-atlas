import {create} from 'zustand';
import {createJSONStorage, persist, type StateStorage} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';
import {grade as gradeState, NEW_STATE, today, type Grade, type ReviewState} from './leitner';
import {MAX_ITEMS, MAX_NAME, MAX_NOTE, type SharedSet} from './share';

// Study sets are the student's own work, so they live in native storage (UserDefaults on iOS, via Capacitor Preferences)
// rather than the WebView's localStorage, which iOS may clear under storage pressure. Every write goes to a backup key
// first; a main copy that fails to parse falls back to the backup.

export interface StudyItem extends ReviewState {concept:string;note:string;added:number}
export interface StudySet {id:string;name:string;/** ISO date (yyyy-mm-dd) of the exam, if set. */exam:string;items:StudyItem[];created:number;updated:number}
export const MAX_SETS=100;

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
  sets:[],lastSetId:null,hydrated:false,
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
  grade:(setId,concept,g)=>{const day=today();update(setId,s=>({...s,items:s.items.map(i=>i.concept===concept?{...i,...gradeState(i,g,day)}:i)}));},
  resetProgress:setId=>update(setId,s=>({...s,items:s.items.map(i=>({...i,...NEW_STATE}))})),
  importSet:shared=>{
   const id=get().createSet(shared.name);
   update(id,s=>({...s,items:shared.items.slice(0,MAX_ITEMS).map(x=>newItem(x.concept,x.note))}));
   return id;
  },
 };
},{
 name:KEY,version:1,storage:createJSONStorage(()=>nativeStorage),
 partialize:s=>({sets:s.sets,lastSetId:s.lastSetId}),
 // Version 1 is the first stored shape; later versions add their upgrade steps here.
 migrate:(saved,version)=>migrateStudy(saved,version) as never,
 // Repair on every load too, not only on version changes: a half-written or hand-edited store must never crash the app.
 merge:(saved,current)=>({...current,...migrateStudy(saved,1)}),
 onRehydrateStorage:()=>()=>useStudy.setState({hydrated:true}),
}));

/** Upgrades stored data from any earlier version and repairs anything malformed rather than failing to load. */
export function migrateStudy(saved:unknown,version:number):{sets:StudySet[];lastSetId:string|null}{
 void version;
 const raw=(saved??{}) as {sets?:unknown;lastSetId?:unknown};
 const sets=Array.isArray(raw.sets)?raw.sets.filter(isSet).map(repairSet):[];
 return {sets,lastSetId:typeof raw.lastSetId==='string'?raw.lastSetId:null};
}
const isSet=(s:unknown):s is StudySet=>!!s&&typeof (s as StudySet).id==='string'&&Array.isArray((s as StudySet).items);
const num=(v:unknown,d=0)=>typeof v==='number'&&Number.isFinite(v)?v:d;
function repairSet(s:StudySet):StudySet{
 const seen=new Set<string>();
 const items=s.items.filter(i=>i&&typeof i.concept==='string'&&!seen.has(i.concept)&&seen.add(i.concept)).map(i=>({
  concept:i.concept,note:typeof i.note==='string'?i.note:'',added:num(i.added),box:Math.max(0,Math.min(4,num(i.box))),due:num(i.due),seen:num(i.seen),
 }));
 return {id:s.id,name:typeof s.name==='string'&&s.name.trim()?s.name:'Study set',exam:typeof s.exam==='string'?s.exam:'',items,created:num(s.created),updated:num(s.updated)};
}
