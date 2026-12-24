import {ChevronRight, HeartPulse} from 'lucide-react';
import {useAtlas} from '../store';
import {useT} from '../i18n';
import {haptic} from '../ui/haptics';
import './heart.css';

/** The door to the heart room: above the dock, in the study home, and in the drawer of anything that belongs to the heart. */
export default function HeartEntry({place}:{place:'dock'|'card'|'drawer'}){
 const t=useT(),seen=useAtlas(s=>s.settings.heartSeen),open=useAtlas(s=>s.openRoom);
 return (
  <button type="button" className={`he is-${place}`} onClick={()=>{open('heart');haptic.medium();}}>
   <span className="he-icon" aria-hidden="true"><HeartPulse size={place==='card'?30:24}/></span>
   <span className="he-text"><span className="he-title">{t('heart.enter')}</span>{place!=='drawer'&&<span className="he-sub">{t('heart.enterSub')}</span>}</span>
   {!seen?<span className="he-new">{t('heart.new')}</span>:<ChevronRight size={20} className="ico-flip" aria-hidden="true"/>}
  </button>
 );
}
