import {ChevronRight, Eye, Ear, HeartPulse, Bean, Wind, type LucideIcon} from 'lucide-react';
import {useAtlas} from '../store';
import {useT, type Key} from '../i18n';
import {haptic} from '../ui/haptics';
import type {RoomId} from './registry';
import './rooms.css';

const ICON:Record<RoomId,LucideIcon>={heart:HeartPulse,eye:Eye,ear:Ear,kidney:Bean,lungs:Wind};

/** The door to the organ rooms: above the dock and in the study home (the whole section), and in the drawer of anything
 *  that belongs to one of the organs (straight into that room). */
export default function RoomsEntry({place,room}:{place:'dock'|'card'|'drawer';room?:RoomId}){
 const t=useT(),seen=useAtlas(s=>s.settings.roomsSeen),open=useAtlas(s=>s.openRoom),Icon=ICON[room??'heart'];
 return (
  <button type="button" className={`he is-${place}${room?` is-${room}`:''}`} onClick={()=>{open(room??'home');haptic.medium();}}>
   <span className="he-icon" aria-hidden="true"><Icon size={place==='card'?30:24}/></span>
   <span className="he-text"><span className="he-title">{t(room?`${room}.enter` as Key:'rooms.enter')}</span>{!room&&<span className="he-sub">{t('rooms.enterSub')}</span>}</span>
   {!seen?<span className="he-new">{t('rooms.new')}</span>:<ChevronRight size={20} className="ico-flip" aria-hidden="true"/>}
  </button>
 );
}
