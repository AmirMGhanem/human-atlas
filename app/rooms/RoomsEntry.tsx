import {ChevronRight, Eye, Ear, HeartPulse, Bean, Wind, type LucideIcon} from 'lucide-react';
import {useAtlas} from '../store';
import {useT, type Key} from '../i18n';
import {haptic} from '../ui/haptics';
import type {RoomId} from './registry';
import './rooms.css';

const ICON:Record<RoomId,LucideIcon>={heart:HeartPulse,eye:Eye,ear:Ear,kidney:Bean,lungs:Wind};

/** A door into an organ's room from the drawer of anything that belongs to it. */
export default function RoomsEntry({room}:{room:RoomId}){
 const t=useT(),seen=useAtlas(s=>s.settings.roomsSeen),open=useAtlas(s=>s.openRoom),Icon=ICON[room];
 return (
  <button type="button" className={`he is-drawer is-${room}`} onClick={()=>{open(room);haptic.medium();}}>
   <span className="he-icon" aria-hidden="true"><Icon size={24}/></span>
   <span className="he-text"><span className="he-title">{t(`${room}.enter` as Key)}</span></span>
   {!seen?<span className="he-new">{t('rooms.new')}</span>:<ChevronRight size={20} className="ico-flip" aria-hidden="true"/>}
  </button>
 );
}
