import {sideless} from '../study/game';
import type {ReviewState} from '../study/leitner';

// What the student knows, worked out from what they already did on this phone: quiz and exam answers, and flashcards.
// Pure, so it can be tested. Left and right are one structure; everything is keyed by its name without the side.

export type Known='weak'|'learning'|'known';
/** The last answers about a structure, oldest first: 1 right, h right after a mistake, 0 wrong. `d` = day of the last. */
export interface Trace {h:string;d:number}
export const KEEP_ANSWERS=5;

export const keyOf=(name:string)=>sideless(name);
export const outcome=(a:{found:boolean;tries:number})=>!a.found?'0':a.tries<=1?'1':'h';

/** Adds answers to the log (a new object; the old one stays as it was). */
export function record(log:Readonly<Record<string,Trace>>,answers:readonly {key:string;o:string}[],day:number):Record<string,Trace>{
 const out={...log};
 for(const {key,o} of answers)out[key]={h:((out[key]?.h??'')+o).slice(-KEEP_ANSWERS),d:day};
 return out;
}

const fromTrace=(t:Trace|undefined):Known|null=>!t?.h?null:t.h.endsWith('0')?'weak':t.h.endsWith('11')?'known':'learning';
const fromCard=(c:ReviewState|undefined):Known|null=>!c?.seen?null:c.box>=2?'known':c.box===0?'weak':'learning';
/** Quiz answers and flashcards together. When one says known and the other weak, it is still being learned. */
export function levelOf(trace:Trace|undefined,card:ReviewState|undefined):Known|null{
 const a=fromTrace(trace),b=fromCard(card);
 if(!a||!b)return a??b;
 if(a==='weak'||b==='weak')return a==='known'||b==='known'?'learning':'weak';
 return a==='known'||b==='known'?'known':'learning';
}

export interface Evidence {
 know:Readonly<Record<string,Trace>>;
 cards:readonly (ReviewState&{concept:string})[];
 /** Structures missed in rounds played before answers were logged one by one. */
 missedBefore:readonly string[];
}
/** Level of every structure there is anything to say about, by key. */
export function knowledge(e:Evidence,nameOf:(id:string)=>string):Map<string,Known>{
 const card=new Map<string,ReviewState>(),out=new Map<string,Known>();
 // The same structure in several sets: the one reviewed last counts.
 for(const c of e.cards){if(!c.seen)continue;const k=keyOf(nameOf(c.concept)),old=card.get(k);if(!old||c.seen>old.seen||c.seen===old.seen&&c.box>old.box)card.set(k,c);}
 const old=new Set(e.missedBefore.map(id=>keyOf(nameOf(id))));
 for(const k of new Set([...Object.keys(e.know),...card.keys(),...old])){
  const l=levelOf(e.know[k]??(old.has(k)?{h:'0',d:0}:undefined),card.get(k));if(l)out.set(k,l);
 }
 return out;
}

/** Weak structures, the most often missed first, then the most recent. */
export function weakest(known:ReadonlyMap<string,Known>,know:Readonly<Record<string,Trace>>):string[]{
 const miss=(k:string)=>[...know[k]?.h??''].filter(c=>c==='0').length;
 return [...known].filter(([,l])=>l==='weak').map(([k])=>k).sort((a,b)=>miss(b)-miss(a)||(know[b]?.d??0)-(know[a]?.d??0)||(a<b?-1:1));
}

export interface AreaState {id:string;weak:number;learning:number;known:number;/** Nothing known about them yet. */fresh:number}
export function areaState(area:{id:string;items:readonly string[]},known:ReadonlyMap<string,Known>,nameOf:(id:string)=>string):AreaState{
 const s:AreaState={id:area.id,weak:0,learning:0,known:0,fresh:0};
 for(const k of new Set(area.items.map(i=>keyOf(nameOf(i))))){const l=known.get(k);if(l)s[l]++;else s.fresh++;}
 return s;
}
