import {useEffect, useState} from 'react';
import {BookmarkPlus, Hand, Layers, Move3d} from 'lucide-react';
import {useAtlas} from '../store';
import {useT} from '../i18n';
import type {Key} from '../i18n';
import {haptic} from './haptics';
import './ui.css';

const STEPS:{key:Key;Icon:typeof Hand}[]=[{key:'tips.tap',Icon:Hand},{key:'tips.move',Icon:Move3d},{key:'tips.layers',Icon:Layers},{key:'tips.study',Icon:BookmarkPlus}];

/** Four first-run tips over the model, shown once after the splash. Selecting a structure counts as having got the idea. */
export default function Tips({ready}:{ready:boolean}){
 const t=useT();
 const seen=useAtlas(s=>s.settings.tipsSeen);
 const setSetting=useAtlas(s=>s.setSetting);
 const selection=useAtlas(s=>s.selection);
 const [step,setStep]=useState(0);
 const finish=()=>setSetting('tipsSeen',true);
 useEffect(()=>{if(selection&&ready&&!seen)finish();},[selection]); // eslint-disable-line react-hooks/exhaustive-deps
 if(seen||!ready)return null;
 const {key,Icon}=STEPS[step],last=step===STEPS.length-1;
 return (
  <section className="tp" aria-label={t('tips.label')} aria-live="polite">
   <div className="tp-card" key={step}>
    <Icon size={22} strokeWidth={1.75} className="tp-icon" aria-hidden="true"/>
    <p className="tp-text">{t(key)}</p>
   </div>
   <div className="tp-foot">
    <span className="tp-dots" role="img" aria-label={t('tips.step',{i:step+1,n:STEPS.length})}>
     {STEPS.map((_,i)=><span key={i} className={i===step?'is-on':''}/>)}
    </span>
    {!last&&<button type="button" className="tp-skip" onClick={finish}>{t('tips.skip')}</button>}
    <button type="button" className="tp-next" onClick={()=>{haptic.light();if(last)finish();else setStep(step+1);}}>
     {last?t('tips.done'):t('tips.next')}
    </button>
   </div>
  </section>
 );
}
