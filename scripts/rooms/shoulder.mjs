// The right shoulder for the Move section: the arm lifts to the side, and the shoulder blade and collarbone turn with it.
import {across,add,ball,fuse,mean,muscle,nearest,norm,open,points,skin,smooth,stiff,sub} from './body.mjs';
import {r4} from './lib.mjs';

const GH=0,SCAP=1,CLAV=2,ON=[GH,SCAP,CLAV];
const DELTOID={FJ1467:'scapula',FJ1513:'scapula',FJ1468:'clavicle'};
export async function buildShoulder(){
 const b=open(),hum=b.pts('Right humerus'),scap=b.surface('Right scapula'),clav=b.surface('Right clavicle'),arm=b.surface('Right humerus');
 // The ball of the upper arm bone: the points nearest to the socket.
 const head=hum.filter(p=>scap(p,.05).d<.007),{c:socket}=ball(head),collar=b.pts('Right clavicle'),bladePts=b.pts('Right scapula');
 const cs=b.surface('Manubrium'),sc=mean([...collar].sort((p,q)=>cs(p).d-cs(q).d).slice(0,25)),ac=mean([...collar].sort((p,q)=>scap(p).d-scap(q).d).slice(0,25));
 // Out to the side and a little forward, the way the shoulder blade faces.
 const axis=norm([-.32,0,-.95]),joints=[{id:'gh',pivot:r4(socket),axis},{id:'scap',pivot:r4(ac),axis:norm([-.5,0,-.87])},{id:'clav',pivot:r4(sc),axis:norm([.1,0,-1])}];
 const groups={},skip=new Set(),stay=async(n,l)=>{const p=b.part(n);skip.add(p.id);return stiff(await b.fine(p.id,{max:4200}),l);};
 groups.scapula=await stay('Right scapula',[SCAP,CLAV]);groups.clavicle=await stay('Right clavicle',[CLAV]);groups.humerus=await stay('Right humerus',ON);
 const fore=b.parts.filter(p=>p.system==='skeletal'&&/^Right /.test(p.name)&&b.centre(p)[0]<-.19&&b.centre(p)[1]>.7&&b.centre(p)[1]<1.2),hand=[];
 for(const p of fore){skip.add(p.id);hand.push(stiff(await b.light(p.id,/radius|ulna/.test(p.name)?900:130),ON));}groups.forearm=fuse(hand);
 const isCage=p=>p.system==='skeletal'&&(/ rib$|sternum|Manubrium|vertebra$|costal cartilage$/i.test(p.name))&&b.centre(p)[1]>1.05,cage=[];
 for(const p of b.parts.filter(isCage)){skip.add(p.id);cage.push(stiff(await b.light(p.id,420),[]));}groups.cage=fuse(cage);
 groups.body=await b.behind(skip,c=>c[1]>.95,80);
 // Where the broad muscles of the trunk begin.
 const trunk=nearest(b.parts.filter(p=>isCage(p)||/^Occipital bone$/i.test(p.name)).flatMap(p=>skin(b.read(p),.005)));
 const girdle=nearest([...skin(b.read('Right scapula')),...skin(b.read('Right clavicle'))]);
 const muscles={},put=(id,g,o)=>{const m=muscle(joints,g,{name:b.part(id).name,on:ON,direct:true,along:p=>-p[0],...o});groups[id]=m.geo;muscles[id]=m.info;};
 const fill=(v,n)=>new Array(n).fill(v);
 for(const [id,from] of Object.entries(DELTOID)){const g=await b.fine(id),w=across(g,from==='scapula'?scap:clav,arm),s=from==='scapula'?fill(1,w.length):w;put(id,g,{role:'deltoid',along:p=>-p[1],share:()=>[w,s,fill(1,w.length)]});}
 {const g=await b.fine('FJ1506'),w=across(g,scap,arm);put('FJ1506',g,{role:'supraspinatus',share:()=>[w,fill(1,w.length),fill(1,w.length)]});}
 // It lies between the ribs and the blade, so nearness to both says little: it follows by how close it is to the blade's inner edge.
 {const g=await b.fine('FJ1459'),edge=nearest(bladePts.filter(p=>!bladePts.some(q=>Math.abs(q[1]-p[1])<.006&&q[0]>p[0]+.006))),w=points(g).map(p=>1-smooth(.012,.11,edge(p).d));put('FJ1459',g,{role:'serratusAnterior',along:p=>-p[2],share:()=>[fill(0,w.length),w,w]});}
 for(const id of ['FJ1520','FJ1521','FJ1554']){const g=await b.fine(id),w=across(g,trunk,girdle);put(id,g,{role:'trapezius',share:()=>[fill(0,w.length),id==='FJ1521'?w.map(v=>v*.6):w,w]});}
 const other=async(id,role,from,to,shares)=>{const g=await b.light(id,1500),w=across(g,from,to);put(id,g,{role,share:()=>shares(w,fill(1,w.length),fill(0,w.length))});};
 for(const [id,role] of [['FJ1507','teresMajor'],['FJ1500','infraspinatus'],['FJ1508','teresMinor'],['FJ1504','subscapularis'],['FJ1488','coracobrachialis']])await other(id,role,scap,arm,(w,o)=>[w,o,o]);
 const elbow=mean(hum,p=>p[1]<Math.min(...hum.map(q=>q[1]))+.02),w3=[1,1,1,0],on=[...ON,0];
 return {groups,extra:{joints,muscles,flows:[],grips:{arm:{on,share:w3,at:r4(elbow),from:r4(socket)}},kinds:{body:'far',cage:'dim'}}};
}
