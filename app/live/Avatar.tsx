import {memo, type ReactNode} from 'react';
import {BACK, BEARD, CLOTH, decode, EYES, FACE, HAIR, HAIR_COLOR, HAND, HEAD, NECK, OUTFIT, SKIN, type Look} from './look';

// The avatars, drawn here from scratch (no pictures loaded): a head-and-shoulders figure on a 120 × 120 field, in layers
// from back to front. Every option draws itself at a fixed place, so any combination fits together.

const INK='#1C2A33';
/** Lighter (k > 0) or darker (k < 0). */
const shade=(hex:string,k:number)=>`color-mix(in srgb, ${hex} ${100-Math.abs(k)}%, ${k<0?'#14202A':'#fff'})`;

/** `body` false leaves out the backdrop (the podium stands on its own). */
export const Avatar=memo(function Avatar({code,label,backdrop=true,className='',view='0 0 120 120'}:{code:string;label?:string;backdrop?:boolean;className?:string;/** A part of it, larger (viewBox). */view?:string}){
 const l=decode(code);
 return <svg viewBox={view} className={`av ${className}`} {...(label?{role:'img','aria-label':label}:{'aria-hidden':true})}><Figure l={l} backdrop={backdrop}/></svg>;
});

function Figure({l,backdrop}:{l:Look;backdrop:boolean}){
 const skin=SKIN[l.skin],dark=shade(skin,-22),hair=HAIR_COLOR[l.hairColor],cloth=CLOTH[l.color],h=HAIR[l.hair],covered=h==='hijab';
 return <>
  {backdrop&&<><rect width="120" height="120" fill={BACK[l.back]}/><circle cx="60" cy="58" r="44" fill="#fff" opacity=".3"/></>}
  <HairBack h={h} c={hair}/>
  <path d="M50 66h20v22c0 7-20 7-20 0z" fill={dark}/>
  <Outfit k={OUTFIT[l.outfit]} c={cloth} skin={skin} dark={dark}/>
  {!covered&&<><circle cx="37" cy="53" r="5.5" fill={skin}/><circle cx="83" cy="53" r="5.5" fill={skin}/><circle cx="37" cy="53.5" r="2.4" fill={dark}/><circle cx="83" cy="53.5" r="2.4" fill={dark}/></>}
  <path d="M60 24c16 0 24 11 24 27 0 17-11 28-24 28S36 68 36 51c0-16 8-27 24-27z" fill={skin}/>
  <Beard k={BEARD[l.beard]} c={h==='none'||h==='hijab'||h==='turban'||h==='cap'||h==='kippah'?'#3B2A22':hair}/>
  <Face k={FACE[l.face]} dark={dark} deep={l.skin>=5}/>
  <HairFront h={h} c={hair}/>
  <Eyewear k={EYES[l.eyes]}/>
  <Neck k={NECK[l.neck]}/>
  <Headgear k={HEAD[l.head]}/>
  <Held k={HAND[l.hand]} skin={skin} dark={dark} sleeve={OUTFIT[l.outfit]==='coat'?'#F4F8FA':cloth}/>
 </>;
}

// ---------- hair and head coverings ----------
function HairBack({h,c}:{h:typeof HAIR[number];c:string}){
 const d=shade(c,-24);
 if(h==='long')return <path d="M60 17c-22 0-31 15-30 36 1 18-4 27-7 38 8 6 20 7 26 5V60h22v36c6 2 18 1 26-5-3-11-8-20-7-38 1-21-8-36-30-36z" fill={d}/>;
 if(h==='bob')return <path d="M60 17c-22 0-30 15-29 33 0 13-2 21-5 27 6 4 16 4 21 2h26c5 2 15 2 21-2-3-6-5-14-5-27 1-18-7-33-29-33z" fill={d}/>;
 if(h==='curls')return <g fill={d}>{[[34,38,13],[31,54,11],[36,67,8],[86,38,13],[89,54,11],[84,67,8],[46,24,13],[74,24,13],[60,19,13]].map(([x,y,r],i)=><circle key={i} cx={x} cy={y} r={r}/>)}</g>;
 if(h==='tail')return <path d="M82 32c16-4 24 8 22 24-1 12-5 18-12 24 1-8-2-12-5-18-4-8-9-20-5-30z" fill={d}/>;
 if(h==='bun')return <><circle cx="60" cy="15" r="10" fill={c}/><path d="M53 12c3-3 9-4 13-1" stroke={d} strokeWidth="2" fill="none" strokeLinecap="round"/></>;
 if(h==='hijab')return <path d="M60 15c-25 0-33 18-32 38 1 17-6 26-6 38 14 14 62 14 76 0 0-12-7-21-6-38 1-20-7-38-32-38z" fill={d}/>;
 return null;
}
function HairFront({h,c}:{h:typeof HAIR[number];c:string}){
 const d=shade(c,-20),hi=shade(c,18),top='M35 51c-3-21 8-32 25-32s28 11 25 32c-2-7-5-12-9-15-10 3-22 3-32 0-4 3-7 8-9 15z';
 switch(h){
  case 'none':return null;
  case 'short':return <><path d="M35 50C30 28 42 17 58 18c4-3 9-4 14-1 10 2 16 14 13 33-2-7-4-11-8-14-12 3-20 0-26-4-4 7-13 7-16 18z" fill={c}/><path d="M47 25c6-3 13-3 18-1" stroke={hi} strokeWidth="2.4" fill="none" strokeLinecap="round"/></>;
  case 'crop':return <><path d="M36 46c-2-17 8-25 24-25s26 8 24 25c-2-5-4-8-7-10-11-2-23-2-34 0-3 2-5 5-7 10z" fill={c}/><path d="M44 28c10-5 22-5 32 0" stroke={hi} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7"/></>;
  case 'bun':return <><path d={top} fill={c}/><path d="M46 27c4-4 10-6 16-5" stroke={hi} strokeWidth="2.2" fill="none" strokeLinecap="round"/></>;
  case 'long':return <><path d="M34 56c-4-26 8-38 26-38s30 12 26 38c-2-9-6-15-12-19-5-1-10-4-13-9-4 8-17 9-21 14-3 4-5 8-6 14z" fill={c}/><path d="M45 28c4-4 9-5 13-5" stroke={hi} strokeWidth="2.2" fill="none" strokeLinecap="round"/></>;
  case 'curls':return <g fill={c}>{[[39,36,8],[47,28,9],[58,24,9],[69,25,9],[78,32,9],[83,41,6],[36,44,6]].map(([x,y,r],i)=><circle key={i} cx={x} cy={y} r={r}/>)}</g>;
  case 'bob':return <><path d="M34 54c-3-24 8-36 26-36s29 12 26 36c-2-6-3-10-4-13-14 1-30 1-44 0-1 3-2 7-4 13z" fill={c}/><path d="M44 27c5-4 10-5 16-5" stroke={hi} strokeWidth="2.2" fill="none" strokeLinecap="round"/></>;
  case 'tail':return <><path d={top} fill={c}/><path d="M82 30c4 0 6 3 6 6l-6 1z" fill={d}/><path d="M46 27c5-4 11-5 17-4" stroke={hi} strokeWidth="2.2" fill="none" strokeLinecap="round"/></>;
  case 'braids':return <><path d="M34 54c-4-24 8-36 26-36s30 12 26 36c-2-8-6-14-12-17-6-1-11-5-14-10-3 5-8 9-14 10-6 3-10 9-12 17z" fill={c}/><path d="M60 19v9" stroke={d} strokeWidth="1.6"/>{[33,87].map(x=><g key={x}>{[58,68,78,88].map((y,i)=><ellipse key={y} cx={x+(x<60?-1:1)*i*.6} cy={y} rx={6-i*.4} ry="6" fill={i%2?d:c}/>)}<circle cx={x+(x<60?-2:2)} cy="96" r="3.6" fill="#FFC94D"/></g>)}</>;
  case 'hijab':return <><path fillRule="evenodd" d="M60 15c-25 0-32 17-31 37 1 18-3 27 2 38 14 11 44 11 58 0 5-11 1-20 2-38 1-20-6-37-31-37zM60 31c14 0 20 9 20 22 0 15-9 24-20 24s-20-9-20-24c0-13 6-22 20-22z" fill={c}/><path d="M39 72c6 12 30 16 46 8M34 80c10 14 40 16 54 4" stroke={d} strokeWidth="2.4" fill="none" strokeLinecap="round"/><path d="M42 24c5-4 11-5 17-5" stroke={hi} strokeWidth="2.4" fill="none" strokeLinecap="round"/></>;
  case 'turban':return <><path d="M32 43C28 20 42 9 60 9s32 11 28 34c-6-6-14-9-22-10l-6 7-6-7c-8 1-16 4-22 10z" fill={c}/><path d="M34 37c8-12 18-17 30-19M86 37C78 24 70 18 58 14M38 26c7-7 14-10 22-11M60 40l-6-7c3-5 9-5 12 0z" stroke={d} strokeWidth="2.2" fill="none" strokeLinecap="round"/><path d="M60 40l-6-7c3-5 9-5 12 0z" fill={hi}/></>;
  case 'cap':return <><path d="M34 45c-6-22 8-33 26-33s32 11 26 33c-2-4-5-6-8-7-12-3-24-3-36 0-3 1-6 3-8 7z" fill={c}/><path d="M34 45c8-9 44-9 52 0-2-4-5-7-8-9-12-4-24-4-36 0-3 2-6 5-8 9z" fill={d}/>{[[46,24],[60,19],[74,24],[53,31],[68,31]].map(([x,y])=><path key={x} d={`M${x-2.5} ${y}h5M${x} ${y-2.5}v5`} stroke="#fff" strokeWidth="1.7" strokeLinecap="round" opacity=".7"/>)}</>;
  case 'kippah':return <><path d="M35 50C30 28 42 18 58 19c4-2 9-2 14 0 10 2 16 13 13 31-2-7-4-11-8-14-12 3-20 0-26-4-4 7-13 7-16 18z" fill="#3B2A22"/><path d="M41 24c1-15 37-15 38 0-10-5-28-5-38 0z" fill={c}/><path d="M43 23.500c10-4.5 24-4.5 34 0" stroke={hi} strokeWidth="1.8" fill="none"/></>;
 }
}

// ---------- face ----------
/** `deep`: on dark skin the eyes get some white around them, so the expression stays readable. */
function Face({k,dark,deep}:{k:typeof FACE[number];dark:string;deep:boolean}){
 const INK=deep?'#130C0A':'#1C2A33';
 const eye=(x:number,r=3)=><g key={x}>{deep&&<ellipse cx={x} cy="51.8" rx={r+1.3} ry={r+1.2} fill="#EFE6DE"/>}<ellipse cx={x} cy="52" rx={r} ry={r*1.15} fill={INK}/><circle cx={x+1} cy="50.8" r="1" fill="#fff"/></g>;
 const arc=(x:number,up=true)=><path key={x} d={up?`M${x-4} 53q4-5 8 0`:`M${x-4} 51q4 4 8 0`} stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round"/>;
 const brows=(dy:number,tilt=0)=><g stroke={INK} strokeWidth="2" strokeLinecap="round" opacity=".62"><path d={`M46.5 ${44-dy+tilt}q4-2.2 8 0`} fill="none"/><path d={`M65.5 ${44-dy}q4-2.2 8 ${tilt}`} fill="none"/></g>;
 return <>
  <ellipse cx="45" cy="61" rx="4.4" ry="2.8" fill="#FF7E79" opacity=".32"/><ellipse cx="75" cy="61" rx="4.4" ry="2.8" fill="#FF7E79" opacity=".32"/>
  <path d="M58.4 58.2q1.8 1.6 3.4 0" stroke={dark} strokeWidth="2" fill="none" strokeLinecap="round"/>
  {k==='smile'&&<>{eye(50.5)}{eye(69.5)}{brows(0)}<path d="M53 65q7 6.4 14 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round"/></>}
  {k==='grin'&&<>{eye(50.5)}{eye(69.5)}{brows(1.5)}<path d="M51.5 63.6h17c0 6-3.8 9.4-8.5 9.4s-8.5-3.4-8.5-9.4z" fill={INK}/><path d="M53 63.6h14v2.2q-7 1.6-14 0z" fill="#fff"/><path d="M56 71.2q4-2.6 8 0-4 2.4-8 0z" fill="#FF8A86"/></>}
  {k==='wink'&&<>{eye(50.5)}{arc(69.5)}{brows(1)}<path d="M53 64.6q8 7 13.6-1" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round"/></>}
  {k==='calm'&&<>{arc(50.5,false)}{arc(69.5,false)}{brows(-.5)}<path d="M54.5 65.6q5.5 3.6 11 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round"/></>}
  {k==='wow'&&<>{eye(50.5,3.5)}{eye(69.5,3.5)}{brows(3)}<ellipse cx="60" cy="67.4" rx="3.7" ry="4.7" fill={INK}/><ellipse cx="60" cy="69.4" rx="2.2" ry="1.8" fill="#FF8A86"/></>}
  {k==='proud'&&<>{arc(50.5)}{arc(69.5)}{brows(1.5)}<path d="M52 64q8 8.4 16 0z" fill={INK}/><path d="M53.4 64h13.2v1.6q-6.6 1.4-13.2 0z" fill="#fff"/></>}
 </>;
}
function Beard({k,c}:{k:typeof BEARD[number];c:string}){
 if(k==='none')return null;
 const jaw='M37 55c1 5 3 7 7 7 5 0 8-3.4 16-3.4S71 62 76 62c4 0 6-2 7-7 1 15-9 25.5-23 25.500S36 70 37 55z';
 if(k==='stubble')return <path d={jaw} fill={c} opacity=".26"/>;
 if(k==='moustache')return <path d="M60 60.400c-3-1.8-8-1-11 3.2 3.6 1.2 8.6.6 11-1 2.4 1.6 7.4 2.2 11 1-3-4.2-8-5-11-3.200z" fill={c}/>;
 if(k==='short')return <path fillRule="evenodd" d={`${jaw}M52.5 63.500c3-1.7 12-1.7 15 0 1 5-2.5 9-7.5 9s-8.5-4-7.5-9z`} fill={c}/>;
 return <path fillRule="evenodd" d="M36.5 53c1.5 6 3.5 8 7.5 8 5 0 8-3 16-3s11 3 16 3c4 0 6-2 7.5-8 2 20-8 36-23.5 36S34.5 73 36.5 53zM52.5 63.500c3-1.7 12-1.7 15 0 1 5-2.5 8.5-7.5 8.500s-8.5-3.5-7.5-8.500z" fill={c}/>;
}
function Eyewear({k}:{k:typeof EYES[number]}){
 const f={fill:'none',stroke:'#22303A',strokeWidth:2.4} as const;
 if(k==='round')return <g {...f}><circle cx="50.5" cy="52" r="8"/><circle cx="69.5" cy="52" r="8"/><path d="M58.5 51q1.5-1.4 3 0M42.5 51l-5-1.500M77.5 51l5-1.5"/></g>;
 if(k==='square')return <g {...f}><rect x="42" y="45.5" width="16" height="13" rx="4"/><rect x="62" y="45.5" width="16" height="13" rx="4"/><path d="M58 50.500h4M42 49.500l-5-1M78 49.500l5-1"/></g>;
 if(k==='loupes')return <g><g fill="#DDF3F8" opacity=".5"><rect x="42" y="45" width="16" height="13" rx="4"/><rect x="62" y="45" width="16" height="13" rx="4"/></g><g {...f}><rect x="42" y="45" width="16" height="13" rx="4"/><rect x="62" y="45" width="16" height="13" rx="4"/><path d="M58 50h4M42 49l-5-1M78 49l5-1"/></g>{[51,69].map(x=><g key={x}><rect x={x-5} y="48" width="10" height="9" rx="2.5" fill="#33444F"/><ellipse cx={x} cy="57" rx="5" ry="3.2" fill="#5B7482"/><ellipse cx={x} cy="57" rx="3.4" ry="2" fill="#9FE4F2"/></g>)}</g>;
 if(k==='goggles')return <g><path d="M39 46c10-4 32-4 42 0 2 6 1 12-3 14-5 2.4-12 1.6-15-2h-6c-3 3.6-10 4.4-15 2-4-2-5-8-3-14z" fill="#8FD9E8" opacity=".5"/><path d="M39 46c10-4 32-4 42 0 2 6 1 12-3 14-5 2.4-12 1.6-15-2h-6c-3 3.6-10 4.4-15 2-4-2-5-8-3-14z" fill="none" stroke="#2E7F92" strokeWidth="2.4"/><path d="M45 48.500l-3 6M50 48l-4 9" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity=".85"/></g>;
 return null;
}

// ---------- clothes ----------
const BODY='M14 122c0-22 13-33 32-36 4 6 24 6 28 0 19 3 32 14 32 36z';
function Outfit({k,c,skin,dark}:{k:typeof OUTFIT[number];c:string;skin:string;dark:string}):ReactNode{
 const d=shade(c,-20),hi=shade(c,22),sleeves=<path d="M30 122c0-9 .600-14 2.4-19M90 122c0-9-.600-14-2.4-19" stroke={d} strokeWidth="2.2" fill="none" strokeLinecap="round"/>;
 const vneck=(fill:string)=><><path d="M46 86l14 20 14-20c-4 6-24 6-28 0z" fill={skin}/><path d="M50 88.500c4 3 16 3 20 0l-3 4.500H53z" fill={dark} opacity=".55"/><path d="M45 85.500l15 21.5 15-21.5" stroke={fill} strokeWidth="4" fill="none" strokeLinejoin="round" strokeLinecap="round"/></>;
 if(k==='scrubs')return <><path d={BODY} fill={c}/>{vneck(d)}{sleeves}<path d="M71 107h12v11H71z" fill={d} opacity=".5"/></>;
 if(k==='coat')return <><path d={BODY} fill="#F4F8FA"/><path d="M44 86.500L52 122h16l8-35.500c-4 6-28 6-32 0z" fill={c}/>{vneck(d)}<path d="M44 85l-8 9 7 5-3 5 12 18M76 85l8 9-7 5 3 5-12 18" fill="#F4F8FA" stroke="#C3D0D8" strokeWidth="2" strokeLinejoin="round"/><path d="M30 122c0-9 .600-14 2.4-19M90 122c0-9-.600-14-2.4-19" stroke="#C3D0D8" strokeWidth="2.2" fill="none" strokeLinecap="round"/><path d="M82 110h9v10h-9z" fill="#fff" stroke="#C3D0D8" strokeWidth="1.6"/><path d="M85 106v7" stroke="#C8443F" strokeWidth="2.2" strokeLinecap="round"/><path d="M88.4 107v6" stroke="#2C6FB5" strokeWidth="2.2" strokeLinecap="round"/></>;
 if(k==='hoodie')return <><path d="M38 88c4-10 40-10 44 0 2 8-8 14-22 14s-24-6-22-14z" fill={d}/><path d={BODY} fill={c}/><path d="M44 86c2 12 30 12 32 0 6 2 7 6 4 10-8 11-32 11-40 0-3-4-2-8 4-10z" fill={hi}/><path d="M47 87c4 8 22 8 26 0-4 4-22 4-26 0z" fill={dark}/><path d="M52 101v11M68 101v9" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/>{sleeves}</>;
 if(k==='pulse')return <><path d={BODY} fill={c}/><path d="M45 86c3 11 27 11 30 0-3 5-27 5-30 0z" fill={d}/>{sleeves}<path d="M34 110h12l3-6 5 13 5-17 5 14 3-4h19" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinejoin="round" strokeLinecap="round"/></>;
 if(k==='medic')return <><path d={BODY} fill={c}/><path d="M46 86l-6 6 14 12 6-8 6 8 14-12-6-6c-4 6-24 6-28 0z" fill={d}/><path d="M60 97v25" stroke={d} strokeWidth="2.2"/><path d="M18 106c8 3 20 4 39 4M102 106c-8 3-20 4-39 4" stroke="#F5F1C8" strokeWidth="5"/><path d="M18 106c8 3 20 4 39 4M102 106c-8 3-20 4-39 4" stroke="#fff" strokeWidth="1.6"/><path d="M77 100.500h9M81.5 96v9" stroke="#fff" strokeWidth="3.2" strokeLinecap="round"/></>;
 if(k==='ribs')return <><path d={BODY} fill="#1B2630"/><path d="M45 86c3 11 27 11 30 0-3 5-27 5-30 0z" fill={c}/><path d="M60 100v22M57 102c-9-1-15 1-19 6M63 102c9-1 15 1 19 6M57 109c-8-1-13 1-17 5M63 109c8-1 13 1 17 5M57 116c-6-1-11 1-14 4M63 116c6-1 11 1 14 4" stroke="#F4EFDF" strokeWidth="3.4" fill="none" strokeLinecap="round"/><path d="M30 122c0-9 .600-14 2.4-19M90 122c0-9-.600-14-2.4-19" stroke="#0E161C" strokeWidth="2.2" fill="none" strokeLinecap="round"/></>;
 if(k==='professor')return <><path d={BODY} fill="#7A5638"/><path d="M45 86.500L53 122h14l8-35.500c-4 6-26 6-30 0z" fill="#FBF6E6"/><path d="M53 122l2-17h10l2 17z" fill={c}/><path d="M44 85l-9 11 8 4-2 4 14 18M76 85l9 11-8 4 2 4-14 18" fill="#8C6645" stroke="#5E4029" strokeWidth="1.8" strokeLinejoin="round"/><path d="M60 96l-10-5.500v11zM60 96l10-5.500v11z" fill={c} stroke={d} strokeWidth="1.4" strokeLinejoin="round"/><rect x="57" y="92.500" width="6" height="7" rx="2" fill={d}/><path d="M30 122c0-9 .600-14 2.4-19M90 122c0-9-.600-14-2.4-19" stroke="#5E4029" strokeWidth="2.2" fill="none" strokeLinecap="round"/></>;
 return <><path d={BODY} fill={c}/><path d="M44 86c3 12 29 12 32 0-3 5-29 5-32 0z" fill={hi}/><path d="M26 99c20 9 48 9 68 0" stroke={hi} strokeWidth="2" fill="none" opacity=".7"/>{sleeves}<path d="M40 112c12 4 28 4 40 0" stroke={d} strokeWidth="2.2" fill="none" strokeLinecap="round"/><path d="M76 112l6 8M76 112l1 9" stroke={d} strokeWidth="2.2" strokeLinecap="round"/></>;
}

// ---------- gadgets ----------
function Neck({k}:{k:typeof NECK[number]}){
 if(k==='stethoscope'||k==='gold'){const tube=k==='gold'?'#6B4A12':'#26343E',metal=k==='gold'?'#FFC94D':'#C9D6DD';return <>
  <path d="M45 84c-4 16 3 24 13 24M75 84c4 14-1 22-7 26" stroke={tube} strokeWidth="4" fill="none" strokeLinecap="round"/><path d="M58 108c5 0 7 2 7 6v8" stroke={tube} strokeWidth="4" fill="none" strokeLinecap="round"/>
  <circle cx="67" cy="110" r="7" fill={metal}/><circle cx="67" cy="110" r="4.2" fill={shade(metal,-26)}/><circle cx="65.5" cy="108.5" r="1.4" fill="#fff"/></>;}
 if(k==='mask')return <><path d="M42 58l-5-3M78 58l5-3M44 69l-6-8M76 69l6-8" stroke="#E6F3F6" strokeWidth="1.8"/><path d="M42 57.500c6-3.5 30-3.5 36 0 1 7-1 13-4 16.5-6 6-22 6-28 0-3-3.5-5-9.5-4-16.500z" fill="#A9DDE8"/><path d="M45 63c8-2 22-2 30 0M45.5 68c8 1.6 21 1.6 29 0" stroke="#6FB8C8" strokeWidth="1.8" fill="none" strokeLinecap="round"/></>;
 if(k==='badge')return <><path d="M46 86l9 20M74 86l-13 20" stroke="#E0633A" strokeWidth="3.2" strokeLinecap="round"/><rect x="48" y="104" width="20" height="17" rx="3" fill="#fff" stroke="#C3D0D8" strokeWidth="1.4"/><rect x="48" y="104" width="20" height="4.6" rx="2" fill="#2C6FB5"/><circle cx="54" cy="114" r="3" fill="#9AB3C0"/><path d="M60 112.500h5.500M60 116h4" stroke="#9AB3C0" strokeWidth="1.7" strokeLinecap="round"/></>;
 return null;
}
function Headgear({k}:{k:typeof HEAD[number]}){
 const band=<path d="M34.5 41c10-7.5 41-7.5 51 0" stroke="#2A3942" strokeWidth="4.6" fill="none" strokeLinecap="round"/>;
 if(k==='mirror')return <>{band}<circle cx="67" cy="30" r="10.5" fill="#8FA5B1"/><circle cx="67" cy="30" r="8.6" fill="#E9F4F8"/><path d="M61 32a7 7 0 0 1 8-8" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round"/><path d="M62 36l11-11" stroke="#BCD0DA" strokeWidth="2"/><circle cx="67" cy="30" r="2.2" fill="#45565F"/></>;
 if(k==='lamp')return <>{band}<circle cx="60" cy="32.5" r="13" fill="#FFF3B0" opacity=".38"/><rect x="50" y="26" width="20" height="13" rx="5" fill="#33444F"/><circle cx="60" cy="32.5" r="5" fill="#FFE98A"/><circle cx="60" cy="32.5" r="2.6" fill="#fff"/></>;
 if(k==='graduate')return <><path d="M40 27v9c8 6 32 6 40 0v-9z" fill="#1D2A40"/><path d="M60 8l38 15-38 14-38-14z" fill="#2B3C5B"/><path d="M60 11l28 11.5" stroke="#46618F" strokeWidth="1.6"/><path d="M60 23l30 4v13" stroke="#FFC94D" strokeWidth="2.2" fill="none" strokeLinejoin="round"/><path d="M87.5 39h5l1.5 9h-8z" fill="#FFC94D"/></>;
 if(k==='crown')return <><path d="M39 31l-3-19 13 8 11-14 11 14 13-8-3 19c-12-5-30-5-42 0z" fill="#FFC94D" stroke="#C98A12" strokeWidth="1.6" strokeLinejoin="round"/><path d="M39 31c12-5 30-5 42 0l-1 5c-11-4-29-4-40 0z" fill="#E89B00"/><circle cx="60" cy="22" r="3.2" fill="#E8475A"/><circle cx="47" cy="25" r="2.2" fill="#4DD0E1"/><circle cx="73" cy="25" r="2.2" fill="#4DD0E1"/>{[36,60,84].map((x,i)=><circle key={x} cx={x} cy={i===1?6:12} r="2.6" fill="#FFE9A8"/>)}</>;
 return null;
}
function Held({k,skin,dark,sleeve}:{k:typeof HAND[number];skin:string;dark:string;sleeve:string}):ReactNode{
 if(k==='none')return null;
 // Two little friends sit on the shoulder; everything else is held.
 if(k==='skull')return <g><path d="M96 66c10 0 16 7 16 16 0 5-2 8-5 10v5c0 2-1.5 3-3 3H88c-1.5 0-3-1-3-3v-5c-3-2-5-5-5-10 0-9 6-16 16-16z" fill="#FBF6E6"/><path d="M85 92c-3-2-5-5-5-10 0-3 .600-5.5 2-8 0 9 3 14 9 18z" fill="#E3D9BC"/><circle cx="90" cy="83" r="4.4" fill={INK}/><circle cx="102" cy="83" r="4.4" fill={INK}/><circle cx="91.4" cy="81.6" r="1.3" fill="#fff"/><circle cx="103.4" cy="81.6" r="1.3" fill="#fff"/><path d="M96 88l-1.8 3h3.600z" fill={INK}/><path d="M92.5 95v5M96 95v5M99.5 95v5" stroke="#CFC4A3" strokeWidth="1.6"/></g>;
 if(k==='brain')return <g><path d="M96 66c-4-3-10-1-11 3-5 0-8 5-6 9-3 4-1 10 4 11 2 5 9 6 13 3 4 3 11 2 13-3 5-1 7-7 4-11 2-4-1-9-6-9-1-4-7-6-11-3z" fill="#F7A3B5"/><path d="M96 68v23M86 74c3-1 6 1 6 4M84 84c3 2 7 1 8-2M106 74c-3-1-6 1-6 4M108 84c-3 2-7 1-8-2" stroke="#D66F88" strokeWidth="1.9" fill="none" strokeLinecap="round"/><circle cx="91.5" cy="86" r="1.9" fill={INK}/><circle cx="100.5" cy="86" r="1.9" fill={INK}/><path d="M94 88.600q2 1.6 4 0" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round"/></g>;
 return <g>
  {k==='dna'&&<g transform="rotate(12 94 88)"><path d="M87 76h14M89 81h10M89 91h10M87 96h14" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/><path d="M86 66c0 10 16 10 16 20s-16 10-16 20" stroke="#4DD0E1" strokeWidth="4.4" fill="none" strokeLinecap="round"/><path d="M102 66c0 10-16 10-16 20s16 10 16 20" stroke="#E8475A" strokeWidth="4.4" fill="none" strokeLinecap="round"/></g>}
  {k==='hammer'&&<><path d="M97 112L88 76" stroke="#C9D6DD" strokeWidth="4.2" strokeLinecap="round"/><path d="M78 70l20-6 3 12-17 5z" fill="#E0633A"/><path d="M78 70l20-6 1 4-20 6z" fill="#F2855F"/></>}
  {k==='clipboard'&&<><rect x="76" y="74" width="32" height="40" rx="4" fill="#B9793F" transform="rotate(8 92 94)"/><g transform="rotate(8 92 94)"><rect x="79" y="79" width="26" height="32" rx="2" fill="#fff"/><rect x="86" y="71" width="12" height="7" rx="2.5" fill="#8FA5B1"/><path d="M82.5 86h4l2-3.5 3 7 2-3.500h8" stroke="#D85B7D" strokeWidth="1.9" fill="none" strokeLinejoin="round" strokeLinecap="round"/><path d="M83 94h18M83 99h14M83 104h17" stroke="#BCCAD2" strokeWidth="1.9" strokeLinecap="round"/></g></>}
  {k==='coffee'&&<><path d="M80 82h24l-3 30H83z" fill="#FBF6EE"/><path d="M81 90h22l-1.3 12H82.300z" fill="#2FA7B8"/><path d="M92 93v6M89 96h6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/><rect x="78" y="78" width="28" height="6" rx="3" fill="#5B3A24"/><path d="M88 73c-3-4 3-5 0-9M96 73c-3-4 3-5 0-9" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity=".85"/></>}
  {k==='otoscope'&&<><path d="M97 114l-4-26" stroke="#33444F" strokeWidth="9" strokeLinecap="round"/><path d="M96 109l-2-14" stroke="#566B78" strokeWidth="2" strokeLinecap="round"/><path d="M84 70h16c4 0 6 3 6 7s-3 8-7 8H88c-4 0-6-3-6-7z" fill="#26343E"/><path d="M86 73l-14 3.500v3L86 83z" fill="#5B7482"/><circle cx="98" cy="77.5" r="4.6" fill="#FFE98A"/><circle cx="98" cy="77.5" r="2.2" fill="#fff"/></>}
  {k==='bone'&&<g transform="rotate(24 92 90)"><rect x="88" y="72" width="8" height="38" fill="#FBF6E6"/><circle cx="87.5" cy="70.5" r="5.6" fill="#FBF6E6"/><circle cx="96.5" cy="70.5" r="5.6" fill="#FBF6E6"/><circle cx="87.5" cy="111" r="5.6" fill="#FBF6E6"/><circle cx="96.5" cy="111" r="5.6" fill="#FBF6E6"/><path d="M94 77v28" stroke="#E3D9BC" strokeWidth="2.4" strokeLinecap="round"/></g>}
  {k==='heart'&&<><path d="M97 72c0-9 11-9 10 0" stroke="#3E7CB8" strokeWidth="4.6" fill="none" strokeLinecap="round"/><path d="M90 74c-1-13 13-13 12-1" stroke="#B72E44" strokeWidth="5.4" fill="none" strokeLinecap="round"/><path d="M83 76c-1-4-3-6-6-7" stroke="#B72E44" strokeWidth="4" strokeLinecap="round" fill="none"/><path d="M93 74c-8-6-18-1-17 9 1 11 12 18 22 22 8-6 13-14 11-23-2-8-10-11-16-8z" fill="#E8475A"/><path d="M99 78c-5 6-7 12-6 20M96 86c3 1 5 3 6 6" stroke="#B72E44" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity=".6"/><path d="M80 80c1-2 3-3 5-3" stroke="#FF9AA5" strokeWidth="2.6" fill="none" strokeLinecap="round"/><circle cx="84" cy="86" r="2" fill={INK}/><circle cx="92.5" cy="86" r="2" fill={INK}/><path d="M86 89.600q2.2 1.8 4.4 0" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round"/></>}
  <path d="M106 122c1-6-1-9-4-11l-14 1c-2 3-3 6-3 10z" fill={sleeve}/><path d="M86 106c0-4 3-6 7-6h5c4 0 7 2 7 6 0 5-4 8-9 8s-10-3-10-8z" fill={skin}/><path d="M91 101.500v4M95.5 100.800v4M100 101.500v4" stroke={dark} strokeWidth="1.5" strokeLinecap="round"/>
 </g>;
}
