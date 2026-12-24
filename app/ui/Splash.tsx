import {useEffect, useState, type CSSProperties} from 'react';
import {useT} from '../i18n';
import './splash.css';

const EXIT_MS=650;
// Even when the anatomy loads instantly, the scan gets to finish its sweep instead of flashing past.
const MIN_SHOW_MS=1300;

/** Continues the native launch screen: a scan line sweeps down the glass body as the anatomy loads, then it fades away.
 *  progress is 0–1 while loading and null once the model is ready. */
export default function Splash({progress,error,onLeave,onGone}:{progress:number|null;error:string;onLeave:()=>void;onGone:()=>void}){
 const t=useT();
 const [gone,setGone]=useState(false),[shown,setShown]=useState(false);
 useEffect(()=>{const id=window.setTimeout(()=>setShown(true),MIN_SHOW_MS);return ()=>window.clearTimeout(id);},[]);
 const leaving=progress===null&&!error&&shown;
 useEffect(()=>{
  if(!leaving)return;
  onLeave();
  const id=window.setTimeout(()=>{setGone(true);onGone();},EXIT_MS);
  return ()=>window.clearTimeout(id);
 // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once as the splash starts to leave.
 },[leaving]);
 if(gone)return null;
 // The band starts just below the head, so the first frame already reads as a scan in progress.
 const scan=progress===null?1:.1+.9*progress;
 return (
  <div className={`sp${leaving?' is-leaving':''}`} role="status" aria-live="polite">
   <div className="sp-stage">
    <div className="sp-fig" style={{'--scan':scan} as CSSProperties}>
     <img src="splash/glass.webp" alt=""/>
     <img className="sp-inside" src="splash/inside.webp" alt=""/>
     <span className="sp-line" aria-hidden="true"/>
    </div>
   </div>
   <div className="sp-text">
    <p className="sp-name">Body Explorer</p>
    {error
     ?<p className="sp-status sp-error">{t('status.error',{detail:error})}</p>
     :<p className="sp-status">{t('status.loadingPct',{p:Math.round((progress??1)*100)})}</p>}
   </div>
  </div>
 );
}
