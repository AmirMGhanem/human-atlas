import {useId} from 'react';
import {Crosshair} from 'lucide-react';
import {useAtlas} from '../store';
import {factText, type CardView} from '../study/cards';
import {entitled} from '../entitlements';
import {useLanguage, useT} from '../i18n';
import './study.css';

const REPORT_URL='https://github.com/AmirMGhanem/human-atlas/issues/new';

/** Origin, insertion, nerve, blood supply and action of the selected muscle. Origin and insertion rows fly to the
 *  attachment; matching pins mark it on the model. */
export default function MuscleCard({view}:{view:CardView}){
 const t=useT();
 const lang=useLanguage();
 const frameOn=useAtlas(s=>s.frameOn);
 const titleId=useId();
 if(!entitled('muscleCards'))return null;
 const {card,sides}=view;
 const bonesOf=(end:'origin'|'insertion')=>sides.flatMap(s=>s[end].bones);
 const rows:{key:'origin'|'insertion'|'nerve'|'artery'|'action';label:string;text:string;parts:number[]}[]=[
  {key:'origin',label:t('card.origin'),text:factText(card.origin,lang),parts:bonesOf('origin')},
  {key:'insertion',label:t('card.insertion'),text:factText(card.insertion,lang),parts:bonesOf('insertion')},
  {key:'nerve',label:t('card.nerve'),text:factText(card.nerve,lang),parts:sides.flatMap(s=>s.nerve)},
  {key:'artery',label:t('card.artery'),text:factText(card.artery,lang),parts:sides.flatMap(s=>s.artery)},
  {key:'action',label:t('card.action'),text:factText(card.action,lang),parts:[]},
 ];
 const report=`${REPORT_URL}?title=${encodeURIComponent(`Card: ${card.name.en}`)}&body=${encodeURIComponent(`Muscle: ${card.name.en}\nWhat is wrong:\n`)}`;
 return (
  <section className="mc" aria-labelledby={titleId}>
   <h3 id={titleId} className="id-h">{t('card.title')}{card.group&&<span className="mc-group"> · {factText(card.group,lang)}</span>}</h3>
   <dl className="mc-list">
    {rows.filter(r=>r.text).map(r=>(
     <div key={r.key} className={`mc-row is-${r.key}`}>
      <dt className="mc-dt">{(r.key==='origin'||r.key==='insertion')&&<span className="mc-dot" aria-hidden="true"/>}{r.label}</dt>
      <dd className="mc-dd">
       <span>{r.text}</span>
       {r.parts.length>0&&(
        <button type="button" className="mc-show" aria-label={t('card.showOn',{what:r.label})} onClick={()=>frameOn(r.parts)}>
         <Crosshair size={18} aria-hidden="true"/>
        </button>
       )}
      </dd>
     </div>
    ))}
   </dl>
   <p className="mc-note">{t('card.reviewNote')} <a className="mc-report" href={report} target="_blank" rel="noopener noreferrer">{t('card.report')}</a></p>
  </section>
 );
}
