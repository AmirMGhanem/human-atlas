import {create} from 'zustand';
import {createJSONStorage, persist, type StateStorage} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';
import {levelOf} from '../play/engine';
import {usePlay} from '../play/progress';
import {unlimited} from '../entitlements';
import {useGameCenter} from '../play/gamecenter';
import {decode, encode, isLook, lockOf, shuffled, SLOTS, type Look} from './look';

// Who the player is in a live room: a nickname and an avatar. Kept on the phone; a room only gets them while it is open.

interface Me {
 /** '' until chosen; the Game Center name is offered first. */
 name:string;look:string;
 /** The room last played in and the key to the seat there, to get back in after the app was closed. */
 seat:{code:string;key:string;at:number}|null;
 /** The last game whose result was booked, so coming back to its podium doesn't count it twice. */
 booked:string;
 hydrated:boolean;
 setName:(name:string)=>void;setLook:(l:Look)=>void;
}
const storage:StateStorage={
 getItem:async k=>(await Preferences.get({key:k})).value,
 setItem:async(k,value)=>{await Preferences.set({key:k,value});},
 removeItem:async k=>{await Preferences.remove({key:k});},
};
export const have=()=>{const p=usePlay.getState();return {level:levelOf(p.xp),badges:p.badges,pro:unlimited()};};

export const useMe=create<Me>()(persist(set=>({
 name:'',look:'',seat:null,booked:'',hydrated:false,
 setName:name=>set({name}),setLook:l=>set({look:encode(l)}),
}),{
 name:'body-explorer.me',version:1,storage:createJSONStorage(()=>storage),
 partialize:s=>({name:s.name,look:s.look,seat:s.seat,booked:s.booked}) as Me,
 merge:(saved,cur)=>{
  const r=(saved??{}) as Partial<Me>,s=r.seat;
  return {...cur,name:typeof r.name==='string'?r.name.slice(0,40):'',look:isLook(r.look)?r.look:'',booked:typeof r.booked==='string'?r.booked:'',
   seat:s&&typeof s.code==='string'&&typeof s.key==='string'&&typeof s.at==='number'?{code:s.code,key:s.key,at:s.at}:null};
 },
 // Everyone starts with a face of their own, not the same grey head.
 onRehydrateStorage:()=>()=>useMe.setState(s=>({hydrated:true,look:s.look||encode(shuffled({level:1,badges:[]}))})),
}));

/** As shown and sent: the chosen nickname, else the Game Center name. */
export const myName=()=>(useMe.getState().name||useGameCenter.getState().name).trim();
export const useMyName=()=>{const own=useMe(s=>s.name),gc=useGameCenter(s=>s.name);return own||gc;};
/** Anything not (or no longer) unlocked is left out. */
export function wearable(code:string):Look{const l=decode(code),h=have();for(const s of SLOTS)if(lockOf(s,l[s],h))l[s]=0;return l;}
