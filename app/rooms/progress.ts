import {create} from 'zustand';
import {createJSONStorage, persist, type StateStorage} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';
import {ROOMS, type RoomId} from './registry';

// What the player has done in the organ rooms, in native storage like the study sets.
export interface RoomProgress {/** Levels reached, 1-based; 0 = never opened. */reached:number;/** Best quiz result, first-time-right answers; null = not finished yet. */best:number|null}
interface RoomsState {
 rooms:Partial<Record<RoomId,RoomProgress>>;
 noteLevel:(room:RoomId,level:number)=>void;
 noteQuiz:(room:RoomId,right:number)=>void;
}
export const NO_PROGRESS:RoomProgress={reached:0,best:null};
const storage:StateStorage={
 getItem:async k=>(await Preferences.get({key:k})).value,
 setItem:async(k,value)=>{await Preferences.set({key:k,value});},
 removeItem:async k=>{await Preferences.remove({key:k});},
};
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null;
export const useRooms=create<RoomsState>()(persist(set=>({
 rooms:{},
 noteLevel:(room,level)=>set(s=>{const r=s.rooms[room]??NO_PROGRESS;return level+1>r.reached?{rooms:{...s.rooms,[room]:{...r,reached:level+1}}}:s;}),
 noteQuiz:(room,right)=>set(s=>{const r=s.rooms[room]??NO_PROGRESS;return {rooms:{...s.rooms,[room]:{...r,best:Math.max(r.best??0,right)}}};}),
}),{
 name:'body-explorer.rooms',version:1,storage:createJSONStorage(()=>storage),
 partialize:s=>({rooms:s.rooms}) as RoomsState,
 // Merged rather than replaced, so something done before the stored copy arrives isn't lost.
 merge:(saved,cur)=>{
  const old=(saved as {rooms?:Record<string,{reached?:unknown;best?:unknown}>}|undefined)?.rooms??{},rooms:RoomsState['rooms']={};
  for(const id of ROOMS){
   const a=old[id],b=cur.rooms[id];if(!a&&!b)continue;
   const best=[num(a?.best),b?.best??null].filter((v):v is number=>v!==null);
   rooms[id]={reached:Math.max(num(a?.reached)??0,b?.reached??0),best:best.length?Math.max(...best):null};
  }
  return {...cur,rooms};
 },
}));
