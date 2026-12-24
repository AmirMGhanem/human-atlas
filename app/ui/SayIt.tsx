import {useEffect, useRef, useState} from 'react';
import {Turtle, Volume2} from 'lucide-react';
import type {Language} from '../languages';
import {useT} from '../i18n';
import {askVoices, hush, say, useVoices} from '../speech';
import {haptic} from './haptics';
import './sayit.css';

/** Hear a name: first at a normal pace, then slowly, and so on. The icon shows what the next tap does. */
export default function SayIt({name,language}:{name:string;language:Language}){
 const t=useT(),voice=useVoices(s=>s.languages.includes(language));
 const [slow,setSlow]=useState(false),[speaking,setSpeaking]=useState(false),turn=useRef(0);
 useEffect(askVoices,[]);
 // Another name, or none: be quiet and start over.
 useEffect(()=>()=>{if(turn.current){turn.current=0;hush();}setSlow(false);setSpeaking(false);},[name,language]);
 if(!voice)return null;
 const tap=()=>{
  // A tap while it is being said moves on to the other pace.
  const now=speaking?!slow:slow,id=++turn.current;
  haptic.light();setSlow(now);setSpeaking(true);
  void say(name,language,now).then(()=>{if(turn.current!==id)return;setSpeaking(false);setSlow(!now);});
 };
 const Icon=slow?Turtle:Volume2;
 return (
  <button type="button" className={`say${speaking?' is-on':''}`} aria-label={t(slow!==speaking?'say.slow':'say.normal',{name})} onClick={tap}>
   <span className="say-dot"><Icon size={19} className="ico-flip" aria-hidden="true"/></span>
  </button>
 );
}
