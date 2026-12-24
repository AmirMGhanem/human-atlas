import {queue, status, type ReviewState} from './leitner';
import type {StudySet} from './sets';
import type {ReadySet} from './data';

// What the Study page suggests. Pure, so it can be tested.

/** Cards in one sitting: short enough to finish, the rest is offered again afterwards. */
export const SESSION=10;

type Has=(concept:string)=>boolean;
/** The set's structures this model has (a set can come from another version of the app). */
export const usable=(set:StudySet,has:Has)=>set.items.filter(i=>has(i.concept));
export const dueIn=(set:StudySet,has:Has,day:number)=>queue(usable(set,has),'due',day);

export function counts(items:readonly ReviewState[]){
 const c={known:0,shaky:0,new:0};for(const i of items)c[status(i)]++;return c;
}

/** The set to go on with today: the nearest coming exam first, then a set already started, then the last one changed. */
export function nextSet(sets:readonly StudySet[],has:Has,day:number):StudySet|null{
 const exam=(s:StudySet)=>{const d=s.exam?Math.floor(Date.parse(s.exam+'T00:00:00Z')/864e5):NaN;return d>=day?d:Infinity;};
 const started=(s:StudySet)=>s.items.some(i=>i.seen)?0:1;
 return sets.filter(s=>dueIn(s,has,day).length).sort((a,b)=>{const x=exam(a),y=exam(b);return x!==y?x-y:started(a)-started(b)||b.updated-a.updated;})[0]??null;
}

/** The student's own copy of a ready-made set (it keeps their progress), whatever its name or order. */
export function ownCopy(ready:ReadySet,sets:readonly StudySet[],has:Has):StudySet|null{
 const want=ready.items.filter(has).sort().join();
 return sets.find(s=>s.items.map(i=>i.concept).sort().join()===want)??null;
}

/** The last seven days, today last: day number and whether anything was studied. */
export const lastWeek=(activity:readonly number[],day:number)=>Array.from({length:7},(_,i)=>({day:day-6+i,on:activity.includes(day-6+i)}));
