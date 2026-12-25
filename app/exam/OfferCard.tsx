import {Sparkles, X} from 'lucide-react';
import {useLanguage, useT} from '../i18n';
import {haptic} from '../ui/haptics';
import {openPro, quietOffer, useMayOffer} from '../offer';
import {examDay} from './planner';
import {useExam} from './store';
import {dateText, dayDate} from './use';
import {today} from '../study/leitner';

/** The one place Pro speaks up by itself (offer.ts decides when): next to a result it can help with. */
export default function OfferCard({from}:{from:'exam'|'map'}){
 const t=useT(),lang=useLanguage(),may=useMayOffer(),day=examDay(useExam(s=>s.date));
 if(!may)return null;
 return (
  <aside className="ex-offer">
   <button type="button" className="ex-offer-x" aria-label={t('remind.offerNo')} onClick={()=>{quietOffer();haptic.light();}}><X size={18}/></button>
   <p className="ex-offer-t">{day!==null&&day>today()?t('offer.title',{date:dateText(lang,dayDate(day))}):t('offer.titleNoDate')}</p>
   <p>{t('offer.body')}</p>
   <button type="button" className="pl-btn is-primary" onClick={()=>{haptic.light();openPro(from);}}><Sparkles size={18} aria-hidden="true"/>{t('pro.see')}</button>
  </aside>
 );
}
