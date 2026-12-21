import {BookOpen, RotateCcw, Search} from 'lucide-react';
import {entitled} from '../entitlements';
import {useAtlas} from '../store';
import {useT} from '../i18n';
import {haptic} from './haptics';
import './ui.css';

/** Search and reset-view buttons, beside the settings gear. Reset appears only once the view has moved from home. */
export default function TopBar({away}:{away:boolean}){
 const t=useT();
 const openSheet=useAtlas(s=>s.openSheet);
 const selection=useAtlas(s=>s.selection);
 const clearSelection=useAtlas(s=>s.clearSelection);
 const resetView=useAtlas(s=>s.resetView);
 const studySeen=useAtlas(s=>s.settings.studySeen);
 const setSetting=useAtlas(s=>s.setSetting);
 return (
  <div className="tb">
   <button type="button" className="tb-btn" aria-label={t('search.open')} onClick={()=>openSheet('search')}>
    <Search size={21} strokeWidth={1.75}/>
   </button>
   {entitled('studySets')&&(
    <button type="button" className="tb-btn" aria-label={t('study.open')} onClick={()=>{openSheet('study');if(!studySeen)setSetting('studySeen',true);}}>
     <BookOpen size={20} strokeWidth={1.75}/>
     {!studySeen&&<span className="tb-new" aria-hidden="true"/>}
    </button>
   )}
   {(away||selection)&&(
    <button type="button" className="tb-btn tb-pop" aria-label={t('view.reset')} onClick={()=>{clearSelection();resetView();haptic.light();}}>
     <RotateCcw size={20} strokeWidth={1.75}/>
    </button>
   )}
  </div>
 );
}
