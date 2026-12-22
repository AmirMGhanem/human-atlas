import {Capacitor} from '@capacitor/core';
import {Filesystem, Directory} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import type {Answer} from '../study/game';
import {dirOf, type Language} from '../languages';

// The daily result as a picture: a 1080×1350 card (Instagram/WhatsApp portrait) with the five squares, the score, the
// time and the streak, in the player's language. Spoiler-free like the text grid: no structure names.

export interface CardText {title:string;score:string;time:string;streak:string|null;footer:string;lang:Language}

const W=1080,H=1350;
const COLORS={first:'#4DD0E1',later:'#FFB74D',missed:'#E57373'};
const FONT='-apple-system, "SF Pro Display", "Helvetica Neue", "Noto Sans", "Noto Sans Arabic", "Noto Sans Hebrew", "PingFang SC", "Hiragino Sans", sans-serif';

function roundRect(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
 g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();
}
/** Shrinks the font until the text fits the width. */
function fit(g:CanvasRenderingContext2D,text:string,weight:number,size:number,max:number){
 let s=size;do{g.font=`${weight} ${s}px ${FONT}`;s-=2;}while(g.measureText(text).width>max&&s>20);
}

export function drawCard(answers:readonly Answer[],text:CardText):HTMLCanvasElement{
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const g=c.getContext('2d')!;
 const rtl=dirOf(text.lang)==='rtl';
 g.direction=rtl?'rtl':'ltr';
 // Background: the app's near-black with a soft cyan glow, like the store art.
 g.fillStyle='#05080b';g.fillRect(0,0,W,H);
 const glow=g.createRadialGradient(W/2,H*.42,40,W/2,H*.42,W*.75);
 glow.addColorStop(0,'rgba(77,208,225,.20)');glow.addColorStop(1,'rgba(77,208,225,0)');
 g.fillStyle=glow;g.fillRect(0,0,W,H);
 g.textAlign='center';g.textBaseline='alphabetic';
 // Title
 g.fillStyle='rgba(255,255,255,.72)';fit(g,text.title,600,54,W-160);g.fillText(text.title,W/2,250);
 // Squares (always left to right: the order of the questions)
 g.direction='ltr';
 const n=Math.max(answers.length,1),size=150,gap=28,total=n*size+(n-1)*gap,x0=(W-total)/2,y0=380;
 answers.forEach((a,i)=>{
  g.fillStyle=a.found?(a.tries<=1?COLORS.first:COLORS.later):COLORS.missed;
  roundRect(g,x0+i*(size+gap),y0,size,size,34);g.fill();
 });
 g.direction=rtl?'rtl':'ltr';
 // Score and time
 g.fillStyle='#ffffff';fit(g,text.score,700,104,W-160);g.fillText(text.score,W/2,740);
 g.fillStyle='rgba(255,255,255,.6)';g.font=`500 52px ${FONT}`;g.fillText(text.time,W/2,820);
 if(text.streak){
  g.fillStyle=COLORS.later;fit(g,`🔥 ${text.streak}`,600,52,W-160);g.fillText(`🔥 ${text.streak}`,W/2,930);
 }
 // Footer
 g.fillStyle='rgba(255,255,255,.08)';g.fillRect(120,H-210,W-240,2);
 g.fillStyle='rgba(255,255,255,.75)';fit(g,text.footer,500,40,W-200);g.fillText(text.footer,W/2,H-130);
 return c;
}

/** Shares the card picture with the text (and the App Store link). Returns false if nothing could be shared. */
export async function shareCard(canvas:HTMLCanvasElement,message:string,name:string):Promise<'shared'|'cancelled'|'failed'>{
 const data=canvas.toDataURL('image/png').split(',')[1];
 try{
  if(Capacitor.isNativePlatform()){
   const file=await Filesystem.writeFile({path:`${name}.png`,data,directory:Directory.Cache});
   await Share.share({text:message,files:[file.uri]});
   return 'shared';
  }
  const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,'image/png'));
  const f=blob&&new File([blob],`${name}.png`,{type:'image/png'});
  if(f&&navigator.canShare?.({files:[f]})){await navigator.share({files:[f],text:message});return 'shared';}
  return 'failed';
 }catch(e){
  const msg=String((e as Error)?.message??e);
  return /cancel|abort/i.test(msg)||(e as Error)?.name==='AbortError'?'cancelled':'failed';
 }
}
