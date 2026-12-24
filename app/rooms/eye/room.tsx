import {useEffect, useState} from 'react';
import {Eye, Glasses, Sun, SunMedium} from 'lucide-react';
import {useT, type Key} from '../../i18n';
import {haptic} from '../../ui/haptics';
import {OrganStage} from '../stage';
import type {PlayProps, RoomDef} from '../def';
import type {Question} from '../registry';
import {focusOf, LEVELS, MODEL} from './model';

const SIGHTS=[[-1,'near'],[0,'normal'],[1,'far']] as const;

/** The See tab: change the light and the distance, and try eyes that focus too early or too late. */
function See({set}:PlayProps){
 const t=useT(),[light,setLight]=useState(.5),[near,setNear]=useState(0),[sight,setSight]=useState(0),[glasses,setGlasses]=useState(false);
 useEffect(()=>{set('play',1);return()=>set('play',0);},[set]);
 useEffect(()=>{set('light',light);set('near',near);set('sight',sight);set('glasses',glasses?1:0);},[set,light,near,sight,glasses]);
 const {z}=focusOf(near,sight,glasses?1:0),off=z+.765,state=Math.abs(off)<.06?'sharp':off>0?'early':'late';
 return (
  <div className="hr-body">
   <p className={`hr-state is-${state}`} role="status">{t(`eye.see.${state}` as Key)}</p>
   <label className="hr-field"><span>{t('eye.see.light')}<em>{t(light<.3?'eye.see.dark':light<.7?'eye.see.indoor':'eye.see.sun')}</em></span>
    <input className="hr-range" type="range" min={0} max={1} step={.01} value={light} onChange={e=>setLight(Number(e.target.value))}/></label>
   <label className="hr-field"><span>{t('eye.see.distance')}<em>{t(near<.25?'eye.see.away':near<.7?'eye.see.arm':'eye.see.book')}</em></span>
    <input className="hr-range" type="range" min={0} max={1} step={.01} value={near} onChange={e=>setNear(Number(e.target.value))}/></label>
   <div className="hr-choices" role="group" aria-label={t('eye.see.sight')}>
    {SIGHTS.map(([v,k])=><button key={k} type="button" className="hr-choice" aria-pressed={sight===v} onClick={()=>{setSight(v);if(!v)setGlasses(false);haptic.light();}}>{t(`eye.see.${k}` as Key)}</button>)}
   </div>
   {sight!==0&&<button type="button" className={`hr-btn is-wide${glasses?'':' is-primary'}`} onClick={()=>{setGlasses(!glasses);haptic.medium();}}><Glasses size={20} aria-hidden="true"/>{t(glasses?'eye.see.glassesOff':'eye.see.glassesOn')}</button>}
  </div>
 );
}

const QUIZ:Question[]=[
 {at:'cornea',answer:'aqueous',options:['vitreous','aqueous','retina']},
 {at:'aqueous',answer:'iris',options:['iris','optic-nerve','choroid']},
 {at:'iris',answer:'lens',options:['macula','cornea','lens']},
 {at:'lens',answer:'vitreous',options:['aqueous','vitreous','sclera']},
 {at:'vitreous',answer:'macula',options:['macula','optic-disc','ciliary-body']},
 {at:'macula',answer:'cones',options:['ganglion','pigment','cones']},
 {at:'cones',answer:'bipolar',options:['bipolar','pigment','optic-nerve']},
 {at:'bipolar',answer:'ganglion',options:['rods','ganglion','choroid']},
 {at:'ganglion',answer:'optic-nerve',options:['lens','macula','optic-nerve']},
];

export const EYE:RoomDef={
 id:'eye',create:(host,events,opts)=>new OrganStage(host,events,opts,MODEL),
 levels:LEVELS,cutLevels:['inside'],
 journey:['cornea','iris','lens','vitreous','macula','cones','ganglion','optic-nerve'],stepLevel:{6:'layers',7:'layers'},
 quiz:QUIZ,quizLevel:{cones:'layers',bipolar:'layers',ganglion:'layers'},tapQuiz:true,
 behind:{journey:'inside',play:'inside',quiz:'inside'},
 Play:See,icons:{journey:Sun,play:SunMedium,badge:Eye},
};
