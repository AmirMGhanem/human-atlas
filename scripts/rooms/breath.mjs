// The chest for the Move section: breathing in lifts and widens the ribs and flattens the diaphragm.
// All parts share one smooth way of moving, so ribs, breastbone and the muscles between them stay together.
import {add,fuse,mean,muscle,open,points,smooth,soft,stiff} from './body.mjs';
import {r4} from './lib.mjs';

const UP=0,FRONT=1,RIGHT=2,LEFT=3,DOME=4;
export async function buildBreath(){
 const b=open(),joints=[{id:'up',pivot:[0,1.25,0],axis:[0,1,0]},{id:'front',pivot:[0,1.25,0],axis:[0,0,1]},{id:'right',pivot:[0,1.25,0],axis:[-1,0,0]},{id:'left',pivot:[0,1.25,0],axis:[1,0,0]},{id:'dome',pivot:[0,1.25,0],axis:[0,-1,0]}];
 const groups={},skip=new Set(),kinds={body:'far',spine:'dim',rightLung:'flesh',leftLung:'flesh'};
 // A rib is held at the spine: the further round to the front, the more it rises. The sides move out most in the lower chest.
 const field=p=>{const f=smooth(-.085,.075,p[2]),side=smooth(.02,.12,Math.abs(p[0])),deep=smooth(1.44,1.22,p[1]);return [.12*side+f*.88,f*(.45+.55*deep),side*(.35+.65*deep)];};
 const grow=(p,dome=0)=>{const [u,f,w]=field(p),s=p[0]<0?RIGHT:LEFT;return [[UP,FRONT,s,DOME],[u,f,w,dome]];};
 const cage=[],spine=[];
 for(const p of b.parts.filter(p=>p.system==='skeletal'&&/ rib$|sternum|Manubrium|Xiphoid|costal cartilage$/i.test(p.name))){skip.add(p.id);const g=await b.fine(p.id,{max:1500,rounded:0}),s=soft(g,q=>grow(q));if(/cartilage/.test(p.name))(groups.cart??=[]).push(s);else cage.push(s);}
 groups.ribs=fuse(cage);if(groups.cart){groups.cart=fuse(groups.cart);kinds.cart='dim';}
 for(const p of b.parts.filter(p=>p.system==='skeletal'&&/(thoracic|lumbar) vertebra$/.test(p.name)&&!/disk/i.test(p.name))){skip.add(p.id);spine.push(stiff(await b.light(p.id,420),[]));}groups.spine=fuse(spine);
 groups.body=await b.behind(skip,(c,p)=>c[1]>.85&&!/disk/i.test(p.name),70);
 const dia=await b.fine('FJ3131'),D=points(dia),top=Math.max(...D.map(p=>p[1])),muscles={};
 const edge=p=>{const r=Math.hypot(p[0]/.115,(p[2]-.01)/.085);return smooth(1.0,.45,r)*smooth(top-.1,top-.03,p[1]);};
 const put=(id,g,role,dome)=>{const S=points(g).map(p=>grow(p,dome?edge(p):0)),m=muscle(joints,g,{name:b.part(id).name,role,on:[UP,FRONT,RIGHT,DOME],direct:true,along:p=>-p[1],flags:{sheet:true},share:()=>[0,1,2,3].map(k=>S.map(s=>s[1][k]))});S.forEach((s,i)=>s[0].forEach((v,k)=>{m.geo.j[i*4+k]=v;}));groups[id]=m.geo;muscles[id]=m.info;};
 put('FJ3131',dia,'diaphragm',true);
 for(const id of ['FJ1451','FJ1451M'])put(id,await b.fine(id,{max:7000,rounded:0}),'intercostals',false);
 // The lungs follow: the ribs at the sides, the diaphragm below.
 for(const [k,re] of [['rightLung',/lobe of right lung$/i],['leftLung',/lobe of left lung$/i]]){const list=b.parts.filter(p=>re.test(p.name));if(!list.length){delete kinds[k];continue;}const out=[];for(const p of list){skip.add(p.id);out.push(soft(await b.light(p.id,2200),q=>grow(q,smooth(1.36,1.2,q[1])*edge([q[0],top,q[2]]))));}groups[k]=fuse(out);}
 const st=b.pts('Body of sternum'),z=Math.max(...st.map(p=>p[2])),at=add(mean(st,p=>p[2]>z-.012),[0,0,1],.004),[on,share]=grow(at);
 return {groups,extra:{joints,muscles,flows:[],grips:{chest:{on,share,at:r4(at),from:r4(add(at,[0,.06,-.05]))}},kinds}};
}
