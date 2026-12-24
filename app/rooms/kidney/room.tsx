import {useEffect, useState} from 'react';
import {Bean, Droplet, GlassWater} from 'lucide-react';
import {useT, type Key} from '../../i18n';
import {OrganStage} from '../stage';
import type {PlayProps, RoomDef} from '../def';
import type {Question} from '../registry';
import {balance, urine} from './duct';
import {LEVELS, MODEL} from './model';

/** The Water tab: how much you have drunk, and what the kidney does about it. */
function Water({set}:PlayProps){
 const t=useT(),[drunk,setDrunk]=useState(.5);
 useEffect(()=>{set('play',1);return()=>set('play',0);},[set]);
 useEffect(()=>{set('drunk',drunk);},[set,drunk]);
 const b=balance(drunk),state=drunk<.34?'dry':drunk<.67?'fine':'full',litres=b.litres<3?Math.round(b.litres*2)/2:Math.round(b.litres);
 return (
  <div className="hr-body">
   <p className="hr-bpm"><strong>{t('kidney.water.litres',{n:litres.toLocaleString()})}</strong><span>{t('kidney.water.perDay')}</span></p>
   <label className="hr-field"><span>{t('kidney.water.drunk')}<em>{t(`kidney.water.${state}` as Key)}</em></span>
    <input className="hr-range" type="range" min={0} max={1} step={.01} value={drunk} onChange={e=>setDrunk(Number(e.target.value))}/></label>
   <p className="hr-state is-good" role="status">{t(`kidney.water.${state}Body` as Key)}</p>
   <p className="hr-legend"><span style={{'--c':`#${urine(b.dark).getHexString()}`} as React.CSSProperties}>{t(`kidney.water.${state}Urine` as Key)}</span><span style={{'--c':'#c07bff'} as React.CSSProperties}>{t(`kidney.water.${state}Adh` as Key)}</span></p>
  </div>
 );
}

const QUIZ:Question[]=[
 {at:'artery',answer:'artery-branches',options:['artery-branches','ureter','minor-calyces']},
 {at:'artery-branches',answer:'glomerulus',options:['collecting','glomerulus','pelvis']},
 {at:'glomerulus',answer:'bowman',options:['efferent','loop','bowman']},
 {at:'bowman',answer:'proximal',options:['proximal','distal','collecting']},
 {at:'proximal',answer:'loop',options:['glomerulus','loop','collecting']},
 {at:'loop',answer:'distal',options:['proximal','minor-calyces','distal']},
 {at:'distal',answer:'collecting',options:['collecting','bowman','loop']},
 {at:'collecting',answer:'minor-calyces',options:['ureter','minor-calyces','vein']},
 {at:'minor-calyces',answer:'pelvis',options:['pyramids','capsule','pelvis']},
 {at:'pelvis',answer:'ureter',options:['ureter','vein','sinus']},
];
const NEPHRON=['glomerulus','bowman','proximal','loop','distal','collecting'];

export const KIDNEY:RoomDef={
 id:'kidney',create:(host,events,opts)=>new OrganStage(host,events,opts,MODEL),
 levels:LEVELS,cutLevels:['cut'],
 journey:['artery','artery-branches',null,'proximal','loop','distal','collecting','ureter'],stepLevel:{3:'filter',4:'nephron',5:'nephron',6:'nephron',7:'nephron',8:'drainage'},
 legend:[{key:'kidney.legend.blood',color:'#e5533f'},{key:'kidney.legend.water',color:'#5fb8ff'},{key:'kidney.legend.waste',color:'#e0aa26'}],
 quiz:QUIZ,quizLevel:{...Object.fromEntries(NEPHRON.map(k=>[k,'nephron'])),'minor-calyces':'drainage',pelvis:'drainage',ureter:'drainage'},tapQuiz:true,
 behind:{journey:'blood',play:'water',quiz:'blood'},
 Play:Water,icons:{journey:Droplet,play:GlassWater,badge:Bean},
};
