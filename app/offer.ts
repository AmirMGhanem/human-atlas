import {useExam} from './exam/store';
import {useRun} from './exam/run';
import {usePro, type From} from './pro';
import {useAtlas} from './store';
import {useLive} from './live/client';
import {useStudy} from './study/sets';
import {today} from './study/leitner';

// When Pro may be brought up. It shows by itself only as a card next to something it helps with (an exam result, today's
// plan), never on the first day, and not for a week after someone closed it. A locked thing the student taps explains
// itself at any time. Never during a game, a room or an exam.

export const QUIET_DAYS=7;

/** Whether an offer may show by itself. */
export function mayOffer(o:{pro:boolean;gift:boolean;available:boolean;day:number;firstDay:number|null;closed:number|null}):boolean{
 if(o.pro||o.gift||!o.available)return false;
 if(o.firstDay===null||o.day<=o.firstDay)return false;
 return o.closed===null||o.day-o.closed>=QUIET_DAYS;
}
export function useMayOffer():boolean{
 const {pro,gift,available}=usePro(),firstDay=useStudy(s=>s.firstDay),closed=useExam(s=>s.offerClosed);
 return mayOffer({pro,gift,available,day:today(),firstDay,closed});
}

const playing=()=>{const s=useAtlas.getState(),run=useRun.getState().run;return !!s.game&&s.game.phase!=='done'||!!run&&run.phase==='run'||useLive.getState().status!=='off';};
/** Opens the Pro screen because the student tapped something that belongs to it. */
export function openPro(from:From){
 const p=usePro.getState();
 // Someone with Pro can always come here to manage it; where it is a gift there is nothing to see.
 if(p.gift||!p.pro&&!p.available||playing())return;
 usePro.setState({showing:from});
}
/** Closed without buying: quiet for a week. */
export function closeOffer(){
 const {pro,showing}=usePro.getState();usePro.setState({showing:null});
 if(!pro&&showing!=='settings')useExam.getState().set({offerClosed:today()});
}
export const quietOffer=()=>useExam.getState().set({offerClosed:today()});
