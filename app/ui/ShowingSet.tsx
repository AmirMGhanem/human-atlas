import {X} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {useSetLabel, useT} from '../i18n';
import './study.css';

/** While a study set is highlighted on the body: its name and a way back. */
export default function ShowingSet(){
 const t=useT(),setLabel=useSetLabel();
 const id=useAtlas(s=>s.showingSet);
 const showSet=useAtlas(s=>s.showSet);
 const openStudy=useAtlas(s=>s.openStudy);
 const set=useStudy(s=>id?s.sets.find(x=>x.id===id)??null:null);
 if(!id||!set)return null;
 return (
  <div className="ss" role="status">
   <button type="button" className="ss-name" onClick={()=>{openStudy({kind:'set',id});}}>{setLabel(set.name)}</button>
   <button type="button" className="ss-close" aria-label={t('study.hideOnBody')} onClick={()=>showSet(null)}><X size={18}/></button>
  </div>
 );
}
