// Captures real app screens (UI included) for the store screenshots.
import {launch,openApp,store,settle,mod} from './lib.mjs';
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
const safeTop=p=>pad?null:p.addStyleTag({content:'.pl-scroll{padding-top:74px!important}'});
/** A player some weeks in: levels, bests, badges, a streak. */
async function playing(p){
 await p.waitForFunction(()=>!!window.__store.getState().study&&window.__play.getState().hydrated,{timeout:20000});
 await p.evaluate(()=>{const t=Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
  window.__store.getState().setSetting('roomsSeen',true);window.__study.setState({activity:Array.from({length:12},(_,i)=>t-12+i)});
  window.__play.setState({xp:3310,week:{week:Math.floor((Math.floor(Date.now()/864e5)+3)/7),xp:1460},best:{find:3420,name:2985,rush:6150,survival:8720},badges:['first','daily','streak7','flawless','combo10','rush10','found100']});});
}
// Stand-in for Game Center (dev server only): invented players.
const REGION={en:'US',es:'ES',pt:'BR',fr:'FR',de:'DE',it:'IT',ru:'KZ',tr:'TR',ar:'SA',he:'IL',zh:'CN',ja:'JP'};
const gameCenter=[region=>{
 const P=[['Mia',2310],['Kenji',2085],['Sofia',1720],['Alex',1460],['Omar',1335],['Lucas',1190],['Hana',1040],['Emma',965],['Noah',880],['Leila',790],['Marco',705],['Ines',640]];
 const entries=P.map(([name,score],i)=>({id:name,rank:i+1,name,score,me:i===3}));
 window.__gameCenter={signIn:async()=>({signedIn:true,name:'Alex',region}),submit:async()=>{},award:async()=>{},photo:async()=>({url:null}),load:async()=>({entries,me:entries[3],total:900})};
},REGION[lang]];
// Invented players of a live room, each with an avatar from the app (see app/live/look.ts).
const ROOM=[['Alex','221102100121'],['Mia','053000040163'],['Leila','29a000100176'],['Kenji','110501011012'],['Omar','510240370135'],['Sofia','144101022384']];
/** Shows a room without the server: the state the server would send, put straight into the app's own store. */
async function live(p,phase,n,more={}){
 await safeTop(p);await p.addStyleTag({content:'.pod-rest{margin-bottom:14px!important}'});await playing(p);
 const client=await mod(p,'/live/client.ts'),me=await mod(p,'/live/me.ts');
 await p.evaluate(async(client,me,P,phase,more)=>{
  const s=window.__store.getState(),by=n=>s.index.atlas.concepts.find(c=>c.name===n)?.id,score=[8420,7910,7365,6240,5180,4470];
  me.useMe.setState({name:P[0][0],look:P[0][1]});
  const players=P.map(([name,av],i)=>({id:i+1,name,av,on:true,score:phase==='lobby'?0:score[i],rank:i+1,was:i+1,right:10-i,done:true}));
  const log=['right deltoid','right sartorius','right brachialis','right rectus femoris','right trapezius'].map(by).filter(Boolean).map((id,i)=>[id,1,i===3?0:1,3200+i*400,i===3?0:940-i*35]);
  client.useLive.setState({status:'in',code:'K7RM',trouble:null,until:performance.now()+1e7,room:{code:'K7RM',phase,setup:{topic:'muscles',level:'medium',count:10},host:1,you:1,game:1,at:0,total:10,left:1e7,players,...(phase==='done'?{log,best:4}:{}),...more}});
  s.openPlay('live');
 },client,me,ROOM.slice(0,n),phase,more);
}
/** A student in the middle of term: what they know, an exam date, a few days of learning. */
async function student(p,pro){
 await p.waitForFunction(()=>!!window.__store.getState().study&&window.__exam.getState().hydrated,{timeout:20000});
 await p.evaluate(pro=>{
  const day=Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5),know={},put=(l,h)=>l.split(',').forEach(k=>{know[k]={h,d:day-1};});
  put('sternocleidomastoid,brachioradialis,vastus medialis','000');put('soleus,tibialis anterior,flexor carpi radialis,extensor digitorum','10');
  put('deltoid,trapezius,brachialis,serratus anterior,rectus femoris,external oblique,gastrocnemius,rectus abdominis','01');put('biceps brachii,triceps brachii,gluteus maximus,sartorius,femur,humerus,pectoralis major,vastus lateralis,adductor longus,gracilis','011');
  window.__store.getState().setSetting('roomsSeen',true);
  window.__exam.setState({know,date:new Date((day+23)*864e5).toISOString().slice(0,10),scope:[],planStart:day,asked:true});if(pro)window.__pro.setState({pro:true,available:true});
 },pro);
}
const shots={
 // New in 1.6: the practical exam, live rooms (podium, lobby, avatar) and the weak-spots map as Pro shows it.
 exam:{run:async p=>{
  await p.addStyleTag({content:pad?'.rd-panel{bottom:190px!important}':'.rd-top{top:62px!important}.rd-panel{bottom:64px!important}'});await student(p,false);
  await p.evaluate(name=>{
   const s=window.__store.getState(),by=n=>s.index.atlas.concepts.find(c=>c.name===n)?.id,E=name;
   const st=n=>({id:by(n[0]),choices:n.map(by).filter(Boolean).sort()}),stations=Array.from({length:20},()=>st(E));
   window.__store.setState({sheet:null,play:null,room:null,selection:null});
   window.__run.setState({run:{id:1,scope:'all',stations,picked:stations.map((x,i)=>i<=6?x.id:null),at:6,started:Date.now(),endsAt:Date.now()+682e3,phase:'run',result:null}});
  },['arch of aorta','ascending aorta','pulmonary trunk','brachiocephalic artery']);await settle(p,4000);
 }},
 podium:{run:async p=>{await live(p,'done',5);await settle(p,3800);}},
 lobby:{run:async p=>{await live(p,'lobby',6);await settle(p,1500);}},
 avatar:{run:async p=>{await live(p,'lobby',3);await settle(p,800);await p.click('.lb-players .lv-me');await settle(p,1200);}},
 weak:{run:async p=>{
  if(!pad)await p.addStyleTag({content:'.mp-top{top:62px!important}'});await student(p,true);
  await p.evaluate(()=>window.__store.getState().openStudy({kind:'map'}));await settle(p,3500);
 }},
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
 // Move (1.6): the knee bent, with the muscles coloured by what they do. The elbow and the shoulder are for the website.
 ...Object.fromEntries(Object.entries({move:['knee',.92],'move-elbow':['bend',.9],'move-shoulder':['shoulder',.8]}).map(([name,[id,at]])=>[name,{run:async p=>{
  if(!pad)await p.addStyleTag({content:'.hr-top{top:62px!important}'});
  await store(p,m=>m.useAtlas.getState().openRoom('move'));await settle(p,1200);
  const mv=await mod(p,'/app/move/state.ts');await p.evaluate((x,id)=>x.useMove.getState().open(id),mv,id);
  await p.waitForFunction(()=>window.__move?.debug.ready,{timeout:30000});await settle(p,1200);
  // Comes up to the pose from below, as a finger would, so the panel doesn't say "on the way down".
  await p.evaluate(at=>window.__move.setAt(at-.15),at);await settle(p,900);await p.evaluate(at=>window.__move.setAt(at),at);await settle(p,1500);
 }}])),
 brain:{run:p=>select(p,'FMA50801')},
 layers:{run:async p=>{
  await store(p,m=>{const s=m.useAtlas.getState();s.showAllLayers();s.toggleLayer('muscles');});
  await openPanel(p);
  await scene(p,{layers:{...ALL_ON,muscular:'faded'},frame:[.5,1],yaw:.4,zoom:pad?.62:.5,shift:[pad?-.1:-.08,-.02,0]});
 }},
 // The game (1.5): its home with some progress, a "Name it" question on a combo, and the weekly leaderboard.
 play:{run:async p=>{
  await safeTop(p);await playing(p);
  await store(p,m=>m.useAtlas.getState().openPlay('home'));await settle(p,1800);
 }},
 quiz:{run:async p=>{
  if(pad)await p.addStyleTag({content:'.rd-panel{bottom:190px!important}'});
  if(!pad)await p.addStyleTag({content:'.rd-top{top:62px!important}.rd-clock{top:158px!important}.rd-combo{top:206px!important}.rd-panel{bottom:170px!important}'});
  await playing(p);
  await p.evaluate(()=>{
   const s=window.__store.getState(),by=n=>s.index.atlas.concepts.find(c=>c.name===n).id,q=(n,...o)=>({id:by(n),kind:'name',choices:[...o,n].map(by).sort()});
   const Q=[['right sartorius','right rectus femoris','right gracilis','right vastus lateralis'],['right rectus femoris','right sartorius','right gracilis','right vastus medialis'],['right gluteus maximus','right gluteus medius','right semitendinosus','right gracilis'],
    ['right brachialis','right coracobrachialis','right brachioradialis','right supraspinatus'],['right vastus lateralis','right rectus femoris','right sartorius','right gracilis']].map(x=>q(...x));
   s.startGame({mode:'name',day:1,setup:{topic:'muscles',level:'medium',count:10,seconds:15,ask:'both'},questions:[...Q,...Q]});
   for(let i=0;i<4;i++){const g=()=>window.__store.getState();g().gameChoose(g().game.queue[g().game.at]);g().gameNext();}
  });
  await settle(p,2600);
 }},
 boards:{run:async p=>{
  await safeTop(p);await playing(p);
  await store(p,m=>m.useAtlas.getState().openPlay('boards'));await settle(p,1500);
 }},
 // Study home: a streak, cards due, today's challenge and the ready-made sets (1.3).
 home:{run:async p=>{
  await p.waitForFunction(()=>!!window.__store.getState().study,{timeout:20000});
  await seedSet(p);await p.evaluate(()=>window.__store.getState().setSetting('roomsSeen',true));
  await p.evaluate(()=>{const st=window.__study.getState(),t=Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
   window.__study.setState({activity:Array.from({length:12},(_,i)=>t-11+i)});
   const s=st.sets[0];window.__study.setState({sets:[{...s,items:s.items.map((i,k)=>k>=4&&k<7?{...i,box:1,due:t,seen:t-3}:i)}]});});
  await store(p,m=>m.useAtlas.getState().openSheet('study'));await settle(p,1000);
 }},
 // Study home in 1.6, for the website: exam date, plan and the fact of the day.
 study:{run:async p=>{
  await safeTop(p);await playing(p);await student(p,false);await store(p,m=>m.useAtlas.getState().setSetting('moveSeen',true));
  await store(p,m=>m.useAtlas.getState().openSheet('study'));await settle(p,2500);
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
  // Two languages have labels longer than the app's fixed column (study.css: .mc-row, .rv-facts).
  if(['ru','it'].includes(lang))await p.addStyleTag({content:'.mc-row{grid-template-columns:122px minmax(0,1fr)!important}'});
  await p.evaluate(()=>{const b=document.querySelector('.id-body');const c=document.querySelector('.mc');if(b&&c)b.scrollTop=c.offsetTop-b.offsetTop-8;});
  await settle(p,900);
 }},
 // A study set mid-way through the term (1.2).
 studyset:{run:async p=>{
  const id=await seedSet(p);await safeTop(p);
  await p.evaluate(id=>window.__store.getState().openStudy({kind:'set',id}),id);await settle(p,900);
 }},
 // Review on the model, answer revealed (1.2).
 review:{run:async p=>{
  const id=await seedSet(p);
  if(lang==='ru')await p.addStyleTag({content:'.rv-facts{grid-template-columns:92px minmax(0,1fr)!important}'});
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
 const p=await openApp(b,{...DEV,language:lang,init:gameCenter});
 const setName=JSON.parse(fs.readFileSync(new URL(`captions/${lang}.json`,import.meta.url),'utf8')).setName;
 await p.evaluate(n=>{window.__setName=n;},setName);
 if(lang!=='en')await p.waitForFunction(l=>window.__store.getState().names?.lang===l,{timeout:20000},lang);
 await shot.run(p);await settle(p,900);
 await p.screenshot({path:`${out}/${device}-${name}.jpg`,quality:92});
 await p.close();
}
await b.close();
