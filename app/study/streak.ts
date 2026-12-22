import {today} from './leitner';

/** Consecutive study days ending today, or ending yesterday (the streak isn't lost until a whole day is missed). */
export function streakOf(days:readonly number[],now:number=today()):number{
 const set=new Set(days);
 let d=set.has(now)?now:set.has(now-1)?now-1:null;
 if(d===null)return 0;
 let n=0;while(set.has(d)){n++;d--;}
 return n;
}
