// Pictures of the game modes, rendered from the app's own 3D body on a transparent background.
// Usage (dev server on :3099): node modes-art.mjs [mode…]   → ../../public/play/<mode>.webp
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import {launch,openApp,settle} from './lib.mjs';
const out=fileURLToPath(new URL('../../public/play/',import.meta.url));fs.mkdirSync(out,{recursive:true});
// Layers drawn, structures lit, and where to look: parts whose centre is inside `box` (metres, front is +z, up is +y).
const LOOK={
 find:{layers:['muscular','skeletal'],lit:/^right pectoralis major$/i,box:[[-.24,1.18,-.2],[.24,1.5,.2]],yaw:.35},
 name:{layers:['skeletal'],lit:/^mandible$/i,box:[[-.09,1.5,-.12],[.09,1.75,.12]],yaw:.6},
 rush:{layers:['arterial','cardiac'],lit:null,box:[[-.2,1.05,-.1],[.2,1.5,.12]],yaw:.2},
};
// With BIG=<folder>: large PNGs for the Game Center pictures (gc-art.mjs); otherwise the small ones the app ships.
const BIG=process.env.BIG;
const b=await launch();
for(const id of process.argv.slice(2).length?process.argv.slice(2):Object.keys(LOOK)){
 const o=LOOK[id],p=await openApp(b,{w:BIG?1300:700,h:BIG?1300:700,dpr:2,language:'en'});
 await p.addStyleTag({content:'html,body,#root,.app,.viewport{background:transparent!important}.app > :not(.viewport){visibility:hidden!important}'});
 await p.evaluate(o=>{
  const v=window.__viewer,{index}=window.__store.getState(),a=index.atlas,at=a.parts.map(p=>[0,1,2].map(k=>(p.bounds[0][k]+p.bounds[1][k])/2));
  const inBox=a.parts.map((p,i)=>i).filter(i=>o.layers.includes(a.parts[i].system)&&at[i].every((c,k)=>c>=o.box[0][k]&&c<=o.box[1][k]));
  const lit=o.lit?new Set(a.concepts.find(c=>new RegExp(o.lit,'i').test(c.name)).parts):null,keep=new Set(inBox);
  v.scene.background=null;v.renderer.setClearColor(0,0);v.setInsets({left:0,right:0,top:0,bottom:0});
  v.setView({layer:()=>'off',selected:lit,focus:keep,context:null,showIntimate:false});
  // Everything kept is solid, not dimmed by the highlight.
  const d=v.stateData;for(let i=0;i<a.parts.length;i++){const on=keep.has(i)||lit?.has(i);d[i*4]=on?255:0;if(on)d[i*4+2]=255;}v.stateTexture.needsUpdate=true;
  for(const m of v.systems.values()){m.opaque=true;m.ghost=false;}v.applyVisibility();
  const pose=v.rig.fit(v.boxOf([...keep]),o.yaw,.05,1.1);v.rig.flyTo(pose,0);v.dirty=true;
 },{...o,lit:o.lit?.source??null});
 await settle(p,900);
 const png=BIG?`${BIG}/${id}.png`:`${out}${id}.png`;await p.screenshot({path:png,omitBackground:true});await p.close();if(BIG)continue;
 execFileSync('python3',['-c',`from PIL import Image
im=Image.open('${png}').convert('RGBA');im=im.crop(im.getchannel('A').point(lambda a:255 if a>14 else 0).getbbox());im.thumbnail((520,420));im.save('${out}${id}.webp',quality=86,method=6)
print('${id}',im.size)`]);fs.unlinkSync(png);
}
await b.close();
