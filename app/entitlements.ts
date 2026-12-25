import {usePro} from './pro';
import {useExam} from './exam/store';
import {today} from './study/leitner';

// The single seam for the paid tier. Free is for exploring and playing; Pro is for people with a test. What was free before
// Pro stays free. Nothing at all is limited while Pro can't be bought (no key, web, offline before the first load) and in
// countries where it is a gift.

/** Practical exams a month, handed in. */
export const FREE_EXAMS=1;
/** Weak spots shown on the map. */
export const FREE_SPOTS=3;
/** Days of a study plan, counted from the day it was made. */
export const FREE_PLAN_DAYS=3;
/** Play-together rooms a day. Joining is always free. */
export const FREE_ROOMS=3;

type Access=Pick<ReturnType<typeof usePro.getState>,'pro'|'gift'|'available'>;
/** Everything is open: Pro, a gift, or no way to buy it. */
export const unlimited=(p:Access=usePro.getState())=>p.pro||p.gift||!p.available;

export const sameMonth=(a:Date,b:Date)=>a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth();
/** Exams left this calendar month; null = unlimited. */
export function examsLeft(p:Access=usePro.getState(),exams:readonly {at:number}[]=useExam.getState().exams,now=new Date()):number|null{
 return unlimited(p)?null:Math.max(0,FREE_EXAMS-exams.filter(e=>sameMonth(new Date(e.at),now)).length);
}
/** The day the next free exam comes. */
export const nextFreeExam=(now=new Date())=>new Date(now.getFullYear(),now.getMonth()+1,1);

/** Whether a day of the plan is open. */
export const planOpen=(day:number,start:number|null,p:Access=usePro.getState())=>unlimited(p)||start!==null&&day-start<FREE_PLAN_DAYS;

/** Rooms this person can still create today; null = unlimited. */
export function roomsLeft(p:Access=usePro.getState(),rooms:{day:number;codes:readonly string[]}=useExam.getState().rooms,day=today()):number|null{
 return unlimited(p)?null:Math.max(0,FREE_ROOMS-(rooms.day===day?rooms.codes.length:0));
}
