import {useEffect, useRef, useState} from 'react';
import {Activity, Droplet, HeartPulse} from 'lucide-react';
import {useT, type Key} from '../i18n';
import type {PlayProps, RoomDef} from './def';
import {DEPTHS, HeartScene} from './heartScene';
import {ecgAt} from './beat';
import {JOURNEY, QUIZ} from './journey';
import {HeartSound} from './sound';

const REST=68;
const rateKey=(b:number):Key=>b<58?'heart.rate.sleep':b<88?'heart.rate.rest':b<112?'heart.rate.walk':b<150?'heart.rate.jog':'heart.rate.sprint';

/** The Beat tab: change the heart rate and watch the heart and its ECG keep up. */
function Beat({set,clock}:PlayProps){
 const t=useT(),[bpm,setBpm]=useState(REST);
 useEffect(()=>{set('rate',bpm);},[bpm,set]);
 useEffect(()=>()=>set('rate',REST),[set]);
 return (
  <div className="hr-body">
   <div className="hr-bpm"><strong>{bpm}</strong><span>{t('heart.bpm')}</span><em>{t(rateKey(bpm))}</em></div>
   <Ecg clock={clock} label={t('heart.ecg')}/>
   <input className="hr-range" type="range" dir="ltr" min={45} max={180} step={1} value={bpm} aria-label={t('heart.rate')} aria-valuetext={`${bpm} ${t('heart.bpm')}`} onChange={e=>setBpm(Number(e.target.value))}/>
   <p className="hr-text">{t('heart.rateBody')}</p>
   <p className="hr-fine">{t('heart.perDay',{n:bpm*1440})} · {t('heart.typical')}</p>
  </div>
 );
}

/** A live ECG trace, drawn from the same clock that moves the heart. */
function Ecg({clock,label}:{clock:{current:((t:number,bpm:number)=>void)|null};label:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const c=ref.current;if(!c)return;
  const g=c.getContext('2d')!,dpr=Math.min(3,window.devicePixelRatio||1);
  let w=0,h=0,x=0,last=0,y0=0;
  const size=()=>{w=c.clientWidth;h=c.clientHeight;c.width=w*dpr;c.height=h*dpr;g.setTransform(dpr,0,0,dpr,0,0);x=0;y0=h*.72;};size();
  const ro=new ResizeObserver(size);ro.observe(c);
  clock.current=(t,bpm)=>{
   // The pen sweeps left to right, wiping a little ahead of itself like a bedside monitor.
   const now=performance.now(),dt=Math.min(.05,(now-(last||now))/1000);last=now;
   const nx=x+dt*92,y=h*.72-ecgAt(t,bpm)*h*.6;
   g.clearRect(x+1,0,26,h);g.strokeStyle='#FF8A7A';g.lineWidth=2.2;g.lineCap='round';g.lineJoin='round';
   if(dt>0){g.beginPath();g.moveTo(x,y0);g.lineTo(nx,y);g.stroke();}
   x=nx;y0=y;if(x>w){x=0;g.clearRect(0,0,26,h);}
  };
  return()=>{ro.disconnect();clock.current=null;};
 },[clock]);
 return <canvas ref={ref} className="hr-ecg" role="img" aria-label={label}/>;
}

export const HEART:RoomDef={
 id:'heart',create:(host,events,opts)=>new HeartScene(host,events,opts),
 levels:DEPTHS,cutLevels:['chambers'],journey:JOURNEY,quiz:QUIZ,tapQuiz:true,
 legend:[{key:'heart.legendLow',color:'#5b82dc'},{key:'heart.legendHigh',color:'#e5493a'}],
 behind:{journey:'chambers',play:'surface',quiz:'chambers'},
 Play:Beat,icons:{journey:Droplet,play:Activity,badge:HeartPulse},sound:()=>new HeartSound(),
};
