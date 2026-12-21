// Builds the store screenshots: lays out one wide strip per device in compose.html, then cuts it into panels.
// Usage: node compose.mjs   (reads renders/, writes ../screenshots/ and ../icon/)
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {launch} from './lib.mjs';

const here=p=>fileURLToPath(new URL(p,import.meta.url));
const r=name=>`renders/${name}`;

// Order matters: the first three show in search results.
const PANELS=[
 {id:'01-hero',title:'See inside\nthe human body.',sub:'More than 2,000 structures in 3D. Turn it, zoom in, take it apart.'},
 {id:'02-card',shot:'card',title:'Know every\nmuscle.',sub:'Origin, insertion, nerve, blood supply and action, with pins on the model.'},
 {id:'03-review',shot:'review',title:'Quiz yourself\non the body.',sub:'Name the structure, check the card. The ones you miss come back sooner.'},
 {id:'04-studyset',shot:'studyset',title:'A set for\nevery exam.',sub:'Save structures, add your notes, and share a set with classmates.'},
 {id:'05-explode',shot:'explode',title:'Take it\napart.',sub:'Explode the skull, the heart or any region, then tap a piece to learn it.'},
 {id:'06-tap',shot:'heart',title:'Tap any part\nto learn it.',sub:'Names, Latin terms and what each structure does.'},
 {id:'07-layers',shot:'layers',title:'Peel back the body,\nlayer by layer.',sub:'Fade skin, muscle or bone to see what lies beneath.'},
 {id:'08-explore',shot:'liver',title:'From systems\nto single parts.',sub:'Search any structure, then step in and out of the anatomy.'},
 {id:'09-hebrew',shot:'hebrew',title:'English.\nעברית.',sub:"The whole app switches to Hebrew, right to left, and follows your device's language."},
 {id:'10-offline',shot:'vessels',title:'Offline\nand private.',sub:'No account, no ads, nothing collected. Works anywhere.'},
];

const DEVICES={
 'iphone-6.9':{W:1320,H:2868,prefix:'iphone',
  type:{x:110,y:210,h:172,p:50,pw:1040},
  device:{w:1000,h:Math.round(1000*956/440)+52,top:880,r:150,b:26,island:[300,88,34]},
  hero:{src:r('hero.png'),x:-260,y:720,w:Math.round(2350*3300/4500),h:2350,brain:[.515,.2]},
  signalY:[2380,1640,2460,1560,2300,1720,2380,2200,2300,1640]},
 'ipad-13':{W:2064,H:2752,prefix:'ipad',
  type:{x:170,y:180,h:190,p:58,pw:1500},
  device:{w:1640,h:Math.round(1640*1376/1032)+60,top:720,r:84,b:30},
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
 const panels=PANELS.map(p=>({...p,shot:p.shot&&r(`${cfg.prefix}-${p.shot}.jpg`)}));
 await page.evaluate(w=>{for(const el of [document.documentElement,document.body])el.style.width=w+'px';},cfg.W*PANELS.length);
 await page.evaluate(c=>window.build(c),{...cfg,panels});
 await page.evaluate(()=>Promise.all([document.fonts.ready,...[...document.images].map(i=>i.decode())]));
 for(const [i,p] of PANELS.entries()){
  const first=Math.floor(i/PER)*PER;
  await page.evaluate(x=>{document.body.style.transform=`translateX(${-x}px)`;},first*cfg.W);
  const out=here(`../screenshots/${dir}/${p.id}.png`);
  await page.screenshot({path:out,clip:{x:(i-first)*cfg.W,y:0,width:cfg.W,height:cfg.H}});
 }
 await page.close();
}
await b.close();
// App Store Connect rejects screenshots with an alpha channel.
execFileSync('python3',['-c',`import glob
from PIL import Image
for f in glob.glob('${here('../screenshots')}/*/*.png'): Image.open(f).convert('RGB').save(f)`]);
