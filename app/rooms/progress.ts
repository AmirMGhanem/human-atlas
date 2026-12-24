import {create} from 'zustand';
import {createJSONStorage, persist, type StateStorage} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';

// What the player has done in the organ rooms, in native storage like the study sets.
interface RoomsState {
 heart:{/** Deepest level reached, 0–6. */deepest:number;/** Best quiz result, first-time-right answers; null = not finished yet. */best:number|null};
 noteDepth:(level:number)=>void;
 noteQuiz:(right:number)=>void;
}
const storage:StateStorage={
 getItem:async k=>(await Preferences.get({key:k})).value,
 setItem:async(k,value)=>{await Preferences.set({key:k,value});},
 removeItem:async k=>{await Preferences.remove({key:k});},
};
export const useRooms=create<RoomsState>()(persist(set=>({
 heart:{deepest:0,best:null},
 noteDepth:level=>set(s=>level>s.heart.deepest?{heart:{...s.heart,deepest:level}}:s),
 noteQuiz:right=>set(s=>({heart:{...s.heart,best:Math.max(s.heart.best??0,right)}})),
}),{
 name:'body-explorer.rooms',version:1,storage:createJSONStorage(()=>storage),
 partialize:s=>({heart:s.heart}) as RoomsState,
 // Merged rather than replaced, so something done before the stored copy arrives isn't lost.
 merge:(saved,cur)=>{
  const h=(saved as {heart?:{deepest?:unknown;best?:unknown}}|undefined)?.heart,num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null;
  const best=[num(h?.best),cur.heart.best].filter((v):v is number=>v!==null);
  return {...cur,heart:{deepest:Math.max(num(h?.deepest)??0,cur.heart.deepest),best:best.length?Math.max(...best):null}};
 },
}));
