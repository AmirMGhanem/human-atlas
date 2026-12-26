// The right leg for the Move section: hip, knee and ankle.
import {across,add,ball,clamp,dot,fuse,highest,len,lowest,mean,muscle,norm,open,points,skin,smooth,soft,stiff,sub,vesselLine,weld} from './body.mjs';
import {r4,simplify} from './lib.mjs';

const FOOT=/^(Right (talus|calcaneus|cuboid bone|.*cuneiform bone|.*metatarsal bone)|Navicular bone of right foot|.*phalanx of right .*toe|Sesamoid bone of right foot)$/;
/** role · what it crosses · part ids */
const MUSCLES={
 rectusFemoris:['hip','patella','FJ1433'],vastus:['patella','FJ1441','FJ1442','FJ1443'],
 hamstrings:['hip','knee','FJ1395','FJ1435','FJ1436'],shortBiceps:['knee','FJ1444'],
 gastrocnemius:['knee','ankle','FJ1394','FJ1397'],soleus:['ankle','FJ1437'],
 tibialisAnterior:['ankle','FJ1439'],toeExtensors:['ankle','FJ1406','FJ1408'],
 iliopsoas:['hip','FJ1422','FJ1431'],gluteusMaximus:['hip','FJ1418'],
};
/** Seen, but not among the main movers here. */
const OTHERS={hip:['FJ1419','FJ1420','FJ1428','FJ1427','FJ1402','FJ1401','FJ1404','FJ1403','FJ1425','FJ1432'],long:['FJ1434','FJ1421','FJ1438'],calf:['FJ1410','FJ1409','FJ1411','FJ1440','FJ1414','FJ1415','FJ1430','FJ1429'],foot:['FJ1407','FJ1400','FJ1390','FJ1413','FJ1396','FJ1393','FJ1398','FJ1412','FJ1391','FJ1399']};

export async function buildLeg(){
 const b=open(),femur=b.pts('Right femur'),tibia=b.pts('Right tibia'),fibula=b.pts('Right fibula'),patella=b.pts('Right patella');
 // ---------- the joints, read from the bones ----------
 const top=highest(femur),head=ball(femur.filter(p=>p[1]>top-.045&&p[0]>-.088)),hip=head.c;
 const low=lowest(femur),condyle=side=>ball(femur.filter(p=>p[1]<low+.036&&p[2]<mean(femur,q=>q[1]<low+.036)[2]+.004&&(side>0?p[0]>-.074:p[0]<-.088))).c,med=condyle(1),lat=condyle(-1),knee=add(med,sub(lat,med),.5),kneeAxis=norm(sub(med,lat));
 const inner=mean(tibia,p=>p[1]<lowest(tibia)+.006),outer=mean(fibula,p=>p[1]<lowest(fibula)+.012),ankle=add(inner,sub(outer,inner),.5),ankleAxis=norm(sub(outer,inner));
 const HIP=0,KNEE=1,PATELLA=2,ANKLE=3,GLIDE=4,SHIN=5,joints=[{id:'hip',pivot:r4(hip),axis:[-1,0,0]},{id:'knee',pivot:r4(knee),axis:kneeAxis},{id:'patella',pivot:r4(knee),axis:kneeAxis},{id:'ankle',pivot:r4(ankle),axis:ankleAxis},
  // The kneecap also glides into the groove between the two rounded ends of the thigh bone.
  {id:'glide',pivot:r4(knee),axis:norm(sub(knee,mean(patella)))},
  // What the shin turns more than the kneecap: together they make the knee's whole turn.
  {id:'shin',pivot:r4(knee),axis:kneeAxis}];
 // ---------- bones ----------
 const foot=b.parts.filter(p=>FOOT.test(p.name)),mine=['Right femur','Right tibia','Right fibula','Right patella','Right hip bone','Sacrum'],skip=new Set([...mine.map(n=>b.part(n).id),...foot.map(p=>p.id)]);
 const groups={
  femur:stiff(await b.fine('Right femur'),[HIP]),tibia:stiff(await b.fine('Right tibia'),[KNEE,HIP]),fibula:stiff(await b.fine('Right fibula'),[KNEE,HIP]),patella:stiff(await b.fine('Right patella'),[GLIDE,PATELLA,HIP]),
  foot:fuse(await Promise.all(foot.map(async p=>stiff(await b.light(p,420),[ANKLE,KNEE,HIP])))),
  pelvis:fuse([stiff(await b.fine('Right hip bone'),[]),stiff(await b.light('Sacrum',1200),[])]),
  body:await b.behind(skip,(c,p)=>c[1]>.5&&c[1]<1.5||p.name.startsWith('Left'),70),
 };
 // ---------- how far each point follows ----------
 const kneeAt=(h=.05)=>p=>smooth(h,-h,p[1]-knee[1]),ankleAt=(h=.022)=>p=>smooth(h,-h,p[1]-ankle[1]);
 const pelvis=b.surface('Right hip bone','Sacrum'),thigh=b.surface('Right femur'),shaft=b.surface('Right femur','Right iliotibial tract');
 /** The heel sticks out behind the ankle: how far decides how much the calf's cord moves. */
 const HEEL=-(ankle[2]-mean(b.pts('Right calcaneal tendon'),p=>p[1]<ankle[1])[2]);
 /** Front of the knee to its axis: the wheel the thigh's front muscles run over. */
 const WHEEL=-.052;
 const patellaTop=highest(patella),apex=lowest(patella),knob=knee[1]-.06,down=p=>-p[1];
 const muscles={};
 const put=(id,g,o)=>{const m=muscle(joints,g,{along:down,...o,name:b.part(id).name});groups[id]=m.geo;muscles[id]=m.info;};
 const byT=(a,c)=>t=>smooth(a,c,t);
 for(const [role,[...x]] of Object.entries(MUSCLES))for(const id of x.filter(v=>/^FJ/.test(v))){
  const g=await b.fine(id);
  if(role==='vastus'||role==='rectusFemoris'){
   // They hold the kneecap, and go on below it as the cord to the shin bone.
   const cap=pts=>pts.map(p=>smooth(patellaTop+.085,patellaTop-.012,p[1])),shin=pts=>pts.map(p=>clamp((apex-p[1])/(apex-knob)));
   put(id,g,{role,on:[GLIDE,PATELLA,SHIN,HIP],share:(pts,t)=>{const c=cap(pts),s=shin(pts),f=c.map((v,i)=>v*(1-s[i]));return [f,c.map((v,i)=>Math.max(v,s[i])),s,role==='vastus'?t.map(()=>1):t.map(byT(0,.2))];},levers:[0,WHEEL,0,role==='vastus'?0:.036]});}
  else if(role==='hamstrings')put(id,g,{role,atLeast:[.02],on:[KNEE,HIP],share:(pts,t)=>[pts.map(kneeAt(.055)),t.map(byT(0,.2))]});
  else if(role==='shortBiceps')put(id,g,{role,on:[KNEE,HIP],share:(pts,t)=>[pts.map(kneeAt(.055)),t.map(()=>1)]});
  else if(role==='gastrocnemius')put(id,g,{role,on:[ANKLE,KNEE,HIP],share:(pts,t)=>[pts.map(p=>smooth(ankle[1]+.03,ankle[1]-.012,p[1])),pts.map(kneeAt(.045)),t.map(()=>1)],levers:[HEEL,.018,0]});
  else if(role==='soleus')put(id,g,{role,levers:[HEEL,0,0],on:[ANKLE,KNEE,HIP],share:(pts,t)=>[pts.map(p=>smooth(ankle[1]+.03,ankle[1]-.012,p[1])),t.map(()=>1),t.map(()=>1)]});
  else if(role==='tibialisAnterior'||role==='toeExtensors')put(id,g,{role,on:[ANKLE,KNEE,HIP],share:(pts,t)=>[pts.map(ankleAt()),t.map(()=>1),t.map(()=>1)]});
  else if(role==='iliopsoas')put(id,g,{role,on:[HIP],share:pts=>[pts.map(p=>smooth(hip[1]+.035,hip[1]-.05,p[1]))]});
  else if(role==='gluteusMaximus'){const w=across(g,pelvis,shaft);const o=[-.03,.96,-.09],d=norm(sub([-.13,.79,-.045],o));put(id,g,{role,on:[HIP],along:p=>dot(sub(p,o),d),share:()=>[w],levers:[-.03]});}
 }
 // The strong cord of the calf (it slides with the calf's muscles).
 {const m=muscle(joints,await b.fine('FJ1405'),{name:'Right calcaneal tendon',role:'cord',on:[ANKLE,KNEE,HIP],levers:[HEEL,0,0],cord:true,along:down,share:(pts,t)=>[pts.map(p=>smooth(ankle[1]+.03,ankle[1]-.012,p[1])),t.map(()=>1),t.map(()=>1)]});groups.FJ1405=m.geo;muscles.FJ1405=m.info;}
 for(const id of OTHERS.hip){const g=await b.light(id,800),w=across(g,pelvis,thigh),far=['FJ1402','FJ1403','FJ1404','FJ1401'].includes(id)?points(g).map(p=>smooth(hip[1]-.05,hip[1]-.15,p[1])):[];put(id,g,{on:[HIP],share:()=>[w.map((v,i)=>Math.max(v,far[i]??0))]});}
 for(const id of OTHERS.long){const g=await b.light(id,900);put(id,g,{on:[KNEE,HIP],share:(pts,t)=>[pts.map(kneeAt(.055)),t.map(byT(0,.3))]});}
 for(const id of OTHERS.calf){const g=await b.light(id,800);put(id,g,{on:[ANKLE,KNEE,HIP],share:(pts,t)=>[pts.map(ankleAt(.02)),id==='FJ1430'||id==='FJ1429'?pts.map(kneeAt(.045)):t.map(()=>1),t.map(()=>1)]});}
 for(const id of OTHERS.foot)put(id,await b.light(id,350),{on:[ANKLE,KNEE,HIP],share:pts=>[pts.map(()=>1),pts.map(()=>1),pts.map(()=>1)]});
 {const g=await b.light('Right iliotibial tract',900),t=points(g);groups.band=soft(g,p=>[[KNEE,HIP],[kneeAt(.055)(p),smooth(hip[1]+.09,hip[1]-.04,p[1])]]);void t;}
 // ---------- vessels ----------
 const onLeg=p=>[ankleAt(.03)(p),kneeAt(.05)(p),smooth(hip[1]+.03,hip[1]-.05,p[1])],LEG=[ANKLE,KNEE,HIP];
 const vessel=async names=>fuse(await Promise.all(names.map(async n=>{const g=await b.light(n,/saphenous/.test(n)?1500:1100);return soft(g,p=>[LEG,onLeg(p)]);})));
 const A=['Right femoral artery','Right popliteal artery','Right posterior tibial artery','Right anterior tibial artery'],V=['Right femoral vein','Right great saphenous vein','Right popliteal vein','Right posterior tibial vein'];
 groups.arteries=await vessel(A);groups.veins=await vessel(V);
 const flow=(kind,names)=>({kind,on:[ANKLE,KNEE,HIP,0],line:vesselLine(b,names,onLeg)});
 const flows=[flow('artery',A.slice(0,3)),flow('artery',[A[0],A[1],A[3]]),flow('vein',[V[1]]),flow('vein',[V[0],V[2],V[3]])];
 const footPts=foot.flatMap(p=>b.pts(p.id)),heel=mean(b.pts('Right calcaneus'));
 const grips={
  shin:{on:[KNEE,HIP,0,0],share:[1,1,0,0],at:r4(add(ankle,[0,.05,0])),from:r4(add(knee,[0,-.12,0]))},
  foot:{on:LEG.concat(0),share:[1,1,1,0],at:r4(mean(footPts,p=>p[2]>.07)),from:r4(heel)},
  thigh:{on:[HIP,0,0,0],share:[1,0,0,0],at:r4(add(knee,[0,.03,.02])),from:r4(add(hip,[0,-.14,0]))},
 };
 return {groups,extra:{joints,muscles,flows,grips,kinds:{body:'far',band:'band',arteries:'vessel',veins:'vessel'}}};
}
