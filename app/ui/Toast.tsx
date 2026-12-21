import {useEffect, useState} from 'react';
import './study.css';

// One short message at a time near the bottom ("Added to “Upper limb”"), with an optional action such as Undo.
interface ToastMsg {id:number;text:string;action?:{label:string;run:()=>void}}
type Listener=(t:ToastMsg)=>void;
const listeners=new Set<Listener>();let seq=0;
export function toast(text:string,action?:ToastMsg['action']){const t={id:++seq,text,action};for(const l of listeners)l(t);}

const SHOW_MS=2600,WITH_ACTION_MS=5000;

export default function Toast(){
 const [msg,setMsg]=useState<ToastMsg|null>(null);
 useEffect(()=>{const l:Listener=t=>setMsg(t);listeners.add(l);return ()=>{listeners.delete(l);};},[]);
 useEffect(()=>{
  if(!msg)return;
  const h=window.setTimeout(()=>setMsg(m=>m?.id===msg.id?null:m),msg.action?WITH_ACTION_MS:SHOW_MS);
  return ()=>window.clearTimeout(h);
 },[msg]);
 return (
  <div className="ts-region" role="status" aria-live="polite">
   {msg&&(
    <div key={msg.id} className="ts">
     <span className="ts-text">{msg.text}</span>
     {msg.action&&<button type="button" className="ts-action" onClick={()=>{msg.action!.run();setMsg(null);}}>{msg.action.label}</button>}
    </div>
   )}
  </div>
 );
}
