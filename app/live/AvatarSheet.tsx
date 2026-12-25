import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, Lock, Shirt, Shuffle, Smile, Sparkles, Stethoscope, UserRound, X} from 'lucide-react';
import {useT, type Key} from '../i18n';
import {haptic} from '../ui/haptics';
import {Avatar} from './Avatar';
import {usePro} from '../pro';
import {openPro} from '../offer';
import {useLive} from './client';
import {BACK, CLOTH, encode, EYES, HAIR_COLOR, HAND, HEAD, lockOf, LOCKS, NECK, OUTFIT, shuffled, SIZE, SKIN, type Slot, type Unlock} from './look';
import {have, useMe, wearable} from './me';

const TABS:{id:'look'|'face'|'clothes'|'gadgets'|'back';icon:typeof Shirt;slots:Slot[]}[]=[
 {id:'look',icon:UserRound,slots:['skin','hair','hairColor']},{id:'face',icon:Smile,slots:['face','eyes','beard']},{id:'clothes',icon:Shirt,slots:['outfit','color']},
 {id:'gadgets',icon:Stethoscope,slots:['hand','neck','head']},{id:'back',icon:Sparkles,slots:['back']},
];
const COLORS:Partial<Record<Slot,readonly string[]>>={skin:SKIN,hairColor:HAIR_COLOR,color:CLOTH,back:BACK};
const NAMED:Partial<Record<Slot,readonly string[]>>={eyes:EYES,outfit:OUTFIT,head:HEAD,neck:NECK,hand:HAND};

/** Small things are shown close up, or they'd all look the same. */
const CLOSE_UP:Partial<Record<Slot,string>>={hand:'58 56 64 64',neck:'27 54 66 66',head:'20 -2 80 80',eyes:'26 20 68 68',face:'26 20 68 68',beard:'26 26 68 68'};

/** The drawer to dress your own avatar: it changes live, everything free is one tap, and what isn't yet says how to get it. */
export default function AvatarSheet({onClose}:{onClose:()=>void}){
 const t=useT(),code=useMe(s=>s.look),setLook=useMe(s=>s.setLook),look=wearable(code),mine=have();
 usePro(s=>s.pro||s.gift||!s.available); // a purchase opens the extras at once
 // Inside a room Pro only says that it exists: friends are waiting.
 const canShow=useLive(s=>s.status==='off');
 const [tab,setTab]=useState(TABS[0]),[locked,setLocked]=useState<{slot:Slot;i:number;u:Unlock}|null>(null),[spin,setSpin]=useState(0);
 const body=useRef<HTMLDivElement>(null),box=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const before=document.activeElement as HTMLElement|null;box.current?.focus();
  const key=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();return;}
   if(e.key!=='Tab'||!box.current)return;
   const all=[...box.current.querySelectorAll<HTMLElement>('button:not(:disabled)')],first=all[0],last=all[all.length-1];
   if(e.shiftKey&&(document.activeElement===first||document.activeElement===box.current)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  };
  window.addEventListener('keydown',key,true);return()=>{window.removeEventListener('keydown',key,true);before?.focus?.();};
 },[onClose]);
 const nameOf=(slot:Slot,i:number)=>{const n=NAMED[slot]?.[i];return n==='none'||!n&&i===0&&(slot==='beard'||slot==='hair')?t('av.none'):n?t(`av.${n}` as Key):`${t(`av.${slot}` as Key)} ${i+1}`;};
 const how=(u:Unlock)=>'pro' in u?t('pro.outfit'):'level' in u?t('av.level',{n:u.level}):t(`badge.${u.badge}.how`);
 const pick=(slot:Slot,i:number)=>{
  const u=lockOf(slot,i,mine);if(u){setLocked({slot,i,u});haptic.light();return;}
  setLocked(null);setLook({...look,[slot]:i});haptic.light();
 };
 return createPortal(
  <div className="avs" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
   <div className="avs-box pl-live" role="dialog" aria-modal="true" aria-labelledby="avs-title" tabIndex={-1} ref={box}>
    <header className="avs-head">
     <h2 id="avs-title" className="avs-title">{t('av.title')}</h2>
     <button type="button" className="pl-round" aria-label={t('game.finish')} onClick={onClose}><X size={21}/></button>
    </header>
    <div className="avs-stage">
     <div className="avs-face" key={spin}><Avatar code={encode(look)}/></div>
     <button type="button" className="pl-btn avs-shuffle" onClick={()=>{setLocked(null);setLook(shuffled(mine));setSpin(n=>n+1);haptic.medium();}}><Shuffle size={18} aria-hidden="true"/>{t('av.shuffle')}</button>
    </div>
    <div className="avs-tabs" role="tablist" aria-label={t('av.title')}>
     {TABS.map(x=><button key={x.id} type="button" role="tab" id={`avt-${x.id}`} aria-selected={x===tab} aria-controls="avs-panel" onClick={()=>{setTab(x);setLocked(null);body.current?.scrollTo(0,0);haptic.light();}}><x.icon size={20} aria-hidden="true"/><span>{t(`av.tab.${x.id}`)}</span></button>)}
    </div>
    <div className="avs-body" id="avs-panel" role="tabpanel" aria-labelledby={`avt-${tab.id}`} ref={body}>
     {tab.slots.map(slot=>(
      <div key={slot} className="avs-group" role="group" aria-label={t(`av.${slot}` as Key)}>
       <h3>{tab.slots.length>1&&<span>{t(`av.${slot}` as Key)}</span>}{NAMED[slot]&&<small>{nameOf(slot,look[slot])}</small>}</h3>
       <div className={COLORS[slot]?'avs-colors':'avs-grid'}>
        {Array.from({length:SIZE[slot]},(_,i)=>{
         const u=lockOf(slot,i,mine),on=look[slot]===i;
         return <button key={i} type="button" className={`${COLORS[slot]?'avs-color':'avs-item'}${u?' is-locked':''}`} aria-pressed={on} aria-label={u?`${nameOf(slot,i)}. ${how(u)}`:nameOf(slot,i)} onClick={()=>pick(slot,i)}>
          {COLORS[slot]?<i style={{background:COLORS[slot]![i]}}/>:<Avatar view={CLOSE_UP[slot]} code={encode({...look,[slot]:i,...(slot==='hair'?{head:0}:slot==='eyes'||slot==='face'||slot==='beard'?{neck:look.neck===2?0:look.neck}:slot==='neck'?{hand:0}:{})})}/>}
          {'pro' in (LOCKS[slot]?.[i]??{})&&!on&&<span className="avs-pro">Pro</span>}{on&&<span className="avs-on"><Check size={13} strokeWidth={3.5} aria-hidden="true"/></span>}{u&&!('pro' in u)&&<span className="avs-lock"><Lock size={13} strokeWidth={2.6} aria-hidden="true"/></span>}
         </button>;})}
       </div>
       {locked?.slot===slot&&<p className="avs-how" role="status" ref={e=>e?.scrollIntoView({block:'nearest'})}><Lock size={16} aria-hidden="true"/><span><b>{nameOf(slot,locked.i)}</b> {how(locked.u)}</span>{'pro' in locked.u&&canShow&&<button type="button" className="pl-btn" onClick={()=>{haptic.light();openPro('outfits');}}>{t('pro.see')}</button>}</p>}
      </div>
     ))}
    </div>
    <div className="avs-foot"><button type="button" className="pl-go" onClick={()=>{onClose();haptic.medium();}}><Check size={21} aria-hidden="true"/>{t('game.finish')}</button></div>
   </div>
  </div>,document.body);
}
