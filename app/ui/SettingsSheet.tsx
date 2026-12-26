import {useRun} from '../exam/run';
import {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {Capacitor} from '@capacitor/core';
import {manageOpened, restore, usePro} from '../pro';
import {subLine} from '../shop';
import {dateText} from '../exam/use';
import {openPro} from '../offer';
import {enableFacts, enableReminders, remindersAllowed} from '../reminders';
import {ChevronRight, ExternalLink, LoaderCircle, RotateCcw, Settings, Star, X} from 'lucide-react';
import {Check} from 'lucide-react';
import {useAtlas, type Language, type MotionPref, type Quality} from '../store';
import {useLanguage, useT} from '../i18n';
import {LANGUAGES} from '../languages';
import {MANAGE_URL, RATE_URL} from '../links';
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

/** The subscription: what Pro adds, or the plan and what happens next with it, and the ways to manage and restore it.
 *  Where Pro is a gift it only says so, unless this person pays for a subscription bought elsewhere. Hidden where purchases
 *  can't be made (web, no key). */
function ProSection(){
 const t=useT(),lang=useLanguage(),{pro,gift,available,sub,busy}=usePro();
 const [said,setSaid]=useState<string|null>(null);
 if(!pro&&!gift&&!available&&!sub)return null;
 const line=sub&&subLine(sub),paid=!!sub||pro;
 const status=<span className="st-row-text">
  <span className="st-label">{t(sub?.plan==='annual'?'pro.annual':sub?.plan==='monthly'?'pro.monthly':'pro.have')}</span>
  {line&&<span className={`st-desc${line.key==='pro.sub.billing'?' is-warn':''}`}>{t(line.key,line.date?{date:dateText(lang,line.date,{day:'numeric',month:'long',year:'numeric'})}:undefined)}</span>}
 </span>;
 const again=async()=>{setSaid(null);haptic.light();const r=await restore();setSaid(t(r===true?'pro.restored':r===false?'pro.nothingToRestore':'pro.unavailable'));};
 return (
  <Section title={t('pro.title')}>
   {gift&&<p className="st-row st-label">{t('pro.gift')}</p>}
   {paid&&(gift||!pro?<div className="st-row">{status}</div>:<button type="button" className="st-link" onClick={()=>openPro('settings')}>{status}<ChevronRight size={18} aria-hidden="true" className="ico-flip"/></button>)}
   {!paid&&!gift&&available&&<button type="button" className="st-link" onClick={()=>openPro('settings')}>
    <span className="st-row-text"><span className="st-label">{t('pro.see')}</span><span className="st-desc">{t('pro.settingsDesc')}</span></span>
    <ChevronRight size={18} aria-hidden="true" className="ico-flip"/>
   </button>}
   {paid&&<a className="st-link" href={MANAGE_URL} target="_blank" rel="noreferrer" onClick={manageOpened}><span className="st-label">{t('pro.manage')}</span><ExternalLink size={17} aria-hidden="true"/></a>}
   {!gift&&<button type="button" className="st-link" disabled={!!busy} aria-busy={busy==='restore'} onClick={()=>void again()}>
    <span className="st-row-text"><span className="st-label">{t('pro.restore')}</span><span role="status" className="st-desc">{said}</span></span>
    {busy==='restore'?<LoaderCircle size={18} aria-hidden="true" className="st-spin"/>:<RotateCcw size={17} aria-hidden="true"/>}
   </button>}
  </Section>
 );
}

const NOTIFY={
 daily:{on:'reminder',time:'reminderTime',enable:enableReminders,label:'settings.reminder',desc:'settings.reminderDesc'},
 fact:{on:'factReminder',time:'factTime',enable:enableFacts,label:'settings.fact',desc:'settings.factDesc'},
} as const;

/** The daily challenge reminder and the day's fact: each on/off with its own time. Turning one on asks iOS for permission
 *  the first time. */
function NotifySection(){
 const t=useT(),any=useAtlas(s=>s.settings.reminder||s.settings.factReminder);
 // iOS turns notifications off for the whole app, so both rows share the answer, and it is said once.
 const [denied,setDenied]=useState(false);
 useEffect(()=>{if(any)void remindersAllowed().then(ok=>setDenied(!ok));},[any]);
 if(!Capacitor.isNativePlatform())return null;
 return (
  <Section title={t('settings.notifications')}>
   <NotifyRows kind="daily" denied={denied} setDenied={setDenied}/>
   <NotifyRows kind="fact" denied={denied} setDenied={setDenied}/>
   {denied&&<p className="st-help st-row">{t('remind.denied')}</p>}
  </Section>
 );
}
function NotifyRows({kind,denied,setDenied}:{kind:keyof typeof NOTIFY;denied:boolean;setDenied:(v:boolean)=>void}){
 const t=useT(),k=NOTIFY[kind];
 const on=useAtlas(s=>s.settings[k.on]);
 const time=useAtlas(s=>s.settings[k.time]);
 const setSetting=useAtlas(s=>s.setSetting);
 const timeId=useId();
 return (
  <>
   <SwitchRow label={t(k.label)} description={t(k.desc)} checked={on&&!denied}
    onChange={async v=>{if(v){const ok=await k.enable();setDenied(!ok);}else setSetting(k.on,false);}}/>
   {on&&!denied&&(
    <div className="st-row">
     <label htmlFor={timeId} className="st-label">{t('settings.reminderTime')}</label>
     <input id={timeId} type="time" className="st-time" value={time} onChange={e=>{if(e.target.value)setSetting(k.time,e.target.value);}}/>
    </div>
   )}
  </>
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
       <NotifySection/>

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
