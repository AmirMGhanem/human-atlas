import {useState} from 'react';
import {useT, type Key} from '../i18n';
import {haptic} from '../ui/haptics';
import type {MoveId} from './moves';
import SPOTS from './map.json';

// The body to tap at a joint: a picture with a dot on each joint and its name beside it. Dots and names are one button.
// Where they are comes from map.json, measured on the picture by the script that draws it.

const PLACES:{id:keyof typeof SPOTS;side:'l'|'r';/** Height of the name, in % of the picture. */y:number;move:MoveId}[]=[
 {id:'shoulder',side:'l',y:17,move:'shoulder'},{id:'elbow',side:'l',y:35,move:'bend'},{id:'hand',side:'l',y:53,move:'fist'},{id:'knee',side:'l',y:73,move:'knee'},
 {id:'eyes',side:'r',y:5,move:'gazeSide'},{id:'neck',side:'r',y:18,move:'headTurn'},{id:'chest',side:'r',y:32,move:'breath'},{id:'hip',side:'r',y:52,move:'hip'},{id:'ankle',side:'r',y:90,move:'ankle'},
];
export default function BodyMap({onPick}:{onPick:(m:MoveId)=>void}){
 const t=useT(),[on,setOn]=useState<string|null>(null);
 return (
  <div className="mv-map" role="group" aria-label={t('move.map')} dir="ltr">
   <img src="move/body.webp" alt="" draggable={false}/>
   <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{PLACES.map(p=>{const [x,y]=SPOTS[p.id];return <polyline key={p.id} points={`${p.side==='l'?25:75},${p.y} ${p.side==='l'?30:70},${p.y} ${x},${y}`} className={on===p.id?'is-on':undefined}/>;})}</svg>
   {PLACES.map(p=>(
    <button key={p.id} type="button" className={`mv-place is-${p.side}${on===p.id?' is-on':''}`} style={{top:`${p.y}%`}} onPointerDown={()=>setOn(p.id)} onPointerCancel={()=>setOn(null)} onPointerLeave={()=>setOn(null)} onClick={()=>{haptic.light();onPick(p.move);}}>
     <span dir="auto">{t(`move.place.${p.id}` as Key)}</span>
    </button>))}
   {/* The joints themselves can be tapped too. */}
   {PLACES.map(p=>{const [x,y]=SPOTS[p.id];return <span key={p.id} className={`mv-dot${on===p.id?' is-on':''}`} style={{left:`${x}%`,top:`${y}%`}} aria-hidden="true" onPointerDown={()=>setOn(p.id)} onPointerLeave={()=>setOn(null)} onClick={()=>{haptic.light();onPick(p.move);}}/>;})}
  </div>
 );
}
