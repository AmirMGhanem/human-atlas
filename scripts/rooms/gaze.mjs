// Both eyes with their muscles for the Move section: they look to the side, and up and down.
import {add,ball,dot,fuse,len,mirror,muscle,norm,open,smooth,stiff,sub} from './body.mjs';
import {r4,withNormals} from './lib.mjs';

const SIDES={R:{sclera:'Right sclera',lens:'Right lens',cornea:'FJ1289',nerve:'Right optic nerve',mus:{lat:'FJ1355',med:'FJ1359',sup:'FJ1374',inf:'FJ1346',obs:'FJ1373',obi:'FJ1345'}},
 L:{sclera:'Left sclera',lens:'Left lens',cornea:'FJ1289',nerve:'Left optic nerve',mus:{lat:'FJ1304',med:'FJ1308',sup:'FJ1323',inf:'FJ1295',obs:'FJ1322',obi:'FJ1294'}}};
/** A thin ray in front of the eye: where it looks. */
function ray(from,to,r0,r1,n=14){const pos=[],idx=[],d=norm(sub(to,from)),u=norm([d[2],0,-d[0]]),v=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];for(let k=0;k<2;k++)for(let i=0;i<n;i++){const a=i/n*2*Math.PI,r=k?r1:r0,c=k?to:from;pos.push(...add(add(c,u,Math.cos(a)*r),v,Math.sin(a)*r));}for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,j,n+i,j,n+j,n+i);}return withNormals(Float32Array.from(pos),Uint32Array.from(idx));}
export async function buildGaze(){
 const b=open(),joints=[],groups={},muscles={},kinds={body:'far'},grips={};
 for(const [side,s] of Object.entries(SIDES)){
  const Y=joints.length,P=Y+1,{c,r}=ball(b.pts(s.sclera).filter(p=>p[2]<.056)),low=side==='L'?'left':'right';
  joints.push({id:'yaw'+side,pivot:r4(c),axis:[0,1,0]},{id:'pitch'+side,pivot:r4(c),axis:[1,0,0]});
  const on=[P,Y],put=(id,g,kind)=>{groups[id]=stiff(g,on);kinds[id]=kind;},flip=side==='R'?mirror:g=>g;
  put(low+'Sclera',await b.fine(s.sclera,{rounded:9e9,max:9e9}),'white');put(low+'Iris',flip(await b.fine('Left iris',{rounded:9e9,max:9e9})),'iris');put(low+'Cornea',flip(await b.fine('Left cornea')),'glass');
  const front=[c[0],c[1],c[2]+r+.003];put(low+'Ray',ray(front,[c[0],c[1],c[2]+r+.034],.0011,.0052),'glass');
  // The nerve is held at the back of the eye and gives way a little.
  {const g=await b.fine(s.nerve),back=c[2]-r;groups[low+'Nerve']=bend(g,on,p=>smooth(back-.018,back+.002,p[2]));kinds[low+'Nerve']='cord';}
  for(const [k,id] of Object.entries(s.mus)){
   const g=await b.fine(id),straight=!k.startsWith('ob');
   // From its beginning at the back a straight muscle runs free, then lies on the ball and turns with it.
   const w=pts=>pts.map(p=>straight?smooth(c[2]-r*1.05,c[2]+r*.1,p[2]):k==='obs'?smooth(r*1.45,r*1.08,len(sub(p,c)))*(p[2]<c[2]+r*.75?1:0):smooth(r*1.4,r*1.08,len(sub(p,c)))*smooth(c[0]+(side==='R'?.008:-.008),c[0]+(side==='R'?-.004:.004),p[0]));
   const L={lat:side==='R'?[0,-r]:[0,r],med:side==='R'?[0,r]:[0,-r],sup:[-r,0],inf:[r,0],obs:[0,0],obi:[0,0]}[k];
   const m=muscle(joints,g,{name:b.part(id).name,role:k+side,on,levers:L,along:straight?p=>p[2]:p=>(side==='R'?-1:1)*p[0],share:pts=>{const v=w(pts);return [v,v];}});groups[id]=m.geo;muscles[id]=m.info;
  }
  if(side==='R'||side==='L')grips['look'+side]={on:[P,Y,0,0],share:[1,1,0,0],at:r4([c[0],c[1],c[2]+r+.036]),from:r4(c)};
 }
 grips.look=grips.lookR;
 const skip=new Set();groups.body=await b.behind(skip,(c,p)=>c[1]>1.5&&!/vertebra|cartilage/i.test(p.name),900);
 return {groups,extra:{joints,muscles,flows:[],grips,kinds}};
}
const bend=(g,on,f)=>{const s=stiff(g,on),n=g.pos.length/3,w=new Float32Array(n*4);for(let i=0;i<n;i++)w[i*4]=w[i*4+1]=f([g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]]);return {...s,w};};
void dot;
