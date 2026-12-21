import {RotateCcw, Search} from 'lucide-react';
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
 return (
  <div className="tb">
   <button type="button" className="tb-btn" aria-label={t('search.open')} onClick={()=>openSheet('search')}>
    <Search size={21} strokeWidth={1.75}/>
   </button>
   {(away||selection)&&(
    <button type="button" className="tb-btn tb-pop" aria-label={t('view.reset')} onClick={()=>{clearSelection();resetView();haptic.light();}}>
     <RotateCcw size={20} strokeWidth={1.75}/>
    </button>
   )}
  </div>
 );
}
