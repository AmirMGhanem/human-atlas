import {useEffect, useState} from 'react';
import {Activity, Wind} from 'lucide-react';
import {useT, type Key} from '../../i18n';
import {haptic} from '../../ui/haptics';
import type {PlayProps, RoomDef} from '../def';
import type {Question} from '../registry';
import {LEVELS, litres, LungStage, MODEL, reaching} from './model';
import {CARBON, OXYGEN} from './micro';

const CALM={rate:6,depth:.45};

/** The Breathe tab: how fast and how deep, and how much air that moves. */
function Breathe({set,clock}:PlayProps){
 const t=useT(),[rate,setRate]=useState(14),[depth,setDepth]=useState(.2),[calm,setCalm]=useState(false),[cue,setCue]=useState(0);
 const now=calm?CALM:{rate,depth},all=now.rate*litres(now.depth),fresh=5*Math.round(20*reaching(now.depth)),n=all<10?Math.round(all*2)/2:all<30?Math.round(all):Math.round(all/5)*5;
 useEffect(()=>{set('play',1);return()=>set('play',0);},[set]);
 useEffect(()=>{set('rate',now.rate);set('depth',now.depth);},[set,now.rate,now.depth]);
 useEffect(()=>{if(!calm)return;clock.current=(p,share)=>setCue(p<share?0:p<.9?1:2);return()=>{clock.current=null;};},[calm,clock]);
 const word=all<5?'light':all<10?'rest':all<25?'walk':all<55?'run':'hard';
 return (
  <div className="hr-body">
   {calm?<>
    <p className="hr-kicker">{t('lungs.breathe.calmTitle')}</p>
    <h3 className="hr-name">{t(cue===0?'lungs.breathe.in':cue===1?'lungs.breathe.out':'lungs.breathe.pause')}</h3>
    <p className="hr-text">{t('lungs.breathe.calmBody')}</p>
   </>:<>
    <p className="hr-bpm"><strong>{n}</strong><span>{t('lungs.breathe.unit')}</span><em>{t(`lungs.breathe.${word}` as Key)}</em></p>
    <label className="hr-field"><span>{t('lungs.breathe.rate')}<em>{t('lungs.breathe.perMinute',{n:rate})}</em></span>
     <input className="hr-range" type="range" min={8} max={40} step={1} value={rate} onChange={e=>setRate(Number(e.target.value))}/></label>
    <label className="hr-field"><span>{t('lungs.breathe.depth')}<em>{t(depth<.12?'lungs.breathe.shallow':depth<.5?'lungs.breathe.normal':'lungs.breathe.deep')}</em></span>
     <input className="hr-range" type="range" min={0} max={1} step={.01} value={depth} onChange={e=>setDepth(Number(e.target.value))}/></label>
    <p className={`hr-state${fresh>=60?' is-good':''}`} role="status">{t(fresh>=60?'lungs.breathe.fresh':'lungs.breathe.waste',{n:fresh})}</p>
   </>}
   <button type="button" className={`hr-btn is-wide${calm?' is-primary':''}`} onClick={()=>{setCalm(!calm);haptic.medium();}}><Wind size={20} aria-hidden="true"/>{t(calm?'lungs.breathe.stop':'lungs.breathe.calm')}</button>
  </div>
 );
}

const QUIZ:Question[]=[
 {at:'larynx',answer:'trachea',options:['diaphragm','trachea','veins']},
 {at:'trachea',answer:'main-bronchi',options:['main-bronchi','bronchioles','arteries']},
 {at:'main-bronchi',answer:'bronchi',options:['larynx','alveoli','bronchi']},
 {at:'bronchi',answer:'bronchioles',options:['alveoli','bronchioles','trachea']},
 {at:'bronchioles',answer:'alveoli',options:['alveoli','muscle','veins']},
 {at:'alveoli',answer:'surfactant',options:['red-cells','capillary','surfactant']},
 {at:'surfactant',answer:'type1',options:['type1','macrophage','capillary']},
 {at:'type1',answer:'capillary',options:['alveoli','capillary','muscle']},
 {at:'capillary',answer:'red-cells',options:['type2','diaphragm','red-cells']},
 {at:'red-cells',answer:'veins',options:['veins','arteries','bronchioles']},
];

export const LUNGS:RoomDef={
 id:'lungs',create:(host,events,opts)=>new LungStage(host,events,opts,MODEL),
 levels:LEVELS,cutLevels:[],
 journey:['trachea','carina','bronchi',null,null,null,'carbon-dioxide',null],
 stepLevel:{4:'sacs',5:'alveolus',6:'barrier',7:'barrier'},
 legend:[{key:'lungs.oxygen',color:OXYGEN},{key:'lungs.carbon-dioxide',color:CARBON}],
 quiz:QUIZ,quizLevel:{alveoli:'alveolus',surfactant:'barrier',type1:'barrier',capillary:'barrier','red-cells':'sacs',veins:'blood'},tapQuiz:true,
 behind:{journey:'airways',play:'diaphragm',quiz:'airways'},
 Play:Breathe,icons:{journey:Wind,play:Activity,badge:Wind},
};
