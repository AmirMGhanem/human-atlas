import {useRun} from '../exam/run';
import {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {Capacitor} from '@capacitor/core';
import {usePro} from '../pro';
import {openPro} from '../offer';
import {enableReminders, remindersAllowed} from '../reminders';
import {ChevronRight, Settings, Star, X} from 'lucide-react';
import {Check} from 'lucide-react';
import {useAtlas, type Language, type MotionPref, type Quality} from '../store';
import {useT} from '../i18n';
import {LANGUAGES} from '../languages';
import {RATE_URL} from '../links';
import {haptic} from './haptics';
import './settings.css';

/** The app's languages, each labelled in its own language whatever the current UI language is. */
function LanguageGrid({label,value,onChange}:{label:string;value:Language;onChange:(v:Language)=>void}){
 return (
  <div className="st-langs" role="radiogroup" aria-label={label}>
   {LANGUAGES.map(l=>(
    <button key={l.code} type="button" role="radio" aria-checked={value===l.code}
     className="st-lang" onClick={()=>{if(l.code!==value){onChange(l.code);haptic.light();}}}>
     <span className="st-lang-name" lang={l.code} dir={l.dir}>{l.name}</span>
     {value===l.code&&<Check size={16} aria-hidden="true"/>}
    </button>
   ))}
  </div>
 );
}

function Section({title,children}:{title:string;children:ReactNode}){
 const id=useId();
 return (
  <section className="st-section" aria-labelledby={id}>
   <h3 id={id} className="st-h">{title}</h3>
   <div className="st-card">{children}</div>
  </section>
 );
}

function SwitchRow({label,description,checked,onChange}:{label:string;description?:string;checked:boolean;onChange:(v:boolean)=>void}){
 const labelId=useId();
 const descId=useId();
 return (
  <div className="st-row">
   <div className="st-row-text">
    <span id={labelId} className="st-label">{label}</span>
    {description&&<p id={descId} className="st-desc">{description}</p>}
   </div>
   <button
    type="button"
    role="switch"
    className="st-switch"
    aria-checked={checked}
    aria-labelledby={labelId}
    aria-describedby={description?descId:undefined}
    onClick={()=>{onChange(!checked);haptic.light();}}
   />
  </div>
 );
}

interface SegmentedButtonsProps<T extends string>{
 label:string;
 describedBy?:string;
 value:T;
 options:{value:T;label:string}[];
 onChange:(v:T)=>void;
}

function SegmentedButtons<T extends string>({label,describedBy,value,options,onChange}:SegmentedButtonsProps<T>){
 return (
  <div className="st-seg" role="group" aria-label={label} aria-describedby={describedBy}>
   {options.map(o=>(
    <button
     key={o.value}
     type="button"
     className="st-seg-btn"
     aria-pressed={value===o.value}
     onClick={()=>{if(o.value!==value){onChange(o.value);haptic.light();}}}
    >
     {o.label}
    </button>
   ))}
  </div>
 );
}

interface SegmentedRowProps<T extends string>{
 label:string;
 description?:string;
 help?:string;
 value:T;
 options:{value:T;label:string}[];
 onChange:(v:T)=>void;
}

function SegmentedRow<T extends string>({label,description,help,value,options,onChange}:SegmentedRowProps<T>){
 const labelId=useId();
 const descId=useId();
 const helpId=useId();
 const describedBy=[description?descId:'',help?helpId:''].filter(Boolean).join(' ')||undefined;
 return (
  <div className="st-row is-stack">
   <div className="st-row-text">
    <span id={labelId} className="st-label">{label}</span>
    {description&&<p id={descId} className="st-desc">{description}</p>}
   </div>
   <SegmentedButtons label={label} describedBy={describedBy} value={value} options={options} onChange={onChange}/>
   {help&&<p id={helpId} className="st-help">{help}</p>}
  </div>
 );
}

/** Pro status, or what it adds; opens the Pro screen. Where Pro is a gift it only says so, and it is hidden where purchases
 *  can't be made (web, no key). */
function ProSection(){
 const t=useT();
 const {pro,gift,available}=usePro();
 if(!pro&&!gift&&!available)return null;
 if(gift)return <Section title={t('pro.title')}><p className="st-row st-label">{t('pro.gift')}</p></Section>;
 return (
  <Section title={t('pro.title')}>
   <button type="button" className="st-link" onClick={()=>openPro('settings')}>
    <span className="st-row-text">
     <span className="st-label">{pro?t('pro.active'):t('pro.see')}</span>
     {!pro&&<span className="st-desc">{t('pro.settingsDesc')}</span>}
    </span>
    <ChevronRight size={18} aria-hidden="true" className="ico-flip"/>
   </button>
  </Section>
 );
}

/** Daily challenge reminder: on/off and the time. Turning it on asks iOS for permission the first time. */
function ReminderSection(){
 const t=useT();
 const on=useAtlas(s=>s.settings.reminder);
 const time=useAtlas(s=>s.settings.reminderTime);
 const setSetting=useAtlas(s=>s.setSetting);
 const [denied,setDenied]=useState(false);
 const timeId=useId();
 useEffect(()=>{if(on)void remindersAllowed().then(ok=>setDenied(!ok));},[on]);
 if(!Capacitor.isNativePlatform())return null;
 return (
  <Section title={t('settings.daily')}>
   <SwitchRow label={t('settings.reminder')} description={t('settings.reminderDesc')} checked={on&&!denied}
    onChange={async v=>{if(v){const ok=await enableReminders();setDenied(!ok);}else setSetting('reminder',false);}}/>
   {on&&!denied&&(
    <div className="st-row">
     <label htmlFor={timeId} className="st-label">{t('settings.reminderTime')}</label>
     <input id={timeId} type="time" className="st-time" value={time} onChange={e=>{if(e.target.value)setSetting('reminderTime',e.target.value);}}/>
    </div>
   )}
   {denied&&<p className="st-help st-row">{t('remind.denied')}</p>}
  </Section>
 );
}

export default function SettingsSheet(){
 const t=useT();
 const settings=useAtlas(s=>s.settings);
 const setSetting=useAtlas(s=>s.setSetting);
 const resetSettings=useAtlas(s=>s.resetSettings);
 const sheet=useAtlas(s=>s.sheet);
 const openSheet=useAtlas(s=>s.openSheet);

 const open=sheet==='settings';
 // A round owns the top of the screen (close, title, reset); settings wait until it ends.
 const inExam=useRun(s=>!!s.run),inGame=useAtlas(s=>!!s.game||s.sheet==='study'&&s.studyAt.kind==='map')||inExam;
 const titleId=useId();
 const gearRef=useRef<HTMLButtonElement>(null);
 const sheetRef=useRef<HTMLDivElement>(null);

 const motionOptions:{value:MotionPref;label:string}[]=[
  {value:'system',label:t('settings.motion.system')},{value:'reduce',label:t('settings.motion.reduce')},{value:'full',label:t('settings.motion.full')},
 ];
 const qualityOptions:{value:Quality;label:string}[]=[
  {value:'battery',label:t('settings.quality.battery')},{value:'balanced',label:t('settings.quality.balanced')},{value:'high',label:t('settings.quality.high')},
 ];

 // Escape closes; focus moves into the sheet on open and returns to the gear on close.
 useEffect(()=>{
  if(!open)return;
  sheetRef.current?.focus();
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')openSheet(null);};
  document.addEventListener('keydown',onKey);
  return ()=>{
   document.removeEventListener('keydown',onKey);
   gearRef.current?.focus({preventScroll:true});
  };
 },[open,openSheet]);

 return (
  <>
   {!inGame&&<button
    ref={gearRef}
    type="button"
    className="st-gear"
    aria-label={t('settings.open')}
    onClick={()=>openSheet('settings')}
   >
    <Settings size={22} strokeWidth={1.75}/>
   </button>}

   {open&&(
    <>
     <button type="button" className="st-backdrop" aria-label={t('settings.close')} tabIndex={-1} onClick={()=>openSheet(null)}/>
     <div ref={sheetRef} className="st-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
      <header className="st-head">
       <h2 id={titleId} className="st-title">{t('settings.title')}</h2>
       <button type="button" className="st-icon-btn" aria-label={t('settings.close')} onClick={()=>openSheet(null)}>
        <X size={22}/>
       </button>
      </header>

      <div className="st-body">
       <Section title={t('settings.language')}>
        <div className="st-row is-stack">
         <LanguageGrid label={t('settings.language')} value={settings.language} onChange={v=>setSetting('language',v)}/>
        </div>
       </Section>

       <ProSection/>
       <ReminderSection/>

       <Section title={t('settings.anatomy')}>
        <SwitchRow
         label={t('settings.intimate')}
         description={t('settings.intimateDesc')}
         checked={settings.showIntimate}
         onChange={v=>setSetting('showIntimate',v)}
        />
        <SwitchRow
         label={t('settings.latin')}
         description={t('settings.latinDesc')}
         checked={settings.showLatin}
         onChange={v=>setSetting('showLatin',v)}
        />
       </Section>

       <Section title={t('settings.experience')}>
        <SwitchRow label={t('settings.haptics')} checked={settings.haptics} onChange={v=>setSetting('haptics',v)}/>
        <SegmentedRow
         label={t('settings.motion')}
         value={settings.motion}
         options={motionOptions}
         onChange={v=>setSetting('motion',v)}
        />
        <SegmentedRow
         label={t('settings.graphics')}
         description={t('settings.graphicsDesc')}
         value={settings.quality}
         options={qualityOptions}
         onChange={v=>setSetting('quality',v)}
        />
       </Section>

       <Section title={t('settings.about')}>
        <a className="st-link" href={RATE_URL} target="_blank" rel="noreferrer">
         <span className="st-row-text">
          <span className="st-label">{t('settings.rate')}</span>
          <span className="st-desc">{t('settings.rateDesc')}</span>
         </span>
         <Star size={18} aria-hidden="true"/>
        </a>
        <button type="button" className="st-link" onClick={()=>openSheet('credits')}>
         {t('settings.credits')}
         <ChevronRight size={18} aria-hidden="true" className="ico-flip"/>
        </button>
        <button
         type="button"
         className="st-link is-muted"
         onClick={()=>{resetSettings();haptic.light();}}
        >
         {t('settings.reset')}
        </button>
       </Section>

       <p className="st-foot">{t('settings.disclaimer')}</p>
      </div>
     </div>
    </>
   )}
  </>
 );
}
