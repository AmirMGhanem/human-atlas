import type {AreaState} from './knowledge';

// The study plan up to the exam: which areas to learn on which day. Made again every day from what the student knows by
// then, so a missed day or a quick learner changes the rest of it. Pure.

export type Task={kind:'learn';set:string;n:number}|{kind:'weak'}|{kind:'exam'};
export interface PlanDay {day:number;tasks:Task[]}
/** Cards in one sitting, as in Study. */
const SITTING=10;
/** More than this in a day doesn't stick. */
const MAX_SITTINGS=3;
/** How far ahead days are listed. */
export const HORIZON=120;

export const examDay=(iso:string)=>/^\d{4}-\d{2}-\d{2}$/.test(iso)?Math.floor(Date.parse(iso+'T00:00:00Z')/864e5):null;

/** Work an area still needs, in cards. */
const load=(a:AreaState)=>a.fresh+a.weak+Math.ceil(a.learning/2);
const need=(a:AreaState)=>(a.weak*2+a.learning+a.fresh)/Math.max(1,a.weak+a.learning+a.known+a.fresh);

/** The days from `day` up to the day before the exam. Empty once the exam is here. */
export function makePlan(day:number,exam:number,areas:readonly AreaState[]):PlanDay[]{
 const days=Math.min(HORIZON,exam-day);if(days<=0)return [];
 const sittings:Task[]=[];
 // Weakest areas first, one sitting of each in turn: coming back to an area later helps to remember it.
 const left=areas.map(a=>({id:a.id,n:load(a),need:need(a)})).filter(a=>a.n>0).sort((a,b)=>b.need-a.need);
 while(left.some(a=>a.n>0))for(const a of left)if(a.n>0){sittings.push({kind:'learn',set:a.id,n:Math.min(SITTING,a.n)});a.n-=SITTING;}
 // The last day before the exam is for going over things, not for new ones.
 const learnDays=days>1?days-1:1,per=Math.min(MAX_SITTINGS,Math.max(1,Math.ceil(sittings.length/learnDays)));
 const out:PlanDay[]=[];let k=0;
 for(let i=0;i<days;i++){
  const tasks:Task[]=[],last=i===days-1&&days>1,toGo=days-1-i;
  if(!last)for(const end=Math.min(sittings.length,per===1?Math.ceil((i+1)*sittings.length/learnDays):k+per);k<end&&tasks.length<per;k++)tasks.push(sittings[k]);
  // Weak spots every other day and whenever there is nothing new; a practice exam each week and on the last day.
  if(last||i%2===1||!tasks.length)tasks.push({kind:'weak'});
  if(last||days>3&&toGo%7===0||days>3&&i===0&&!sittings.length)tasks.push({kind:'exam'});
  out.push({day:day+i,tasks});
 }
 return out;
}
