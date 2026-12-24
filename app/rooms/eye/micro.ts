import * as T from 'three';
import {seeded, std, tagged, tube, type MicroWorld} from '../stage';

// The eye's two microscopic levels: a block of retina, and the light-sensing cells. Original and schematic: real retina
// is far more crowded, and its layers thinner.

const LIGHT='#ffd27a',SIGNAL='#7fe3ff';
const CONE=['#e2574c','#5fb86a','#5a86e8'];

/** Retina seen from the side. Light arrives from above and must cross every layer to reach the rods and cones at the
 *  bottom; the signal then climbs back up and leaves along the nerve fibres. */
export function buildLayers():MicroWorld{
 const rnd=seeded(31),group=new T.Group(),W=1.7,D=.72;
 const add=(g:T.BufferGeometry,m:T.Material,id:string,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.userData.id=id;group.add(o);return o;};
 // Pigment cells and the choroid's blood vessels under everything.
 const pig=std('#4a2a1c',{roughness:.6}),hex=new T.CylinderGeometry(.088,.088,.075,6);
 for(let i=0;i<11;i++)for(let j=0;j<5;j++)add(hex,pig,'pigment',(i-5)*.156+(j%2)*.078,-.79,(j-2)*.135);
 const cho=std('#7c2a22',{roughness:.6});add(new T.BoxGeometry(W+.06,.09,D+.04),cho,'choroid',0,-.885);
 for(const z of [-.2,.05,.27])add(tube([[-.87,-.9,z],[-.3,-.88,z+.05],[.3,-.91,z-.04],[.87,-.89,z]],.042),std('#d8402f',{roughness:.35}),'choroid');
 // Rods and cones: rods outnumber cones.
 const rodM=std('#c9b6dd',{roughness:.35}),rodS=std('#a996c9'),coneM=CONE.map(c=>std(c,{roughness:.35}));
 const rod=new T.CapsuleGeometry(.021,.27,4,10),cone=new T.CylinderGeometry(.016,.044,.2,14),body=new T.SphereGeometry(.036,14,10),stalk=new T.CylinderGeometry(.009,.009,.2,6);
 const receptors:T.Vector3[]=[];let n=0;
 for(let j=0;j<5;j++)for(let i=0;i<17;i++){
  const x=(i-8)*.099+(j%2)*.04,z=(j-2)*.145+(rnd()-.5)*.02,c=(i+j*2)%4===1,m=c?coneM[(n++*7+j)%3]:rodM,id=c?'cones':'rods';
  add(c?cone:rod,m,id,x,c?-.6:-.585,z);add(body,c?m:rodS,id,x,-.36+(rnd()-.5)*.07,z);add(stalk,c?m:rodS,id,x,-.27,z);receptors.push(new T.Vector3(x,-.45,z));
 }
 // Bipolar cells hand the signal on; horizontal and amacrine cells link sideways.
 const bi=std('#e8a24a',{roughness:.4}),bip:T.Vector3[]=[];
 for(let j=0;j<4;j++)for(let i=0;i<9;i++){const x=(i-4)*.185+(j%2)*.07,z=(j-1.5)*.17,y=.02+(rnd()-.5)*.08;bip.push(new T.Vector3(x,y,z));
  add(new T.SphereGeometry(.043,16,12),bi,'bipolar',x,y,z);add(tube([[x,y-.03,z],[x+.01,-.1,z],[x-.03,-.17,z+.02]],.008,14,6),bi,'bipolar');add(tube([[x,y+.03,z],[x-.01,.17,z],[x+.02,.26,z]],.008,14,6),bi,'bipolar');
  add(tube([[x,-.1,z],[x+.05,-.17,z-.02]],.006,8,6),bi,'bipolar');}
 const hz=std('#6fae9a');for(const [x,z] of [[-.5,.2],[.05,.27],[.55,.2]]){add(new T.SphereGeometry(.036,14,10),hz,'connectors',x,-.115,z);for(const s of [-1,1])add(tube([[x,-.115,z],[x+s*.12,-.13,z],[x+s*.24,-.16,z-.01]],.008,14,6),hz,'connectors');}
 for(const [x,z] of [[-.3,.27],[.32,.27],[.75,.2]]){add(new T.SphereGeometry(.036,14,10),hz,'connectors',x,.145,z);for(const s of [-1,0,1])add(tube([[x,.145,z],[x+s*.07,.21,z],[x+s*.16,.255,z]],.007,12,6),hz,'connectors');}
 // Ganglion cells, and their fibres running along the top to the optic nerve.
 const ga=std('#8fa6e8',{roughness:.35}),gan:T.Vector3[]=[];
 for(const [x,z] of [[-.66,.12],[-.25,-.12],[-.1,.22],[.22,.02],[.5,.24],[.68,-.1]]){gan.push(new T.Vector3(x,.42,z));
  add(new T.SphereGeometry(.075,20,14),ga,'ganglion',x,.42,z);for(let k=0;k<5;k++){const a=k/5*6.28;add(tube([[x,.38,z],[x+Math.cos(a)*.07,.32,z+Math.sin(a)*.05],[x+Math.cos(a)*.14,.265,z+Math.sin(a)*.08]],.009,12,6),ga,'ganglion');}
  add(tube([[x,.47,z],[x+.05,.545,z],[x+.2,.575,z],[.87,.575,z]],.013,24,8),ga,'ganglion');}
 // Moving dots: light going down, signals going up.
 const mk=(c:string,r:number,count:number)=>Array.from({length:count},()=>{const m=new T.Mesh(new T.SphereGeometry(r,10,8),new T.MeshBasicMaterial({color:c,transparent:true}));m.renderOrder=5;group.add(m);return m;});
 const photons=mk(LIGHT,.016,26),sig=mk(SIGNAL,.02,18),pick=photons.map(()=>[rnd(),rnd()]);
 const p=new T.Vector3();
 return {group,box:new T.Box3(new T.Vector3(-W/2,-.94,-D/2),new T.Vector3(W/2,.66,D/2)),yaw:.32,pitch:.13,margin:1.0,...tagged(group),
  update(f){
   const t=f.reduced?.35:f.t;
   photons.forEach((m,i)=>{const r=receptors[Math.floor(pick[i][0]*receptors.length)],s=(t*.42+pick[i][1])%1;m.visible=f.step===null||f.step<6;m.position.set(r.x,1-s*1.62,r.z+.02);(m.material as T.MeshBasicMaterial).opacity=Math.min(1,s*6)*(1-Math.max(0,s-.94)*16);});
   sig.forEach((m,i)=>{
    const s=(t*.3+i/18)%1,r=receptors[(i*29)%receptors.length],b=bip[(i*7)%bip.length],g=gan[i%gan.length];m.visible=f.step===null||f.step>=5;
    if(s<.25)p.copy(r).lerp(b,s/.25);else if(s<.5)p.copy(b).lerp(g,(s-.25)/.25);else p.set(g.x+(.87-g.x)*(s-.5)*2,.5+.075*Math.min(1,(s-.5)*8),g.z);m.position.copy(p);});
  }};
}

/** One cone between two rods, close enough to see the stacks of discs that catch light. */
export function buildReceptors():MicroWorld{
 const group=new T.Group();
 const add=(g:T.BufferGeometry,m:T.Material,id:string,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.userData.id=id;group.add(o);return o;};
 const skin=(c:string)=>std(c,{transparent:true,opacity:.26,roughness:.15,depthWrite:false});
 const lit:{m:T.MeshStandardMaterial;x:number}[]=[];
 const cell=(x:number,z:number,cone:boolean,color:string)=>{
  const id=cone?'cones':'rods',N=cone?17:27,top=-.02,len=cone?.5:.74,rad=(k:number)=>cone?.155-.095*k:.095,dm=std(color,{roughness:.3});lit.push({m:dm,x});
  for(let i=0;i<N;i++){const k=i/(N-1);add(new T.CylinderGeometry(rad(k),rad(k),len/N*.56,30),dm,'discs',x,top-k*len,z);}
  const shell=add(cone?new T.CylinderGeometry(.18,.075,len+.08,36,1,true):new T.CylinderGeometry(.112,.112,len+.06,32,1,true),skin(color),id,x,top-len/2,z);shell.renderOrder=3;
  if(!cone){const e=add(new T.SphereGeometry(.112,24,12,0,6.3,Math.PI/2,Math.PI/2),skin(color),id,x,top-len-.03,z);e.renderOrder=3;}
  // Neck, engine room full of mitochondria, nucleus, and the foot that passes the message on.
  add(new T.CylinderGeometry(.035,.035,.09,14),std('#d9cbe6'),id,x,.055,z);
  const inner=add(new T.CapsuleGeometry(cone?.16:.112,.2,8,28),skin('#d6c7ea'),id,x,.25,z);inner.renderOrder=3;
  const mito=std('#ef8f5a',{roughness:.35});for(let i=0;i<8;i++){const a=i*2.4,r=cone?.085:.055,o=add(new T.CapsuleGeometry(.022,.07,4,10),mito,'mitochondria',x+Math.cos(a)*r,.17+i*.023,z+Math.sin(a)*r);o.rotation.z=.3*Math.sin(i*3);}
  add(new T.SphereGeometry(cone?.115:.095,24,18),std('#7a5fb0',{roughness:.35}),id,x,.5,z);
  add(new T.CylinderGeometry(.026,.026,.26,12),std('#d9cbe6'),id,x,.7,z);
  add(new T.SphereGeometry(cone?.1:.07,22,14).scale(1.15,.6,1.15),std('#d9cbe6'),'synapse',x,.84,z);
  // Messenger bubbles waiting at the foot.
  const ves=std('#ffd9a0',{roughness:.3});for(let i=0;i<7;i++){const a=i*.9;add(new T.SphereGeometry(.013,8,6),ves,'synapse',x+Math.cos(a)*.055,.87,z+Math.sin(a)*.055);}
 };
 cell(-.42,-.04,false,'#a88fd0');cell(0,.05,true,'#e2574c');cell(.42,-.04,false,'#a88fd0');
 const cells:[number,number][]=[[-.42,-.04],[0,.05],[.42,-.04]];
 const photons=Array.from({length:9},(_,i)=>{const m=new T.Mesh(new T.SphereGeometry(.02,12,10),new T.MeshBasicMaterial({color:LIGHT,transparent:true}));m.userData.k=i;m.renderOrder=6;group.add(m);return m;});
 const glow=new T.Color(LIGHT);
 const base=tagged(group);let focus:string|null=null;
 return {group,box:new T.Box3(new T.Vector3(-.6,-.86,-.2),new T.Vector3(.6,.92,.25)),yaw:.24,pitch:.08,margin:1.02,...base,
  focus(id){focus=id;base.focus(id);},
  update(f){
   const t=f.reduced?.5:f.t;
   photons.forEach((m,i)=>{const s=(t*.4+i/9)%1,c=cells[i%3],end=-.08-((i*37)%10)/10*.45;m.position.set(c[0],1.25+(end-1.25)*Math.min(1,s*1.25),c[1]+.02);(m.material as T.MeshBasicMaterial).opacity=s<.8?Math.min(1,s*8):Math.max(0,1-(s-.8)*6);});
   // Discs brighten as light lands.
   if(focus!=='discs')lit.forEach((l,i)=>{const s=(t*.4*3+(3-i)/3)%1;l.m.emissive.copy(glow);l.m.emissiveIntensity=.42*Math.exp(-s*3.2);});
  }};
}
