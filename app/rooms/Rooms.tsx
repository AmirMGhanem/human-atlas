import {lazy, Suspense, useEffect, useState} from 'react';
import {Check, X} from 'lucide-react';
import {useAtlas} from '../store';
import {useT, type Key} from '../i18n';
import {haptic} from '../ui/haptics';
import type {RoomDef} from './def';
import {LEVELS, ROOMS, type RoomId} from './registry';
import {NO_PROGRESS, useRooms} from './progress';
import OrganRoom from './OrganRoom';
import './rooms.css';

/** Each room's code is loaded when it is opened. */
const LOAD:Record<RoomId,()=>Promise<RoomDef>>={
 heart:()=>import('./heartRoom').then(m=>m.HEART),
 eye:()=>import('./eye/room').then(m=>m.EYE),
 ear:()=>import('./ear/room').then(m=>m.EAR),
 kidney:()=>import('./kidney/room').then(m=>m.KIDNEY),
 lungs:()=>import('./lungs/room').then(m=>m.LUNGS),
};

/** The "Explore inside" section: its home with every organ, or the room that is open. */
export default function Rooms({room,reduceMotion,dpr}:{room:RoomId|'home';reduceMotion:boolean;dpr:number}){
 const [def,setDef]=useState<RoomDef|null>(null);
 useEffect(()=>{if(room==='home'){setDef(null);return;}let on=true;void LOAD[room]().then(d=>{if(on)setDef(d);});return()=>{on=false;};},[room]);
 if(room==='home')return <RoomsHome/>;
 return def?.id===room?<OrganRoom key={room} def={def} reduceMotion={reduceMotion} dpr={dpr}/>:<div className={`hr is-${room}`}/>;
}

function RoomsHome(){
 const t=useT(),open=useAtlas(s=>s.openRoom),progress=useRooms(s=>s.rooms);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')open(null);};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[open]);
 return (
  <section className="hr rh" role="dialog" aria-modal="true" aria-label={t('rooms.title')}>
   <div className="rh-scroll">
    <header className="rh-head">
     <div><h2 className="rh-title">{t('rooms.title')}</h2><p className="rh-sub">{t('rooms.sub')}</p></div>
     <button type="button" className="hr-round" aria-label={t('rooms.close')} onClick={()=>{open(null);haptic.light();}}><X size={22} aria-hidden="true"/></button>
    </header>
    <ul className="rh-grid">
     {ROOMS.map(id=>{
      const p=progress[id]??NO_PROGRESS,total=LEVELS[id],done=p.best!==null;
      return (
       <li key={id}>
        <button type="button" className={`rh-card is-${id}`} onClick={()=>{open(id);haptic.medium();}}>
         <img className="rh-img" src={`rooms/${id}.webp`} alt="" draggable={false}/>
         <span className="rh-text">
          <span className="rh-name">{t(`${id}.name` as Key)}</span>
          <span className="rh-line">{t(`${id}.card` as Key)}</span>
          {done?<span className="rh-done"><Check size={15} aria-hidden="true"/>{t('rooms.explored')}</span>
           :p.reached>0&&<span className="rh-bar" role="img" aria-label={t('rooms.progress',{n:p.reached,total})}>{Array.from({length:total},(_,i)=><i key={i} className={i<p.reached?'is-on':''}/>)}</span>}
         </span>
        </button>
       </li>
      );
     })}
    </ul>
    <p className="rh-note">{t('rooms.note')}</p>
   </div>
  </section>
 );
}
