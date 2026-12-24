// Pictures of the Game Center challenges and activities (3840 x 2160, no text, so they work in every language).
// Usage (dev server on :3099): BIG=renders/gc node modes-art.mjs find rush && BIG=renders/gc node rooms-art.mjs heart && node gc-art.mjs   -> ../gamecenter/<mode>.jpg
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import {launch} from './lib.mjs';
const here=p=>fileURLToPath(new URL(p,import.meta.url));fs.mkdirSync(here('../gamecenter'),{recursive:true});
// The colours of the modes in the app (app/play/play.css).
const LOOK={daily:['find','#1c6f7b','#07161c'],rush:['rush','#a8772a','#1c1204'],survival:['heart','#a03c42','#1d070a']};
const b=await launch(),p=await b.newPage();await p.setViewport({width:1920,height:1080,deviceScaleFactor:2});
for(const [id,[art,hi,lo]] of Object.entries(LOOK)){
 const src='data:image/png;base64,'+fs.readFileSync(here(`renders/gc/${art}.png`)).toString('base64');
 await p.setContent(`<style>body{margin:0;width:1920px;height:1080px;overflow:hidden;background:radial-gradient(1100px 900px at 50% 46%,${hi},${lo});display:grid;place-items:center}
 img{height:940px;filter:drop-shadow(0 40px 60px rgba(0,0,0,.45))}i{position:absolute;border:3px solid rgba(255,255,255,.10);border-radius:50%;left:50%;top:50%;transform:translate(-50%,-50%)}</style>
 <i style="width:1240px;height:1240px"></i><i style="width:1720px;height:1720px"></i><img src="${src}">`);
 await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
 await p.screenshot({path:here(`../gamecenter/${id}.jpg`),type:'jpeg',quality:88});
}
await b.close();
