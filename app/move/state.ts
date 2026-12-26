import {create} from 'zustand';
import {createJSONStorage, persist, type StateStorage} from 'zustand/middleware';
import {Preferences} from '@capacitor/preferences';
import type {GroupId, MoveId} from './moves';

/** Where the Move section stands, and the best quiz result (right first time), kept on the device. */
export type MoveAt='home'|MoveId|'quiz'|`quiz:${GroupId}`;
export const isQuiz=(at:MoveAt):at is 'quiz'|`quiz:${GroupId}`=>at.startsWith('quiz');
export const quizGroup=(at:MoveAt)=>at.startsWith('quiz:')?at.slice(5) as GroupId:null;
interface MoveState {at:MoveAt;best:number|null;open:(at:MoveAt)=>void;noteQuiz:(right:number)=>void}
const storage:StateStorage={
 getItem:async k=>(await Preferences.get({key:k})).value,
 setItem:async(k,value)=>{await Preferences.set({key:k,value});},
 removeItem:async k=>{await Preferences.remove({key:k});},
};
export const useMove=create<MoveState>()(persist(set=>({
 at:'home',best:null,open:at=>set({at}),noteQuiz:right=>set(s=>({best:Math.max(s.best??0,right)})),
}),{
 name:'body-explorer.move',version:1,storage:createJSONStorage(()=>storage),partialize:s=>({best:s.best}) as MoveState,
 merge:(saved,cur)=>{const b=(saved as {best?:unknown}|undefined)?.best,n=typeof b==='number'&&Number.isFinite(b)?b:null;return {...cur,best:n===null?cur.best:Math.max(n,cur.best??0)};},
}));
