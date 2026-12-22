import {Capacitor, registerPlugin} from '@capacitor/core';
import {useStudy} from './study/sets';
import {today} from './study/leitner';

// Asks for an App Store rating at a good moment only: after a strong game round or a review session, never in the first
// three days of studying, at most once every 120 days. iOS applies its own limit on top and may show nothing.

const Rating=registerPlugin<{request:()=>Promise<void>}>('Rating');
const MIN_DAYS_IN=3,GAP_DAYS=120,MIN_STUDY_DAYS=3;

export function ratingAllowed(st=useStudy.getState(),day=today()):boolean{
 if(st.firstDay===null||day-st.firstDay<MIN_DAYS_IN)return false;
 if(st.activity.length<MIN_STUDY_DAYS)return false;
 const last=st.ratingAsked.at(-1);
 return last===undefined||day-last>=GAP_DAYS;
}

export function maybeAskForRating(_why:'game'|'review'){
 if(!Capacitor.isNativePlatform()||!ratingAllowed())return;
 useStudy.getState().noteRatingAsked(today());
 // A short pause so the prompt doesn't land on top of the tap that finished the round.
 setTimeout(()=>{Rating.request().catch(()=>{});},1200);
}
