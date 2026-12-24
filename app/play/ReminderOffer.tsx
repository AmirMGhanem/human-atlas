import {useState} from 'react';
import {Bell} from 'lucide-react';
import {Capacitor} from '@capacitor/core';
import {useAtlas} from '../store';
import {useT} from '../i18n';
import {enableReminders} from '../reminders';
import {haptic} from '../ui/haptics';
import '../ui/game.css';
import '../ui/pro.css';

/** After the first finished daily: offer the reminder once (on the device; iOS then asks for permission). */
export default function ReminderOffer(){
 const t=useT();
 const asked=useAtlas(s=>s.settings.reminderAsked),setSetting=useAtlas(s=>s.setSetting),time=useAtlas(s=>s.settings.reminderTime);
 const [state,setState]=useState<'offer'|'on'|'denied'|null>(asked?null:'offer');
 if(!Capacitor.isNativePlatform()||!state)return null;
 if(state!=='offer')return <p className="gm-remind-done" role="status">{state==='on'?t('remind.set',{time}):t('remind.denied')}</p>;
 return (
  <div className="gm-remind">
   <Bell size={20} aria-hidden="true" className="gm-remind-icon"/>
   <div className="gm-remind-text">
    <p className="gm-remind-title">{t('remind.offerTitle')}</p>
    <p className="gm-remind-body">{t('remind.offerBody')}</p>
   </div>
   <div className="gm-remind-actions">
    <button type="button" className="gm-btn is-small is-primary" onClick={async()=>{haptic.light();setState(await enableReminders()?'on':'denied');}}>{t('remind.offerYes')}</button>
    <button type="button" className="gm-btn is-small" onClick={()=>{setSetting('reminderAsked',true);setState(null);}}>{t('remind.offerNo')}</button>
   </div>
  </div>
 );
}
