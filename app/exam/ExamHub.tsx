import {CalendarDays, ChevronRight, Target} from 'lucide-react';
import {useAtlas, type StudyPlace} from '../store';
import {useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {today} from '../study/leitner';
import {examDay} from './planner';
import {useExam} from './store';
import {useWeakSpots} from './use';
import {TaskRow, useToday} from './PlanPage';
import './exam.css';

/** On the Study home: everything for someone with a test. The question about an exam is asked once and sells nothing. */
export default function ExamHub(){
 const t=useT(),open=useAtlas(s=>s.openStudy),{date,asked,hydrated}=useExam(),{plan,list,left,known,open:free}=useToday(),spots=useWeakSpots(known);
 if(!hydrated)return null;
 const day=today(),exam=examDay(date),coming=exam!==null&&exam>=day,next=free?list.find(x=>!x.done):null;
 const tile=(at:StudyPlace,art:React.ReactNode,title:string,sub:string)=><li><button type="button" className="ex-tile" onClick={()=>{open(at);haptic.light();}}><span aria-hidden="true">{art}</span><b>{title}</b><small>{sub}</small></button></li>;
 return (
  <>
   <h3 className="sy-h">{t('ex.hub')}</h3>
   {!coming&&!asked&&<div className="ex-askcard">
    <CalendarDays size={26} aria-hidden="true"/><div><b>{t('ex.askTitle')}</b><p>{t('ex.askBody')}</p></div>
    <div className="ex-ask-row"><button type="button" className="pl-btn" onClick={()=>{useExam.getState().set({asked:true});haptic.light();}}>{t('remind.offerNo')}</button>
     <button type="button" className="pl-btn is-primary" onClick={()=>{open({kind:'plan'});haptic.light();}}>{t('ex.askYes')}</button></div></div>}
   {coming&&<button type="button" className="ex-count-card" onClick={()=>{open({kind:'plan'});haptic.light();}}>
    <CalendarDays size={22} aria-hidden="true"/><div><b>{plan&&plan.left>0?t('ex.inDays',{n:plan.left}):t('ex.today')}</b><small>{plan&&plan.left>0&&free?(left?t('plan.tasks',{n:left}):t('study.allDone')):''}</small></div><ChevronRight size={19} className="ico-flip" aria-hidden="true"/></button>}
   {next&&<div className="ex-next"><TaskRow task={next.task} done={false}/></div>}
   <ul className="ex-tiles">
    {tile({kind:'exam'},<span className="ex-hero-pin is-tiny"><b>1</b><i/></span>,t('ex.title'),t('ex.sub'))}
    {tile({kind:'map'},<Target size={27}/>,t('map.title'),spots.length?t('map.count',{n:spots.length}):t('map.sub'))}
    {tile({kind:'plan'},<CalendarDays size={27}/>,t('plan.title'),t('plan.sub'))}
   </ul>
  </>
 );
}
