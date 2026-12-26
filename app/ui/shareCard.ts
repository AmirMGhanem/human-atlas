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

/** An empty card: the app's near-black with a soft glow, like the store art. */
function blank(glowColor:string){
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const g=c.getContext('2d')!;
 g.fillStyle='#05080b';g.fillRect(0,0,W,H);
 const glow=g.createRadialGradient(W/2,H*.42,40,W/2,H*.42,W*.75);
 glow.addColorStop(0,`${glowColor}33`);glow.addColorStop(1,`${glowColor}00`);
 g.fillStyle=glow;g.fillRect(0,0,W,H);
 return {c,g};
}
function footer(g:CanvasRenderingContext2D,text:string){
 g.fillStyle='rgba(255,255,255,.08)';g.fillRect(120,H-210,W-240,2);
 g.fillStyle='rgba(255,255,255,.75)';fit(g,text,500,40,W-200);g.fillText(text,W/2,H-130);
}

/** Lines that fit the width, broken at spaces, or between characters where a language has none. */
export function wrap(text:string,max:number,width:(s:string)=>number):string[]{
 const lines:string[]=[];let line='';
 for(const bit of text.match(/[\u3040-\u30ff\u3400-\u9fff][、。，；：！？」』）]*|[^\s\u3040-\u30ff\u3400-\u9fff]+|\s+/g)??[]){
  if(line&&width((line+bit).trimEnd())>max){lines.push(line.trimEnd());line=bit.trimStart();}else line+=bit;
 }
 if(line.trim())lines.push(line.trimEnd());
 return lines;
}

/** A daily fact as a picture, in the same frame. The text shrinks until it fits. */
export function drawFact(o:{kicker:string;title:string;text:string;footer:string;lang:Language}):HTMLCanvasElement{
 const {c,g}=blank('#FFC46B');
 g.direction=dirOf(o.lang);g.textAlign='center';g.textBaseline='alphabetic';
 const top=250,bottom=H-270,max=W-200;let k=1,title:string[]=[],body:string[]=[],height=0;
 const lay=(text:string,weight:number,size:number)=>{g.font=`${weight} ${size}px ${FONT}`;return wrap(text,max,s=>g.measureText(s).width);};
 for(;;k-=.05){
  title=lay(o.title,750,80*k);body=lay(o.text,450,48*k);height=title.length*92*k+50*k+body.length*70*k;
  if(height<=bottom-top||k<.5)break;
 }
 g.fillStyle='#FFC46B';fit(g,o.kicker,650,46,max);g.fillText(o.kicker,W/2,170);
 let y=top+(bottom-top-height)/2+76*k;
 g.fillStyle='#ffffff';g.font=`750 ${80*k}px ${FONT}`;for(const l of title){g.fillText(l,W/2,y);y+=92*k;}
 y+=34*k;g.fillStyle='rgba(255,255,255,.84)';g.font=`450 ${48*k}px ${FONT}`;for(const l of body){g.fillText(l,W/2,y);y+=70*k;}
 footer(g,o.footer);
 return c;
}

export function drawCard(answers:readonly Answer[],text:CardText):HTMLCanvasElement{
 const {c,g}=blank('#4DD0E1');
 const rtl=dirOf(text.lang)==='rtl';
 g.direction=rtl?'rtl':'ltr';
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
 footer(g,text.footer);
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
