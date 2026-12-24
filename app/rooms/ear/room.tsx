import {useEffect, useState} from 'react';
import {AudioLines, Ear, Music} from 'lucide-react';
import {useT, type Key} from '../../i18n';
import {OrganStage} from '../stage';
import type {PlayProps, RoomDef, RoomSound} from '../def';
import type {Question} from '../registry';
import {hzOf, LEVELS, MODEL, placeOf} from './model';

const LIKE:[number,string][]=[[150,'drum'],[300,'hum'],[700,'sing'],[1500,'violin'],[4000,'whistle'],[7000,'bird'],[1e9,'hiss']];

/** The Pitch tab: one note at a time, and the place in the cochlea that answers it. */
function Pitch({set}:PlayProps){
 const t=useT(),[pitch,setPitch]=useState(.55),[loud,setLoud]=useState(.5);
 useEffect(()=>{set('play',1);return()=>set('play',0);},[set]);
 useEffect(()=>{set('pitch',pitch);set('loud',loud);},[set,pitch,loud]);
 const raw=hzOf(pitch),hz=raw<1000?Math.round(raw/10)*10:Math.round(raw/100)*100,x=placeOf(raw),like=LIKE.find(l=>raw<l[0])![1];
 return (
  <div className="hr-body">
   <p className="hr-state is-good" role="status">{t(x>.6?'ear.pitch.base':x>.33?'ear.pitch.middle':'ear.pitch.tip')}</p>
   <label className="hr-field"><span>{t('ear.pitch.pitch')}<em>{t(`ear.pitch.${like}` as Key)} · {t('ear.pitch.hz',{n:hz})}</em></span>
    <input className="hr-range" type="range" min={0} max={1} step={.005} value={pitch} aria-valuetext={`${t(`ear.pitch.${like}` as Key)}, ${t('ear.pitch.hz',{n:hz})}`} onChange={e=>setPitch(Number(e.target.value))}/></label>
   <label className="hr-field"><span>{t('ear.pitch.loud')}<em>{t(loud<.33?'ear.pitch.quiet':loud<.75?'ear.pitch.talk':'ear.pitch.shout')}</em></span>
    <input className="hr-range" type="range" min={0} max={1} step={.01} value={loud} onChange={e=>setLoud(Number(e.target.value))}/></label>
   <p className="hr-fine">{t(loud>=.75?'ear.pitch.care':'ear.pitch.tip2')}</p>
  </div>
 );
}

/** A soft pure tone at the chosen pitch in the Pitch tab; elsewhere just a faint blip as each wave lands. Never loud. */
class ToneSound implements RoomSound {
 private ctx:AudioContext|null=null;private osc:OscillatorNode|null=null;private gain:GainNode|null=null;private on=false;
 private v={play:0,pitch:.55,loud:.5};
 /** Must be called from a tap: iOS only starts audio on a user gesture. */
 start(){
  try{
   if(!this.ctx){const c=this.ctx=new AudioContext(),o=this.osc=c.createOscillator(),g=this.gain=c.createGain();o.type='sine';g.gain.value=0;o.frequency.value=this.hz();o.connect(g).connect(c.destination);o.start();}
   this.on=true;void this.ctx.resume().catch(()=>{});this.apply();if(!this.v.play)this.pulse();
  }catch{this.ctx=null;}
 }
 stop(){this.on=false;this.apply();const c=this.ctx;setTimeout(()=>{if(!this.on)void c?.suspend().catch(()=>{});},300);}
 set(name:string,v:number){if(name in this.v){this.v[name as keyof typeof this.v]=v;this.apply();}}
 pulse(){const c=this.ctx,g=this.gain;if(!c||!g||!this.on||this.v.play)return;const t=c.currentTime;this.osc!.frequency.setTargetAtTime(440,t,.01);g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(.045,t,.03);g.gain.setTargetAtTime(0,t+.16,.12);}
 private hz(){return Math.min(8000,hzOf(this.v.pitch));}
 private apply(){
  const c=this.ctx,g=this.gain;if(!c||!g)return;const t=c.currentTime,hz=this.hz();
  // Ears are keenest around 3 kHz, so those notes are played softer and low ones a little fuller.
  const even=hz<300?1:hz<1500?.62:.34,level=this.on&&this.v.play?Math.min(.12,(.02+.1*this.v.loud)*even):0;
  if(this.v.play)this.osc!.frequency.setTargetAtTime(hz,t,.03);g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(level,t,.05);
 }
 dispose(){this.on=false;void this.ctx?.close().catch(()=>{});this.ctx=null;}
}

const QUIZ:Question[]=[
 {at:'auricle',answer:'canal',options:['eustachian','canal','canals']},
 {at:'canal',answer:'eardrum',options:['eardrum','round-window','cochlea']},
 {at:'eardrum',answer:'malleus',options:['stapes','nerve','malleus']},
 {at:'malleus',answer:'incus',options:['incus','cochlea','stapes']},
 {at:'incus',answer:'stapes',options:['eardrum','stapes','vestibule']},
 {at:'stapes',answer:'cochlea',options:['nerve','eustachian','cochlea']},
 {at:'cochlea',answer:'basilar',options:['basilar','canals','ganglion']},
 {at:'basilar',answer:'inner-hair',options:['reissner','inner-hair','stria']},
 {at:'inner-hair',answer:'ganglion',options:['ganglion','tectorial','stapes']},
 {at:'ganglion',answer:'nerve',options:['balance-nerve','basilar','nerve']},
];

export const EAR:RoomDef={
 id:'ear',create:(host,events,opts)=>new OrganStage(host,events,opts,MODEL),
 levels:LEVELS,cutLevels:['canal'],
 journey:[null,'canal','eardrum','malleus','stapes','basilar','hair-bundle','nerve'],
 stepLevel:{1:'outer',4:'bones',5:'inner',6:'turn',7:'hair',8:'inner'},
 quiz:QUIZ,quizLevel:{auricle:'canal',eardrum:'bones',malleus:'bones',incus:'bones',stapes:'inner',cochlea:'inner',basilar:'turn','inner-hair':'turn',ganglion:'turn',nerve:'inner'},tapQuiz:true,
 behind:{journey:'canal',play:'inner',quiz:'canal'},
 Play:Pitch,icons:{journey:AudioLines,play:Music,badge:Ear},
 sound:()=>new ToneSound(),
};
