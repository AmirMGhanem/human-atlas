// The right arm for the Move section (BodyParts3D, CC BY 4.0), in the body's own space (metres, y up, z front).
// Everything that needs the whole arm at once is worked out here, so the phone only has to turn points: where the joints
// are, how much of each movement every point takes part in, and each muscle's middle line.
//   _W per point: how far it follows the elbow · how far it follows the turning palm · tendon (1) or belly (0) · place along its muscle
import {merge,r4,round,simplify,source,withNormals} from './lib.mjs';

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(...a),norm=a=>a.map(v=>v/(len(a)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export const turnPoint=(p,o,n,a)=>{const v=sub(p,o),c=Math.cos(a),s=Math.sin(a),x=cross(n,v),d=dot(n,v)*(1-c);return [0,1,2].map(i=>o[i]+v[i]*c+x[i]*s+n[i]*d);};

/** The muscles that do these movements. `flex` bends the elbow, `extend` straightens it, `up` turns the palm forward, `down` turns it back. */
const ROLES={
 FJ1478:['biceps','flex','up'],FJ1512:['biceps','flex','up'],FJ1486:['brachialis','flex'],FJ1487:['brachioradialis','flex'],
 FJ1477:['triceps','extend'],FJ1479:['triceps','extend'],FJ1480:['triceps','extend'],FJ1485:['anconeus','extend'],
 FJ1505:['supinator','up'],FJ1474:['pronatorTeres','down'],FJ1516:['pronatorTeres','down'],FJ1503:['pronatorQuadratus','down'],
};
/** Where the two short turning muscles begin and end (the pins of their cards), for their own direction. */
const OWN={FJ1505:[[-.2236,1.1005,-.0389],[-.241,1.0632,-.0109]],FJ1474:[[-.1975,1.122,-.0174],[-.2506,1.029,-.0141]],FJ1516:[[-.1975,1.122,-.0174],[-.2506,1.029,-.0141]],FJ1503:[[-.2286,.9396,.0079],[-.2689,.9119,.0148]]};
const HAND=/phalanx|metacarpal|scaphoid|lunate|triquetral|pisiform|hamate|capitate|trapez/i;

/** Joins points that share a place (the source splits them at every fold), so a part can be thinned out. */
function weld(g){const at=new Map(),pos=[],map=[];for(let i=0;i<g.pos.length;i+=3){const p=g.pos.slice(i,i+3),k=Array.from(p,v=>v.toFixed(4)).join();if(!at.has(k)){at.set(k,at.size);pos.push(...p);}map.push(at.get(k));}
 const idx=[];for(let i=0;i<g.idx.length;i+=3){const t=[0,1,2].map(k=>map[g.idx[i+k]]);if(new Set(t).size===3)idx.push(...t);}return withNormals(Float32Array.from(pos),Uint32Array.from(idx));}

export async function buildArm(){
 const s=source('bp3d'),P=(g,i)=>[g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]],points=g=>Array.from({length:g.pos.length/3},(_,i)=>P(g,i));
 const centre=p=>[0,1,2].map(k=>(p.bounds[0][k]+p.bounds[1][k])/2),near=p=>{const c=centre(p);return c[0]<-.13&&c[1]>.6&&c[1]<1.45;};
 const of=(system,want)=>s.parts.filter(p=>p.system===system&&want(p)),read=p=>s.read(p.id??p);
 const mean=(pts,f)=>{const l=pts.filter(f);return l.reduce((a,p)=>add(a,p,1/l.length),[0,0,0]);},lowest=l=>Math.min(...l.map(p=>p[1])),highest=l=>Math.max(...l.map(p=>p[1]));
 const byName=n=>s.parts.find(p=>p.name===n),humerus=points(read(byName('Right humerus'))),radius=points(read(byName('Right radius'))),ulna=points(read(byName('Right ulna')));

 // ---------- the joints, read from the bones ----------
 // Elbow: the line between the two bony points on either side of it.
 const lo=lowest(humerus),low=humerus.filter(p=>p[1]<lo+.03);let far=[low[0],low[1]],best=0;
 for(const a of low)for(const b of low){const d=(a[0]-b[0])**2+(a[2]-b[2])**2;if(d>best){best=d;far=[a,b];}}
 if(far[0][0]>far[1][0])far.reverse();
 const elbow=mean(humerus,p=>p[1]<lo+.018),head=mean(humerus,p=>p[1]>highest(humerus)-.035);
 const wrist=add(mean(radius,p=>p[1]<lowest(radius)+.015).map(v=>v/2),mean(ulna,p=>p[1]<lowest(ulna)+.015),.5);
 const upper=norm(sub(elbow,head)),fore=norm(sub(wrist,elbow));
 let axis=norm(sub(far[1],far[0]));if(turnPoint(fore,[0,0,0],axis,.5)[2]<fore[2])axis=axis.map(v=>-v);
 const flat=v=>norm(add(v,axis,-dot(v,axis))),rest=Math.atan2(dot(cross(flat(upper),flat(fore)),axis),dot(flat(upper),flat(fore)));
 // Palm: the radius turns about the line from the middle of its own head to the lower end of the ulna.
 const radialHead=mean(radius,p=>p[1]>highest(radius)-.007),ulnaHead=mean(ulna,p=>p[1]<lowest(ulna)+.012&&p[1]>lowest(ulna)+.003),pivot=norm(sub(radialHead,ulnaHead));
 const joint={elbow:r4(elbow),axis,upper,fore,rest,radialHead:r4(radialHead),pivot,wrist:r4(wrist)};

 // ---------- how far each point follows ----------
 let front=norm(cross(axis,flat(upper)));if(front[2]<0)front=front.map(v=>-v);
 const mitre=norm(add(upper,fore)),bend=(p,h)=>smooth(-h,h,dot(sub(p,elbow),mitre)),reach=dot(sub(wrist,elbow),fore),down=p=>dot(sub(p,elbow),fore);
 const along=p=>{const d=sub(p,elbow),a=dot(d,upper);return a<0?a:Math.max(0,dot(d,fore));};
 /** The forearm twists evenly from the elbow (still) to the wrist (turns with the hand). */
 const twist=p=>smooth(-.05,1.05,down(p)/reach);
 const gap=(p,bone)=>{let m=9;for(const q of bone){const d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;if(d<m)m=d;}return Math.sqrt(m);};
 const share=p=>{const u=gap(p,ulna),r=gap(p,radius);return u/(u+r||1);};
 /** Evens a value out over a mesh, so nothing tears; `keep` says how firmly each point holds its own. */
 function even(g,v,keep,times){
  const key=new Map(),id=points(g).map(p=>{const k=p.map(x=>x.toFixed(5)).join();if(!key.has(k))key.set(k,key.size);return key.get(k);}),n=key.size,nb=Array.from({length:n},()=>new Set()),x=new Float64Array(n),k=new Float64Array(n);
  id.forEach((j,i)=>{x[j]=v[i];k[j]=keep[i];});for(let i=0;i<g.idx.length;i+=3)for(let a=0;a<3;a++){const p=id[g.idx[i+a]],q=id[g.idx[i+(a+1)%3]];if(p!==q){nb[p].add(q);nb[q].add(p);}}
  const own=x.slice();let cur=x;for(let t=0;t<times;t++){const next=new Float64Array(n);for(let i=0;i<n;i++){let a=0;for(const j of nb[i])a+=cur[j];next[i]=nb[i].size?own[i]*k[i]+(a/nb[i].size)*(1-k[i]):cur[i];}cur=next;}
  return id.map(j=>cur[j]);
 }
 const constant=(g,b,t)=>{const n=g.pos.length/3;return {...g,w:Float32Array.from({length:n*4},(_,i)=>[b,t,0,0][i%4])};};
 const fused=list=>{const g=merge(list),w=new Float32Array(g.pos.length/3*4);let o=0;for(const l of list){w.set(l.w,o);o+=l.w.length;}return {...g,w};};

 const groups={},muscles={};
 // ---------- bones ----------
 const bones=of('skeletal',p=>near(p)&&p.id!=='iliotibial'),fine=p=>round(read(p));
 groups.humerus=constant(fine(byName('Right humerus')),0,0);groups.ulna=constant(fine(byName('Right ulna')),1,0);groups.radius=constant(fine(byName('Right radius')),1,1);
 groups.hand=fused(bones.filter(p=>HAND.test(p.name)).map(p=>constant(read(p),1,1)));
 const girdle=of('skeletal',p=>/^Right (scapula|clavicle)$/.test(p.name));groups.girdle=fused(girdle.map(p=>constant(weld(read(p)),0,0)));
 const skip=new Set([...bones,...girdle].map(p=>p.id)),rest_=of('skeletal',p=>!skip.has(p.id)&&centre(p)[1]>.8&&!/cartilage|iliotibial|gingiva|tooth|teeth/i.test(p.name));
 const body=[];for(const p of rest_){const g=read(p);body.push(await simplify(weld(g),Math.min(1,Math.max(.1,110/(g.idx.length/3))),.4));}
 groups.body=constant(merge(body.filter(g=>g.idx.length)),0,0);
 const membrane=read(byName('Interosseous membrane of right forearm'));groups.membrane={...membrane,w:Float32Array.from(points(membrane).flatMap(p=>[1,share(p),0,0]))};

 // ---------- muscles ----------
 const list=of('muscular',p=>(near(p)&&!/fasciae latae|teres minor/i.test(p.name))||/right (supraspinatus|infraspinatus|subscapularis)$/i.test(p.name));
 for(const p of list){
  const [name,...jobs]=ROLES[p.id]??[],raw=read(p),g=name||raw.idx.length/3<700?round(raw):raw,pts=points(g),n=pts.length,flex=jobs.includes('flex'),ext=jobs.includes('extend'),span=flex||ext;
  const own=OWN[p.id]&&{o:OWN[p.id][0],d:norm(sub(OWN[p.id][1],OWN[p.id][0]))},S=pts.map(q=>own?dot(sub(q,own.o),own.d):along(q)),s0=Math.min(...S),s1=Math.max(...S),L=Math.max(.01,s1-s0),t=S.map(v=>(v-s0)/L);
  // Middle line and thickness, in slices along the muscle.
  const B=28,mid=Array.from({length:B+1},()=>[0,0,0]),count=new Array(B+1).fill(0),thick=new Array(B+1).fill(0),slot=t.map(v=>Math.round(v*B));
  pts.forEach((q,i)=>{mid[slot[i]]=add(mid[slot[i]],q);count[slot[i]]++;});const full=mid.map((m,b)=>count[b]?m.map(v=>v/count[b]):null);
  for(let b=0;b<=B;b++)if(!full[b]){let a=b,c=b;while(a>0&&!full[a])a--;while(c<B&&!full[c])c++;full[b]=[...(full[a]??full[c])];}
  for(let k=0;k<3;k++)for(let b=1;b<B;b++)full[b]=full[b].map((v,i)=>v/2+(full[b-1][i]+full[b+1][i])/4);
  pts.forEach((q,i)=>{thick[slot[i]]+=len(sub(q,full[slot[i]]))/count[slot[i]];});const most=Math.max(...thick);
  // How far the muscle passes from the elbow: that times the angle is how much its length changes.
  const at=pts.filter((_,i)=>Math.abs(S[i])<.03);let arm=!own&&at.length?at.reduce((a,q)=>a+dot(sub(q,elbow),front),0)/at.length:0;if(ext)arm=Math.min(arm,-.016);if(flex)arm=Math.max(arm,.02);
  const h=flex?.062:ext?.045:.036;let wb=pts.map(q=>bend(q,h));
  // The triceps ends on the tip of the ulna, which swings with the forearm.
  if(name==='triceps')wb=wb.map((v,i)=>Math.max(v,smooth(.93,1,t[i])));
  let wt;
  if(name==='biceps')wt=pts.map(q=>smooth(.004,.034,down(q)));
  else if(name==='brachialis'||ext||!wb.some(v=>v>.02))wt=pts.map(()=>0);
  else if(name==='supinator'||name==='pronatorQuadratus')wt=even(g,pts.map(q=>smooth(.12,.88,share(q))*smooth(-.005,.02,down(q))),pts.map(()=>.12),12);
  else if(name==='pronatorTeres')wt=t.map(v=>smooth(.08,.95,v));
  else{
   // Deep muscles hold on to the bone they lie on; the rest twist evenly.
   const u=pts.map(q=>gap(q,ulna)),r=pts.map(q=>gap(q,radius)),tight=pts.map((q,i)=>down(q)>reach*.93||down(q)<0||name?0:Math.exp(-((Math.min(u[i],r[i])/.005)**2)));
   wt=even(g,pts.map((q,i)=>twist(q)*(1-tight[i])+(r[i]<u[i]?1:0)*tight[i]),pts.map((q,i)=>.05+.12*tight[i]),40);
   if(pts.every(q=>down(q)>reach*.9))wt=pts.map(()=>1);
  }
  const thin=t.map(v=>{const x=v*B,b=Math.min(B-1,Math.floor(x));return 1-smooth(.28,.62,(thick[b]+(thick[b+1]-thick[b])*(x-b))/most);});
  // The thin square one lies flat on both bones: lifted a hair, so they don't poke through.
  if(name==='pronatorQuadratus')for(let i=0;i<g.pos.length;i++)g.pos[i]+=g.nor[i]/32767*.0014;
  groups[p.id]={...g,w:Float32Array.from(pts.flatMap((_,i)=>[wb[i],wt[i],thin[i],t[i]]))};
  const lineW=full.map((_,b)=>{let a=0,c=0,k=0;t.forEach((v,i)=>{if(Math.abs(v*B-b)<1.2){a+=wb[i];c+=wt[i];k++;}});return k?[a/k,c/k]:null;});for(let b=0;b<=B;b++)lineW[b]??=lineW[b-1]??[0,0];
  muscles[p.id]={name:p.name,role:name??null,jobs,span,arm:+arm.toFixed(5),length:+L.toFixed(5),mid:full.map(r4),follow:lineW.map(v=>v.map(x=>+x.toFixed(3))),...(own?{own:true}:{}),...(!name&&pts.every(q=>down(q)<.02)?{shoulder:true}:{})};
 }

 // ---------- vessels, and the lines the blood follows ----------
 const vessel=async(system,want)=>{const out=[];for(const p of of(system,p=>(near(p)||/right axillary/i.test(p.name))&&want(p))){const g=await simplify(weld(read(p)),p.name.match(/cephalic|basilic/)?.3:.6,.02),pts=points(g);if(pts.length)out.push({...g,w:Float32Array.from(pts.flatMap(q=>[bend(q,.045),twist(q),0,0]))});}return fused(out);};
 groups.arteries=await vessel('arterial',()=>true);groups.veins=await vessel('venous',()=>true);
 const line=names=>{
  const out=[];for(const n of names){const pts=points(read(byName(n))),a=lowest(pts),b=highest(pts),N=30,bin=Array.from({length:N},()=>[]);for(const p of pts)bin[Math.min(N-1,Math.floor((b-p[1])/(b-a)*N))].push(p);for(const l of bin)if(l.length>2)out.push(mean(l,()=>true));}
  return out.sort((a,b)=>b[1]-a[1]).filter((p,i,l)=>!i||len(sub(p,l[i-1]))>.004).map(p=>[...r4(p),+bend(p,.045).toFixed(4),+twist(p).toFixed(4)]);};
 const flows=[{kind:'artery',line:line(['Right brachial artery','Right radial artery'])},{kind:'artery',line:line(['Right brachial artery','Right ulnar artery'])},{kind:'vein',line:line(['Right cephalic vein'])},{kind:'vein',line:line(['Right basilic vein'])}];
 return {groups,extra:{joint,muscles,flows}};
}
