// Captures real app screens (UI included) for the store screenshots.
import {launch,openApp,store,settle} from './lib.mjs';
import {scene,ALL_ON} from './scene.mjs';
import fs from 'node:fs';
const [out,device,only,lang='en']=process.argv.slice(2);
const DEV={iphone:{w:440,h:956,dpr:3},ipad:{w:1032,h:1376,dpr:2}}[device];
const pad=device==='ipad';
const select=async(p,id)=>{await closePanel(p);return store(p,(m,id)=>{const s=m.useAtlas.getState();const part=s.index.atlas.parts.find(x=>x.path.includes(id));s.selectConcept(id,part.path);},id).then(()=>settle(p,1400));};
async function closePanel(p){if(await p.$eval('.lp-toggle',el=>el.getAttribute('aria-expanded'))==='true'){await p.click('.lp-toggle');await settle(p,400);}}
async function openPanel(p){
 if(await p.$eval('.lp-toggle',el=>el.getAttribute('aria-expanded'))!=='true'){await p.click('.lp-toggle');await settle(p,400);}
}
async function room(p,id,level){
 if(!pad)await p.addStyleTag({content:'.hr-top{top:62px!important}.hr-rail{top:126px!important}'});
 await store(p,(m,id)=>m.useAtlas.getState().openRoom(id),id);await p.waitForSelector('.hr.is-ready',{timeout:30000});await settle(p,1500);
 await p.evaluate(i=>document.querySelectorAll('.hr-tick')[i].click(),level);await settle(p,1500);
}
const shots={
 heart:{run:p=>select(p,'FMA7088')},
 // The organ rooms (1.4): the section's home, the heart cut open with blood moving, light crossing the eye, the air sacs.
 organs:{run:async p=>{
  await p.evaluate(()=>{const S=window.__store;S.getState().setSetting('roomsSeen',true);});
  if(!pad)await p.addStyleTag({content:'.rh-scroll{padding-top:74px!important}'});
  await store(p,m=>m.useAtlas.getState().openRoom('home'));await p.waitForSelector('.rh-img');await settle(p,1200);
 }},
 room:{run:async p=>{await room(p,'heart',2);await p.evaluate(()=>window.__heart.setFlow(true));await settle(p,3500);}},
 eye:{run:async p=>{await room(p,'eye',3);await p.evaluate(()=>document.querySelectorAll('.hr-tab')[2].click());await settle(p,3000);}},
 sacs:{run:async p=>{await room(p,'lungs',4);await settle(p,2500);}},
 brain:{run:p=>select(p,'FMA50801')},
 layers:{run:async p=>{
  await store(p,m=>{const s=m.useAtlas.getState();s.showAllLayers();s.toggleLayer('muscles');});
  await openPanel(p);
  await scene(p,{layers:{...ALL_ON,muscular:'faded'},frame:[.5,1],yaw:.4,zoom:pad?.62:.5,shift:[pad?-.1:-.08,-.02,0]});
 }},
 // Daily challenge mid-round: two found, the second lit up on the body (1.3).
 daily:{run:async p=>{
  if(!pad)await p.addStyleTag({content:'.gm-top{top:62px!important}'});
  await p.waitForFunction(()=>!!window.__store.getState().study,{timeout:20000});
  await p.evaluate(()=>{
   const s=window.__store.getState(),by=n=>s.index.atlas.concepts.find(c=>c.name===n).id;
   s.startGame({mode:'daily',day:Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5),source:{kind:'daily'},
    queue:[by('right rectus femoris'),by('right sartorius'),by('right femur'),by('stomach'),by('right radial artery')]});
  });
  await settle(p,900);
  for(let k=0;k<2;k++){
   await p.evaluate(k=>{const S=window.__store;if(k)S.getState().gameNext();const s=S.getState();s.gameTap(s.index.concept(s.game.queue[s.game.at]).parts[0]);},k);
   await settle(p,700);
  }
  await settle(p,900);
 }},
 // Study home: a streak, cards due, today's challenge and the ready-made sets (1.3).
 home:{run:async p=>{
  await p.waitForFunction(()=>!!window.__store.getState().study,{timeout:20000});
  await seedSet(p);
  await p.evaluate(()=>{const st=window.__study.getState(),t=Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
   window.__study.setState({activity:Array.from({length:12},(_,i)=>t-11+i)});
   const s=st.sets[0];window.__study.setState({sets:[{...s,items:s.items.map((i,k)=>k>=4&&k<7?{...i,box:1,due:t,seen:t-3}:i)}]});});
  await store(p,m=>m.useAtlas.getState().openSheet('study'));await settle(p,1000);
 }},
 // The language picker, in the listing's language (1.3).
 languages:{run:async p=>{await store(p,m=>m.useAtlas.getState().openSheet('settings'));await settle(p,900);}},
 liver:{run:p=>select(p,'FMA7197')},
 // Exploded skull with the spread slider showing (1.1).
 explode:{run:async p=>{
  // "skull" is on no part's path; select it under the deepest ancestor its parts share, as search does.
  await closePanel(p);
  await store(p,m=>{const s=m.useAtlas.getState(),c=s.index.concept('FMA46565'),paths=c.parts.map(i=>s.index.atlas.parts[i].path);
   let n=0;while(paths.every(q=>n<q.length&&q[n]===paths[0][n]))n++;
   s.selectConcept(c.id,[...paths[0].slice(0,n),c.id]);s.explodeStart(c.id);});
  await settle(p,1400);
  await store(p,m=>m.useAtlas.getState().setExplodeAmount(.7));await settle(p,900);
 }},
 // Muscle card with attachment pins (1.2). The drawer scrolls to the card on a phone.
 card:{run:async p=>{
  await select(p,'FMA32544');
  await p.evaluate(()=>{const b=document.querySelector('.id-body');const c=document.querySelector('.mc');if(b&&c)b.scrollTop=c.offsetTop-b.offsetTop-8;});
  await settle(p,900);
 }},
 // A study set mid-way through the term (1.2).
 studyset:{run:async p=>{
  await seedSet(p);
  await store(p,m=>m.useAtlas.getState().openSheet('study'));await settle(p,500);
  await p.evaluate(()=>document.querySelector('.sd-set').click());await settle(p,900);
 }},
 // Review on the model, answer revealed (1.2).
 review:{run:async p=>{
  const id=await seedSet(p);
  // On a device the review bar sits below the status bar; give the capture the same top inset so it clears the island.
  if(!pad)await p.addStyleTag({content:'.rv-top{top:62px!important}'});
  await p.evaluate(id=>window.__store.getState().startReview(id,window.__study.getState().sets.find(s=>s.id===id).items.map(i=>i.concept).reverse()),id);await settle(p,2200);
  await p.evaluate(()=>document.querySelector('.rv-btn.is-primary').click());await settle(p,1200);
 }},
 skeleton:{run:async p=>{
  await store(p,m=>m.useAtlas.getState().isolateLayer('bones'));
  await openPanel(p);
  await scene(p,{layers:{skeletal:'on'},frame:[.05,1],yaw:.5,zoom:pad?.8:.72,shift:[pad?-.18:-.14,.05,0]});
 }},
 vessels:{run:async p=>{
  await scene(p,{layers:{arterial:'on',venous:'on',cardiac:'on',nervous:'on',integumentary:'faded'},alpha:{integumentary:.18},tint:{integumentary:'#4DD0E1'},frame:[.35,1],yaw:.3,zoom:pad?.68:.58});
 }},
};
// A realistic shoulder/arm set: a few known, a few shaky, the rest new, with notes.
async function seedSet(p){
 return p.evaluate(()=>{
  const st=window.__study.getState(),s=window.__store.getState(),day=Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
  const id=st.createSet(window.__setName||'Upper limb – midterm');
  const d=new Date(Date.now()+12*864e5);st.setExam(id,d.toISOString().slice(0,10));
  const names=['right supraspinatus','right infraspinatus','right teres minor','subscapularis','acromial part of right deltoid','long head of right biceps brachii','right brachialis','right coracobrachialis','right brachioradialis','lateral head of right triceps brachii'];
  const ids=[];for(const n of names){const c=s.index.atlas.concepts.find(c=>c.name===n||c.name==='right '+n);if(c){st.addItem(id,c.id);ids.push(c.id);}}
  ids.slice(0,4).forEach(c=>{st.grade(id,c,'knew');st.grade(id,c,'knew');});
  ids.slice(4,6).forEach(c=>st.grade(id,c,'shaky'));
  st.setNote(id,ids[0],'Starts abduction; deltoid takes over after ~15°');
  st.setNote(id,ids[5],'Crosses the shoulder and the elbow');
  return id;
 });
}
const b=await launch();
for(const [name,shot] of Object.entries(shots)){
 if(only&&!only.split(',').includes(name))continue;
 const p=await openApp(b,{...DEV,language:lang});
 const setName=JSON.parse(fs.readFileSync(new URL(`captions/${lang}.json`,import.meta.url),'utf8')).setName;
 await p.evaluate(n=>{window.__setName=n;},setName);
 if(lang!=='en')await p.waitForFunction(l=>window.__store.getState().names?.lang===l,{timeout:20000},lang);
 await shot.run(p);await settle(p,900);
 await p.screenshot({path:`${out}/${device}-${name}.jpg`,quality:92});
 await p.close();
}
await b.close();
