// The head and neck for the Move section: the head turns around the peg of the second neck bone, and nods.
import {across,add,clamp,fuse,mean,mirror,muscle,nearest,open,skin,smooth,soft,stiff} from './body.mjs';
import {r4} from './lib.mjs';

const NOD0=0,TURN=1,NOD1=2,NOD2=3,ON=[NOD0,TURN,NOD1,NOD2];
const NECK=['Atlas','Axis','Third cervical vertebra','Fourth cervical vertebra','Fifth cervical vertebra','Sixth cervical vertebra','Seventh cervical vertebra'];
/** How far each neck bone follows the turn and the two lower nods, from the first to the seventh. */
const FOLLOW=[[1,1,1],[.5,1,1],[.42,1,1],[.33,.5,1],[.24,.15,1],[.15,0,.75],[.06,0,.25]];
export async function buildNeck(){
 const b=open(),of=n=>b.pts(n),body=n=>{const p=of(n),z=Math.max(...p.map(q=>q[2]));return mean(p,q=>q[2]>z-.012);};
 const atlas=of('Atlas'),axis=of('Axis'),dens=mean(axis,p=>p[1]>Math.max(...axis.map(q=>q[1]))-.012),X=[1,0,0],mid=p=>[0,p[1],p[2]];
 const joints=[{id:'nod0',pivot:r4([0,Math.max(...atlas.map(p=>p[1]))-.002,mean(atlas)[2]]),axis:X},{id:'turn',pivot:r4(mid(dens)),axis:[0,1,0]},{id:'nod1',pivot:r4(mid(body(NECK[3]))),axis:X},{id:'nod2',pivot:r4(mid(body(NECK[5]))),axis:X}];
 const groups={},skip=new Set(),kinds={body:'far',trunk:'dim'};
 const isHead=p=>p.system==='skeletal'&&b.centre(p)[1]>1.49&&!/vertebra|^A[tx][li]|hyoid|cuneiform|cartilage|gingiva/i.test(p.name),head=[];
 for(const p of b.parts.filter(isHead)){skip.add(p.id);if(/disk/.test(p.name))continue;head.push(stiff(await b.light(p.id,/tooth/.test(p.name)?120:/nasal|Vomer|palatine|Ethmoid/i.test(p.name)?400:1700),ON));}
 groups.skull=fuse(head);
 const rows=NECK.map((n,i)=>({y:mean(of(n))[1],f:FOLLOW[i]})),at=y=>{if(y>=rows[0].y)return FOLLOW[0];for(let i=1;i<rows.length;i++)if(y>=rows[i].y){const k=(y-rows[i].y)/(rows[i-1].y-rows[i].y);return rows[i].f.map((v,j)=>v+(rows[i-1].f[j]-v)*k);}const k=clamp(1-(rows[6].y-y)/.03);return rows[6].f.map(v=>v*k);};
 const bones=[];for(const [i,n] of NECK.entries()){skip.add(b.part(n).id);bones.push(stiff(await b.fine(n),[TURN,NOD1,NOD2],FOLLOW[i]));}groups.neck=fuse(bones);
 const discs=[];for(const p of b.parts.filter(p=>/^Intervertebral disk of (axis|.* cervical vertebra)$/.test(p.name))){skip.add(p.id);const f=at(b.centre(p)[1]);discs.push(stiff(await b.light(p.id,300),[TURN,NOD1,NOD2],f));}groups.discs=fuse(discs);kinds.discs='band';
 const isTrunk=p=>p.system==='skeletal'&&/ rib$|sternum|Manubrium|thoracic vertebra$|clavicle$|scapula$|costal cartilage$/i.test(p.name)&&b.centre(p)[1]>1.24,trunk=[];
 for(const p of b.parts.filter(isTrunk)){skip.add(p.id);trunk.push(stiff(await b.light(p.id,360),[]));}groups.trunk=fuse(trunk);
 groups.body=await b.behind(skip,(c,p)=>c[1]>1&&!/disk/.test(p.name),70);
 const skull=nearest(b.parts.filter(p=>/^(Occipital bone|(Right|Left) temporal bone)$/.test(p.name)).flatMap(p=>skin(b.read(p)))),low=nearest(b.parts.filter(p=>isTrunk(p)).flatMap(p=>skin(b.read(p),.005)));
 const muscles={},put=(id,g,role,name)=>{
  // Between the chest and the skull a muscle gives way evenly.
  const w=across(g,low,skull),m=muscle(joints,g,{name,role,on:ON,direct:true,along:p=>p[1],share:()=>[w.map(v=>smooth(.55,1,v)),w,w.map(v=>smooth(0,.8,v)),w.map(v=>smooth(0,.55,v))]});groups[id]=m.geo;muscles[id]=m.info;};
 const scm=await b.fine('FJ1573');put('FJ1573',scm,'scmL','Left sternocleidomastoid');put('FJ1595',mirror(scm),'scmR','Right sternocleidomastoid');
 for(const [id,role] of [['FJ1545','splenius'],['FJ1538','semispinalis']]){const r=await b.fine(id,{max:3600}),l=await b.fine(id+'M',{max:3600});put(id,r,role==='splenius'?'spleniusR':role,b.part(id).name);put(id+'M',l,role==='splenius'?'spleniusL':role,b.part(id+'M').name);}
 const jaw=of('Mandible'),front=Math.max(...jaw.map(p=>p[2])),chin=mean(jaw,p=>p[2]>front-.006);
 return {groups,extra:{joints,muscles,flows:[],grips:{chin:{on:ON,share:[1,1,1,1],at:r4(add(chin,[0,0,1],.004)),from:r4(add(chin,[0,.03,-.06]))}},kinds}};
}
void soft;
