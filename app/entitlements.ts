import {usePro} from './pro';
import {useStudy} from './study/sets';
import {today} from './study/leitner';

// The single seam for the paid tier. Pro (1.4) unlocks one thing: unlimited "Find it" practice. Everything else, the
// daily challenge included, is free, and the other features keep their checks so a future Pro can grow here.
// While purchases can't be offered (no key, web, offline before the first load) nothing is limited.

export type Feature='muscleCards'|'studySets'|'review'|'share'|'unlimitedPractice';

/** Features Pro covers today. */
export const PRO_FEATURES:readonly Feature[]=['unlimitedPractice'];
/** Free practice rounds per day (the daily challenge doesn't count). */
export const FREE_PRACTICE=3;

export function entitled(feature:Feature):boolean{
 if(!PRO_FEATURES.includes(feature))return true;
 const {pro,available}=usePro.getState();
 return pro||!available;
}

/** Free practice rounds left today; null when practice is unlimited (Pro, or purchases unavailable). */
export function practiceLeft(st=useStudy.getState(),day=today()):number|null{
 if(entitled('unlimitedPractice'))return null;
 const used=st.practice.day===day?st.practice.count:0;
 return Math.max(0,FREE_PRACTICE-used);
}
