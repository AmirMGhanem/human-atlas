// Pictures of the ready-made study sets, rendered from the app's own 3D body: the set's structures in colour, the bones
// around them faint. Usage (dev server on :3099): node sets-art.mjs [set…]   -> ../../public/study/<set>.webp
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import {launch,openApp,settle} from './lib.mjs';
const out=fileURLToPath(new URL('../../public/study/',import.meta.url));fs.mkdirSync(out,{recursive:true});
// Seen from the front unless the set is best known from elsewhere (yaw in radians). `side` keeps only the right half.
const LOOK={'back-muscles':{yaw:Math.PI-.3},'hip-muscles':{yaw:Math.PI-.5},'forearm-extensors':{yaw:Math.PI-.4},'leg-muscles':{yaw:.7},'skull-bones':{yaw:.6},brain:{yaw:1.1},'neck-muscles':{yaw:.6},
 'pharynx-palate':{yaw:1},'larynx-airway':{yaw:.4},'eye-orbit':{yaw:.9},'major-arteries':{above:1.02},'major-veins':{above:1.02},'pelvic-floor':{yaw:.4,pitch:.5},'foot-muscles':{yaw:.8,pitch:-.5},'hand-muscles':{yaw:.2,one:1},heart:{yaw:.25,above:1.22},'shoulder-muscles':{yaw:.5}};
const sets=JSON.parse(fs.readFileSync(new URL('../../public/atlas/male/study.json',import.meta.url),'utf8')).sets;
const b=await launch(),only=process.argv.slice(2);
const p=await openApp(b,{w:640,h:640,dpr:2,language:'en'});
await p.addStyleTag({content:'html,body,#root,.app,.viewport{background:transparent!important}.app > :not(.viewport){visibility:hidden!important}'});
for(const s of sets){
 if(only.length&&!only.includes(s.id))continue;
 await p.evaluate((s,o)=>{
  const v=window.__viewer,{index}=window.__store.getState(),a=index.atlas;
  const all=s.items.flatMap(id=>index.concept(id)?.parts??[]).filter((i,_,l)=>!o.one||(a.parts[i].bounds[0][0]+a.parts[i].bounds[1][0])*l.reduce((n,j)=>n+a.parts[j].bounds[0][0]+a.parts[j].bounds[1][0],0)>0),midY=i=>(a.parts[i].bounds[0][1]+a.parts[i].bounds[1][1])/2;
  // Long vessels would make the picture tiny: only what is above `above` (metres) is drawn.
  const items=new Set(all.filter(i=>midY(i)>(o.above??-1)));
  const lo=[9,9,9],hi=[-9,-9,-9];for(const i of items)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],a.parts[i].bounds[0][k]);hi[k]=Math.max(hi[k],a.parts[i].bounds[1][k]);}
  const mid=i=>[0,1,2].map(k=>(a.parts[i].bounds[0][k]+a.parts[i].bounds[1][k])/2);
  const pad=.03;let side=0;for(const i of items)side+=mid(i)[0];
  const near=a.parts.map((_,i)=>i).filter(i=>(!o.one||mid(i)[0]*side>0)&&!items.has(i)&&a.parts[i].system==='skeletal'&&mid(i).every((c,k)=>c>=lo[k]-pad&&c<=hi[k]+pad));
  const ghost=/bones|brain|heart|organs|digestive|arteries|veins|eye/.test(s.id)?[]:near;
  v.scene.background=null;v.renderer.setClearColor(0,0);v.setInsets({left:0,right:0,top:0,bottom:0});
  const keep=new Set([...items,...ghost]);
  v.setView({layer:()=>'off',selected:null,focus:keep,context:null,showIntimate:false});
  const d=v.stateData;for(let i=0;i<a.parts.length;i++){const on=keep.has(i);d[i*4]=on?255:0;if(on)d[i*4+2]=255;}v.stateTexture.needsUpdate=true;
  for(const m of v.systems.values()){m.opaque=true;m.ghost=false;}v.applyVisibility();
  v.rig.flyTo(v.rig.fit(v.boxOf([...items]),o.yaw??.35,o.pitch??.05,1.06),0);v.dirty=true;
 },s,LOOK[s.id]??{});
 await settle(p,700);
 const png=`${out}${s.id}.png`;await p.screenshot({path:png,omitBackground:true});
 execFileSync('python3',['-c',`from PIL import Image
im=Image.open('${png}').convert('RGBA');im=im.crop(im.getchannel('A').point(lambda a:255 if a>14 else 0).getbbox());im.thumbnail((420,420));im.save('${out}${s.id}.webp',quality=84,method=6)`]);fs.unlinkSync(png);
}
await b.close();
