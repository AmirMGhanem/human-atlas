// Spaced repetition for study sets: a plain Leitner box system. No scores, streaks or points.
// A card climbs one box each time it is known and waits longer before coming back; a miss sends it to the first box.

export type Grade='again'|'shaky'|'knew';
export type Status='new'|'shaky'|'known';

/** Review state of one item. `due` and `seen` are day numbers (days since 1970-01-01, local time); seen 0 = never reviewed. */
export interface ReviewState {box:number;due:number;seen:number}

/** Days to wait after landing in each box. */
export const INTERVALS=[0,1,3,7,14] as const;
export const LAST_BOX=INTERVALS.length-1;
/** A missed card comes back this many cards later in the same session. */
export const AGAIN_GAP=3;

export const NEW_STATE:ReviewState={box:0,due:0,seen:0};

/** Local calendar day number, so "due tomorrow" flips at local midnight rather than UTC midnight. */
export function today(now:Date=new Date()):number{
 return Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86_400_000);
}

export function grade(state:ReviewState,g:Grade,day:number):ReviewState{
 if(g==='again')return {box:0,due:day,seen:day};
 if(g==='shaky'){const box=Math.max(1,Math.min(state.box,LAST_BOX));return {box,due:day+1,seen:day};}
 const box=Math.min(LAST_BOX,state.box+1);
 return {box,due:day+INTERVALS[box],seen:day};
}

export function status(s:ReviewState):Status{
 if(!s.seen)return 'new';
 return s.box>=2?'known':'shaky';
}

export const isDue=(s:ReviewState,day:number)=>!s.seen||s.due<=day;

export type ReviewMode='due'|'all'|'shaky';

/** Items to review, in order: never-seen and lowest boxes first, then the longest overdue. Stable for equal items. */
export function queue<T extends ReviewState>(items:readonly T[],mode:ReviewMode,day:number):T[]{
 const pick=items.filter(s=>mode==='all'||(mode==='shaky'?status(s)!=='known':isDue(s,day)));
 return pick.map((s,i)=>({s,i})).sort((a,b)=>a.s.box-b.s.box||a.s.due-b.s.due||a.i-b.i).map(x=>x.s);
}

/** Where a missed card goes back into the remaining session queue (after `AGAIN_GAP` cards, or at the end). */
export function requeueAt(remaining:number):number{
 return Math.min(AGAIN_GAP,remaining);
}
