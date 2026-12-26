// Builds the store screenshots: lays out one wide strip per device in compose.html, then cuts it into panels.
// Usage: node compose.mjs   (reads renders/, writes ../screenshots/ and ../icon/)
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {launch} from './lib.mjs';
import fs from 'node:fs';

const here=p=>fileURLToPath(new URL(p,import.meta.url));
const r=name=>`renders/${name}`;
const rl=name=>`renders/${process.argv[2]&&process.argv[2]!=='en'?process.argv[2]+'/':''}${name}`;

// Order matters: the first three show in search results.
const LANG=process.argv[2]??'en';
const CAP=JSON.parse(fs.readFileSync(here(`captions/${LANG}.json`),'utf8')).panels;
const SHOT={'01-hero':null,'02-move':'move','03-exam':'exam','04-together':'podium','05-quiz':'quiz','06-organs':'organs','07-heart':'room','08-study':'review','09-weak':'weak','10-card':'card'};
const PANELS=Object.entries(SHOT).map(([id,shot])=>({id,...(shot?{shot}:{}),...CAP[id]}));
const DIR=LANG==='en'?'':`${LANG}/`;

const DEVICES={
 'iphone-6.9':{W:1320,H:2868,prefix:'iphone',
  type:{x:110,y:210,h:172,p:50,pw:1040},
  device:{w:1000,h:Math.round(1000*956/440)+52,top:880,r:150,b:26,island:[300,88,34]},
  hero:{src:r('hero.png'),x:-260,y:720,w:Math.round(2350*3300/4500),h:2350,brain:[.515,.2]},
  signalY:[2380,1640,2460,1560,2300,1720,2380,2200,2300,1640]},
 'ipad-13':{W:2064,H:2752,prefix:'ipad',
  type:{x:170,y:180,h:190,p:58,pw:1500},
  device:{w:1640,h:Math.round(1640*1376/1032)+60,top:820,r:84,b:30},
  hero:{src:r('hero.png'),x:330,y:640,w:Math.round(2280*3300/4500),h:2280,brain:[.515,.2]},
  signalY:[2300,1500,2380,1450,2250,1600,2300,2150,2250,1500]},
};

const b=await launch();
for(const [dir,cfg] of Object.entries(DEVICES)){
 const page=await b.newPage();
 // Chrome can't paint a page much wider than 16,384 px, so the strip is laid out whole and shot a few panels at a time.
 const PER=Math.max(1,Math.floor(16000/cfg.W));
 await page.setViewport({width:cfg.W*Math.min(PER,PANELS.length),height:cfg.H,deviceScaleFactor:1});
 await page.goto('file://'+here('compose.html'),{waitUntil:'networkidle0'});
 const panels=PANELS.map(p=>({...p,shot:p.shot&&rl(`${cfg.prefix}-${p.shot}.jpg`)}));
 await page.evaluate(w=>{for(const el of [document.documentElement,document.body])el.style.width=w+'px';},cfg.W*PANELS.length);
 await page.evaluate(l=>{document.documentElement.lang=l;document.documentElement.classList.toggle('rtl',['ar','he'].includes(l));},LANG);
 await page.evaluate(c=>window.build(c),{...cfg,panels});
 await page.evaluate(()=>Promise.all([document.fonts.ready,...[...document.images].map(i=>i.decode())]));
 await page.evaluate(()=>window.fit?.());
 for(const [i,p] of PANELS.entries()){
  const first=Math.floor(i/PER)*PER;
  await page.evaluate(x=>{document.body.style.transform=`translateX(${-x}px)`;},first*cfg.W);
  fs.mkdirSync(here(`../screenshots/${DIR}${dir}`),{recursive:true});
  const out=here(`../screenshots/${DIR}${dir}/${p.id}.png`);
  // Chrome sometimes drops a large picture from a shot: anything with nothing bright in its lower half is shot again.
  // It can also drop only a part. In the hero the signal line hides that, so there every band of the body has to be lit left of the line.
  for(let k=0;;k++){
   await page.screenshot({path:out,clip:{x:(i-first)*cfg.W,y:0,width:cfg.W,height:cfg.H}});
   const top=+execFileSync('python3',['-c',`from PIL import Image
im=Image.open('${out}').convert('L');W,H=im.size
bands=[(.3,.6,y/20,(y+1)/20) for y in range(9,17)] if '${p.id}'=='01-hero' else [(0,1,.5,1)]
print(min(im.crop((int(a*W),int(t*H),int(b*W),int(u*H))).getextrema()[1] for a,b,t,u in bands))`]);
   if(top>90)break;if(k>=8)throw new Error(`${LANG} ${p.id}: blank`);
   await page.evaluate(()=>{for(const i of document.images){i.style.display='none';void i.offsetWidth;i.style.display='';}});await new Promise(r=>setTimeout(r,700));
  }
 }
 await page.close();
}
await b.close();
// App Store Connect rejects screenshots with an alpha channel.
execFileSync('python3',['-c',`import glob
from PIL import Image
for f in glob.glob('${here('../screenshots')}/${DIR}i*/*.png'): Image.open(f).convert('RGB').save(f)`]);
// The other languages aren't committed and only get uploaded: as JPEG they take a fifth of the space.
if(DIR)execFileSync('python3',['-c',`import glob,os
from PIL import Image
for f in glob.glob('${here('../screenshots')}/${DIR}i*/*.png'): Image.open(f).save(f[:-4]+'.jpg',quality=94,subsampling=0);os.remove(f)`]);
