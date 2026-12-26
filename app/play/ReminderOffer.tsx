import {useState} from 'react';
import {Bell} from 'lucide-react';
import {Capacitor} from '@capacitor/core';
import {useAtlas} from '../store';
import {useT} from '../i18n';
import {enableFacts, enableReminders} from '../reminders';
import {haptic} from '../ui/haptics';
import '../ui/game.css';
import '../ui/pro.css';

const KINDS={
 daily:{asked:'reminderAsked',time:'reminderTime',enable:enableReminders,title:'remind.offerTitle',body:'remind.offerBody',yes:'remind.offerYes',set:'remind.set'},
 fact:{asked:'factAsked',time:'factTime',enable:enableFacts,title:'fact.offerTitle',body:'fact.offerBody',yes:'fact.offerYes',set:'fact.set'},
} as const;

/** After the first finished daily, or once a fact has been read: offer that notification once (on the device; iOS then
 *  asks for permission). */
export default function ReminderOffer({kind='daily'}:{kind?:keyof typeof KINDS}){
 const k=KINDS[kind];
 const t=useT();
 const asked=useAtlas(s=>s.settings[k.asked]),setSetting=useAtlas(s=>s.setSetting),time=useAtlas(s=>s.settings[k.time]);
 const [state,setState]=useState<'offer'|'on'|'denied'|null>(asked?null:'offer');
 if(!Capacitor.isNativePlatform()||!state)return null;
 if(state!=='offer')return <p className="gm-remind-done" role="status">{state==='on'?t(k.set,{time}):t('remind.denied')}</p>;
 return (
  <div className="gm-remind">
   <Bell size={20} aria-hidden="true" className="gm-remind-icon"/>
   <div className="gm-remind-text">
    <p className="gm-remind-title">{t(k.title)}</p>
    <p className="gm-remind-body">{t(k.body)}</p>
   </div>
   <div className="gm-remind-actions">
    <button type="button" className="gm-btn is-small is-primary" onClick={async()=>{haptic.light();setState(await k.enable()?'on':'denied');}}>{t(k.yes)}</button>
    <button type="button" className="gm-btn is-small" onClick={()=>{setSetting(k.asked,true);setState(null);}}>{t('remind.offerNo')}</button>
   </div>
  </div>
 );
}
