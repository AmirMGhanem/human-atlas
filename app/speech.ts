import {Capacitor, registerPlugin} from '@capacitor/core';
import {create} from 'zustand';
import {localeOf, type Language} from './languages';
import {spoken} from './spoken';

// Hearing a name, with the voices that come with the phone (SpeechPlugin.swift) or the browser: no audio files, no
// network. A name is only ever said after a tap.

interface Native {
 languages:()=>Promise<{languages:string[]}>;
 speak:(o:{text:string;language:string;slow:boolean})=>Promise<{finished:boolean}>;
 stop:()=>Promise<void>;
}
const native=Capacitor.isNativePlatform()?registerPlugin<Native>('Speech'):null;
const synth=()=>typeof window!=='undefined'&&'speechSynthesis' in window?window.speechSynthesis:null;

/** The languages there is a voice for; empty until asked. Names in any other language get no button. */
export const useVoices=create<{languages:readonly string[]}>(()=>({languages:[]}));
let asked=false;
export function askVoices(){
 if(asked)return;asked=true;
 if(native){native.languages().then(r=>useVoices.setState({languages:r.languages})).catch(()=>{asked=false;});return;}
 const s=synth();if(!s)return;
 const read=()=>useVoices.setState({languages:[...new Set(s.getVoices().map(v=>v.lang.slice(0,2).toLowerCase()))]});
 read();s.addEventListener?.('voiceschanged',read);
}

/** Says a name; resolves when it has been said or was cut short. A new name replaces the one being said. */
export function say(name:string,language:Language,slow:boolean):Promise<void>{
 const text=spoken(name,language);
 if(native)return native.speak({text,language,slow}).then(()=>{},()=>{});
 const s=synth();if(!s)return Promise.resolve();
 return new Promise(done=>{
  const u=new SpeechSynthesisUtterance(text),tag=language==='en'?'en-US':localeOf(language);
  u.lang=tag;u.rate=slow?.5:.9;u.onend=u.onerror=()=>done();
  s.cancel();s.speak(u);
 });
}
export function hush(){if(native)void native.stop().catch(()=>{});else synth()?.cancel();}
