// The badges as medals, for the app (public/play/badges/*.webp) and for Game Center (../badges/*.png, 1024 px, opaque).
// Usage: node badges.mjs
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as icons from 'lucide-react';
import {launch} from './lib.mjs';
const app=fileURLToPath(new URL('../../public/play/badges/',import.meta.url)),store=fileURLToPath(new URL('../badges/',import.meta.url));
for(const d of [app,store])fs.mkdirSync(d,{recursive:true});
const METAL={bronze:['#F0B488','#B9693A','#7C3E1B'],silver:['#F4F8FA','#AEBBC4','#66747E'],gold:['#FFE9A6','#F2B33B','#A66B0C']};
// icon (or a number), metal by how hard it is, and the enamel colour of its mode.
const B={first:['Footprints','bronze','#1C7C8C'],daily:['CalendarCheck2','bronze','#1C7C8C'],streak7:['Flame','silver','#C2541E'],streak30:['Flame','gold','#A32138'],
 flawless:['Gem','silver','#5B49BD'],combo10:['Zap','silver','#C2541E'],rush10:['Timer','silver','#A8690A'],rush20:['Rabbit','gold','#A8690A'],
 survive20:['HeartPulse','silver','#B0323D'],survive40:['ShieldCheck','gold','#B0323D'],level10:['Compass','silver','#2D6A4F'],level20:['GraduationCap','gold','#2D6A4F'],
 found100:['100','bronze','#32508F'],found1000:['1000','gold','#32508F'],organs:['ScanHeart','silver','#93345F']};
const svg=(id)=>{
 const [icon,metal,c]=B[id],[hi,mid,lo]=METAL[metal],num=/^\d+$/.test(icon);
 const teeth=Array.from({length:24},(_,i)=>`<circle cx="${512+452*Math.cos(i*Math.PI/12)}" cy="${512+452*Math.sin(i*Math.PI/12)}" r="46" fill="url(#m)"/>`).join('');
 const glyph=(fill)=>num?`<text x="512" y="${icon.length>3?596:614}" text-anchor="middle" font-family="ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold',sans-serif" font-weight="900" font-size="${icon.length>3?232:300}" letter-spacing="-8" fill="${fill}">${icon}</text>`
  :renderToStaticMarkup(createElement(icons[icon],{x:302,y:302,width:420,height:420,strokeWidth:2,color:fill}));
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs>
 <linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
 <linearGradient id="n" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${hi}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
 <radialGradient id="e" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="color-mix(in srgb,${c} 48%,#05070c)"/></radialGradient></defs>
 ${teeth}<circle cx="512" cy="512" r="452" fill="url(#m)"/><circle cx="512" cy="512" r="376" fill="url(#n)"/><circle cx="512" cy="512" r="346" fill="url(#e)"/>
 <g transform="translate(0 14)" opacity=".45">${glyph('#000')}</g>${glyph(hi)}
 <path d="M206 452a318 318 0 0 1 612 0" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="16" stroke-linecap="round"/></svg>`;
};
const b=await launch(),p=await b.newPage();await p.setViewport({width:1024,height:1024,deviceScaleFactor:1});
for(const id of Object.keys(B)){
 await p.setContent(`<style>*{margin:0}body{background:transparent}</style>${svg(id)}`);
 const tmp=`${store}${id}.tmp.png`;await p.screenshot({path:tmp,omitBackground:true});
 execFileSync('python3',['-c',`from PIL import Image
im=Image.open('${tmp}').convert('RGBA');a=im.resize((256,256),Image.LANCZOS);a.save('${app}${id}.webp',quality=88,method=6)
bg=Image.new('RGB',im.size,(16,22,32));s=im.resize((900,900),Image.LANCZOS);bg.paste(s,(62,62),s);bg.quantize(128,dither=Image.NONE).convert('RGB').save('${store}${id}.png',optimize=True,dpi=(72,72))`]);
 fs.unlinkSync(tmp);
}
await b.close();console.log(Object.keys(B).length,'badges');
