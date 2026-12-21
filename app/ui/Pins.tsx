import {useEffect, useRef, useState} from 'react';
import type {MarkerScreen} from '../viewer';
import {useT} from '../i18n';
import './study.css';

// Origin and insertion pins of the muscle card on screen. The viewer reports screen positions after every frame that
// moves them; the pins are moved directly in the DOM so camera motion never re-renders React.

type Listener=(m:MarkerScreen[])=>void;
const listeners=new Set<Listener>();
export const markerBus={emit:(m:MarkerScreen[])=>{for(const l of listeners)l(m);},on:(l:Listener)=>{listeners.add(l);return ()=>{listeners.delete(l);};}};

export default function Pins(){
 const t=useT();
 const [ids,setIds]=useState<string[]>([]);
 const nodes=useRef(new Map<string,HTMLDivElement>());
 const last=useRef(new Map<string,MarkerScreen>());
 const place=(el:HTMLDivElement,m:MarkerScreen)=>{el.style.transform=`translate3d(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px,0)`;el.classList.toggle('is-hidden',!m.visible);};
 useEffect(()=>markerBus.on(ms=>{
  const next=ms.map(m=>m.id);
  setIds(prev=>prev.length===next.length&&prev.every((id,i)=>id===next[i])?prev:next);
  last.current=new Map(ms.map(m=>[m.id,m]));
  for(const m of ms){const el=nodes.current.get(m.id);if(el)place(el,m);}
 }),[]);
 if(!ids.length)return null;
 return (
  <div className="pn" aria-hidden="true">
   {ids.map(id=>{
    const end=id.endsWith('origin')?'origin':'insertion';
    return (
     <div key={id} className={`pn-pin is-${end} is-hidden`} ref={el=>{if(!el){nodes.current.delete(id);return;}nodes.current.set(id,el);const m=last.current.get(id);if(m)place(el,m);}}>
      <span className="pn-dot"/>
      <span className="pn-label">{t(end==='origin'?'card.origin':'card.insertion')}</span>
     </div>
    );
   })}
  </div>
 );
}
