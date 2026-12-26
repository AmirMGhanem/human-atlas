// The right forearm and hand for the Move section: the wrist, and every joint of the fingers.
import {add,cross,dot,fuse,highest,len,lowest,mean,muscle,norm,open,smooth,soft,stiff,sub} from './body.mjs';
import {r4} from './lib.mjs';

const FINGERS=['thumb','index','middle','ring','little'],CARPAL=/^Right (scaphoid|lunate|triquetral|pisiform|hamate|capitate|trapezium|trapezoid)$/;
const MUSCLES={
 wristFlexors:['FJ1496','FJ1473','FJ1518','FJ1502'],wristExtensors:['FJ1490','FJ1489','FJ1472','FJ1517'],
 fingerFlexors:['FJ1475','FJ1499','FJ1497'],thumbFlexor:['FJ1498'],
 fingerExtensors:['FJ1492','FJ1493','FJ1491'],thumbExtensor:['FJ1495'],
};
const OTHERS=['FJ1487','FJ1505','FJ1474','FJ1516','FJ1503','FJ1484','FJ1494'],SMALL=['FJ1483','FJ1501','FJ1514','FJ1466','FJ1469','FJ1470','FJ1482','FJ1481','FJ1515','FJ1509','FJ1510','FJ1511'];

export async function buildHand(){
 const b=open(),radius=b.pts('Right radius'),ulna=b.pts('Right ulna'),of=n=>b.pts(n);
 // ---------- the joints, read from the bones ----------
 const rs=mean(radius,p=>p[1]<lowest(radius)+.008),us=mean(ulna,p=>p[1]<lowest(ulna)+.006),elbow=add(mean(radius,p=>p[1]>highest(radius)-.02),sub(mean(ulna,p=>p[1]>highest(ulna)-.03),mean(radius,p=>p[1]>highest(radius)-.02)),.5);
 const cap=of('Right capitate'),wrist=mean(cap,p=>p[1]>highest(cap)-.01),fore=norm(sub(wrist,elbow)),front=norm(cross(sub(rs,us),fore)),ahead=front[2]>0?front:front.map(v=>-v),wristAxis=norm(cross(fore,ahead));
 const bones={thumb:['Right first metacarpal bone','Proximal phalanx of right thumb','Distal phalanx of right thumb'],...Object.fromEntries(['second','third','fourth','fifth'].map((n,i)=>{const f=FINGERS[i+1];return [f,[`Right ${n} metacarpal bone`,`Proximal phalanx of right ${f} finger`,`Middle phalanx of right ${f} finger`,`Distal phalanx of right ${f} finger`]];}))};
 /** Ends of a long bone, seen along it: the end nearer the wrist first. */
 const ends=n=>{const p=of(n),c=mean(p);let d=[0,0,0];for(const q of p){const v=sub(q,c);if(len(v)>len(d))d=v;}d=norm(d);const s=p.map(q=>dot(sub(q,c),d)),lo=Math.min(...s),hi=Math.max(...s),k=(hi-lo)*.16,a=mean(p.filter((_,i)=>s[i]<lo+k)),z=mean(p.filter((_,i)=>s[i]>hi-k));return len(sub(a,wrist))<len(sub(z,wrist))?[a,z]:[z,a];};
 const joints=[{id:'wrist',pivot:r4(wrist),axis:wristAxis}],rays=[],J={};
 for(const f of FINGERS){
  const E=bones[f].map(ends),line=[E[0][0],...E.map(e=>e[1])],turns=line.slice(1,-1);
  // Each finger bends in its own plane, towards the palm.
  let axis=norm(cross(sub(line[2],line[1]),sub(line.at(-1),line[2])));if(f!=='thumb'){const flat=norm(cross(sub(line[2],line[1]),ahead));axis=norm(add(flat,axis,dot(axis,flat)>0?.35:-.35));}
  const ids=turns.map((p,i)=>{const id=`${f}${i+1}`;J[id]=joints.length;joints.push({id,pivot:r4(p),axis});return J[id];});
  if(f==='thumb'){J.thumb0=joints.length;joints.push({id:'thumb0',pivot:r4(line[0]),axis:norm(add(fore,ahead,-.35)).map(v=>-v)});ids.unshift(J.thumb0);}
  const at=[0];for(let i=1;i<line.length;i++)at.push(at[i-1]+len(sub(line[i],line[i-1])));rays.push({f,line,at,ids,thumb:f==='thumb'});
 }
 const W=0;
 /** Which finger a point belongs to, how far along it lies, and so which joints it follows. */
 const ray=(p,only)=>{let best=null;for(const r of rays){if(only&&!only.includes(r.f))continue;for(let i=1;i<r.line.length;i++){const a=r.line[i-1],v=sub(r.line[i],a),l=len(v),k=Math.min(i===r.line.length-1?1.4:1,Math.max(0,dot(sub(p,a),v)/l/l)),d=len(sub(p,add(a,v,k)));if(!best||d<best.d)best={r,d,s:r.at[i-1]+k*l};}}return best;};
 const wristAt=(h=.016)=>p=>smooth(-h,h,dot(sub(p,wrist),fore)+.006);
 const follow=(p,only,h=.006)=>{const {r,s}=ray(p,only),out=[],sh=[],n=r.ids.length;for(let i=n-1;i>=0;i--){out.push(r.ids[i]);const at=r.thumb?r.at[i]:r.at[i+1];sh.push(r.thumb&&i===0?smooth(-.012,.012,s):smooth(at-h,at+h,s));}while(out.length<3){out.unshift(0);sh.unshift(0);}return [[...out,W],[...sh,wristAt()(p)]];};
 // ---------- bones ----------
 const groups={},skip=new Set(),stay=async(n,l)=>{const p=b.part(n);skip.add(p.id);return stiff(await b.fine(p.id),l);};
 groups.forearm=fuse([await stay('Right radius',[]),await stay('Right ulna',[])]);
 groups.humerus=await stay('Right humerus',[]);
 groups.palm=fuse(await Promise.all([...b.parts.filter(p=>CARPAL.test(p.name)).map(p=>p.name),...FINGERS.slice(1).map(f=>bones[f][0])].map(n=>stay(n,[W]))));
 groups.fingers=fuse((await Promise.all(rays.map(r=>Promise.all(bones[r.f].slice(r.thumb?0:1).map((n,i)=>stay(n,[...r.ids.slice(0,i+1).reverse(),W])))))).flat());
 groups.body=await b.behind(skip,(c,p)=>c[1]>.8&&c[1]<1.5&&!/^Right (scapula|clavicle)$/.test(p.name),70);
 // ---------- muscles ----------
 const muscles={},along=p=>dot(sub(p,elbow),fore);
 const put=(id,g,{fingers,thumb,...o})=>{
  const own=thumb?rays[0]:rays[2],on=[...own.ids].reverse().concat(W),only=thumb?['thumb']:fingers,F=[];
  const m=muscle(joints,g,{along,...o,name:b.part(id).name,on,share:pts=>{const l=pts.map(p=>only?follow(p,only):[[...on],[0,0,0,wristAt()(p)]]);F.push(...l);return on.map((_,k)=>l.map(x=>x[1][k]));}});
  if(only)F.forEach((x,i)=>x[0].forEach((v,k)=>{m.geo.j[i*4+k]=v;}));
  groups[id]=m.geo;muscles[id]=m.info;
 };
 const four=FINGERS.slice(1);
 for(const [role,ids] of Object.entries(MUSCLES))for(const id of ids){
  const g=await b.fine(id),flex=/Flexor/.test(role),thumb=/thumb/.test(role);
  if(/wrist/.test(role))put(id,g,{role,levers:[0,0,0,null],atLeast:[0,0,0,flex?.012:-.01]});
  else put(id,g,{role,thumb,fingers:id==='FJ1493'?['index']:id==='FJ1491'?['little']:four,levers:thumb?(flex?[.006,.008,0,null]:[-.004,-.006,0,null]):flex?[.005,.008,.01,null]:[-.003,-.005,-.008,null],atLeast:[0,0,0,flex?.012:-.01]});
 }
 for(const id of OTHERS)put(id,await b.light(id,700),id==='FJ1484'||id==='FJ1494'?{thumb:true}:{});
 for(const id of SMALL){const g=await b.light(id,700);put(id,g,{role:'small',levers:[0,0,0,0],...(['FJ1509','FJ1510','FJ1511'].includes(id)?{fingers:four}:{})});}
 const palm=mean(of('Right third metacarpal bone')),tip=rays[2].line.at(-1);
 const grips={hand:{on:[W,0,0,0],share:[1,0,0,0],at:r4(add(rays[2].line[1],ahead,.006)),from:r4(wrist)},fingers:{on:[J.middle2,J.middle1,W,0],share:[1,1,1,0],at:r4(add(rays[2].line[3],sub(tip,rays[2].line[3]),.3)),from:r4(palm)}};
 return {groups,extra:{joints,muscles,flows:[],grips,kinds:{body:'far',humerus:'dim'}}};
}
