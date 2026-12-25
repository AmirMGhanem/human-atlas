import {Capacitor, registerPlugin} from '@capacitor/core';
import {useAtlas} from './store';
import {useStudy} from './study/sets';
import {usePro} from './pro';
import {useRun} from './exam/run';
import {today} from './study/leitner';

// Asks for an App Store rating, following Apple's advice: after something went well, at a pause, never in the middle of
// a task and never as the answer to a button. So a good result is only remembered (goodMoment); the question comes once
// the player has left the results by themselves and nothing else is open. Never on the first day, but from the second day
// of use on: most people come back only once or twice, so waiting longer means never asking. At most once every 120 days.
// iOS applies its own limit on top (three times a year) and may show nothing. Settings also has a link to write a review.

const Rating=registerPlugin<{request:()=>Promise<void>}>('Rating');
const MIN_DAYS_IN=1,GAP_DAYS=120,MIN_STUDY_DAYS=2;

export function ratingAllowed(st=useStudy.getState(),day=today()):boolean{
 if(st.firstDay===null||day-st.firstDay<MIN_DAYS_IN)return false;
 if(st.activity.length<MIN_STUDY_DAYS)return false;
 const last=st.ratingAsked.at(-1);
 return last===undefined||day-last>=GAP_DAYS;
}

/** A result worth remembering: three stars, a beaten record, or a new badge on a round that went at least fairly well. */
export const isGoodRound=(o:{stars:number;isBest:boolean;previous:number|null;badges:readonly unknown[]},right:number)=>
 right>=3&&(o.stars>=3||o.stars>=1&&(o.isBest&&o.previous!==null||o.badges.length>0));

/** The screen has to be this quiet for this long. */
const QUIET_MS=1800;
/** Later than this the good result is forgotten: the question would come out of nowhere. */
const FRESH_MS=5*60_000;

type Screen=Pick<ReturnType<typeof useAtlas.getState>,'game'|'review'|'sheet'|'adding'|'room'|'play'|'selection'>;
/** Home of Play or Study, or the body itself, with nothing going on. */
export const isPause=(s:Screen)=>!s.game&&!s.review&&!s.adding&&!s.room&&!s.selection&&(s.sheet===null||s.sheet==='study')&&(s.play===null||typeof s.play==='string');

let stop:(()=>void)|null=null;
/** Call when a round or a review ended well. Asks at the next pause, if asking is allowed at all. */
export function goodMoment(){
 if(!Capacitor.isNativePlatform()||stop||!ratingAllowed())return;
 const until=Date.now()+FRESH_MS;let timer:ReturnType<typeof setTimeout>|undefined;
 const end=()=>{clearTimeout(timer);off();stop=null;};
 const ask=()=>{
  if(Date.now()>until){end();return;}
  if(!isPause(useAtlas.getState())||usePro.getState().showing||useRun.getState().run||document.hidden)return;
  end();
  // Only a question that was really put counts towards the 120 days.
  useStudy.getState().noteRatingAsked(today());
  Rating.request().catch(()=>{});
 };
 // Every change on screen starts the wait again; leaving the pause (a new round) cancels it until the next one.
 const look=()=>{clearTimeout(timer);if(isPause(useAtlas.getState()))timer=setTimeout(ask,QUIET_MS);};
 const off=useAtlas.subscribe(look);
 stop=end;
}
