import * as T from 'three';
import {seeded, smooth, std, tagged, type MicroWorld} from '../stage';
import {brick, course, Crowd, glass, reach, redCell, skin} from './shapes';
import {WASTE, WATER} from './micro';

// Behind the Water tab: one collecting duct, opened at the front, with a capillary beside it and a flask below. How much
// you have drunk sets the hormone ADH; ADH opens water channels in the wall; the channels decide how much water goes back
// to the blood and how much is lost as urine. Schematic: the flask stands for a day's urine, not one duct's.

export interface Balance {/** 0–1: ADH in the blood. */ adh:number;/** Litres of urine a day at this pace, roughly. */ litres:number;/** 0 = pale, 1 = dark. */ dark:number}
/** drunk: 0 = very thirsty, .5 = about right, 1 = a great deal of water. */
export function balance(drunk:number):Balance{
 const adh=1-smooth(.02,.98,drunk);return {adh,litres:.5*Math.pow(16,drunk),dark:Math.pow(1-drunk,1.15)};
}
const PALE=new T.Color('#fbf3b0'),MID=new T.Color('#f3cf3f'),DARK=new T.Color('#c26a0c');
/** Colour of urine, shared by the 3D view and the readout. */
export const urine=(dark:number,out=new T.Color())=>dark<.5?out.copy(PALE).lerp(MID,dark*2):out.copy(MID).lerp(DARK,dark*2-1);

export function buildDuct():MicroWorld{
 const rnd=seeded(41),group=new T.Group(),X=-.2,R=.3,W=.15,TOP=1.0,END=-.4,D=Math.PI/180;
 const put=(g:T.BufferGeometry,m:T.Material,id:string,x=0,y=0,z=0,ry=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.y=ry;o.userData.id=id;group.add(o);return o;};
 // The wall: rings of cells, left open towards the viewer.
 const SIDES=10,STEP=.232,RM=R+W/2,cell=brick(2*Math.PI/SIDES*RM*.985,STEP*.985,W,RM,.03),wall=std('#e6b05a',{roughness:.45}),nucM=std('#8a5a9e',{roughness:.4}),nuc=new T.SphereGeometry(.052,14,10),holes:{a:number;y:number}[]=[];
 for(let r=0;r<6;r++)for(let k=0;k<SIDES;k++){const a=((k+.5*(r%2))/SIDES)*Math.PI*2,off=Math.abs(((a+Math.PI)%(Math.PI*2))-Math.PI);if(off<50*D)continue;
  const y=TOP-.12-r*STEP;put(cell,wall,'collecting',X,y,0,a);
  put(nuc,nucM,'collecting',X+Math.sin(a)*(R+W-.04),y,Math.cos(a)*(R+W-.04));
  for(const [da,dy] of [[-.2,.055],[.12,.06],[-.05,-.03],[.22,-.055],[-.24,-.07]])holes.push({a:a+da,y:y+dy});}
 put(skin(course([[X,TOP,0],[X,.3,0],[X,END,0]],.1),R+W+.004,{sides:40,a0:100*D,a1:260*D}),std('#a8683c',{roughness:.6,side:T.DoubleSide}),'membrane');
 // Water channels: rings that appear on the inner face of the wall when ADH asks for them.
 const ringM=std('#3f9df0',{roughness:.25,emissive:'#3f9df0',emissiveIntensity:.25}),rings=new Crowd(group,new T.TorusGeometry(.021,.0085,6,14),ringM,holes.length,'water-channels');
 // Fluid inside: its colour follows the slider and deepens on the way down.
 const uTop={value:new T.Color()},uEnd={value:new T.Color()},uT={value:0};
 const fluidM=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uTop,uEnd,uT,uFill:{value:1}},
  vertexShader:'uniform float uFill;varying vec3 vN,vV;varying float vY;void main(){vec3 p=position;p.xz*=uFill;vY=uv.y;vec4 m=modelViewMatrix*vec4(p,1.);vN=normalMatrix*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}',
  fragmentShader:'uniform vec3 uTop,uEnd;uniform float uT;varying vec3 vN,vV;varying float vY;void main(){float k=abs(dot(normalize(vN),normalize(vV)));vec3 c=mix(uEnd,uTop,vY);c*=.82+.22*k+.06*sin(vY*40.+uT*3.);gl_FragColor=vec4(c,mix(.62,.86,1.-k)*smoothstep(0.,.05,vY));\n#include <colorspace_fragment>\n}'});
 const fluid=put(new T.CylinderGeometry(R*.8,R*.72,TOP-END,40,8,true),fluidM,'urine',X,(TOP+END)/2,0);fluid.renderOrder=2;
 // The capillary on the right, with blood going up.
 const vein=course([[.72,1.32,-.1],[.54,.86,0],[.52,.3,.02],[.5,-.2,0],[.54,-.62,-.08],[.75,-1.2,-.2]],.04);
 const open=58*D;group.add(((m)=>{m.userData.id='capillaries';return m;})(new T.Mesh(skin(vein,.15,{sides:28,a0:open,a1:Math.PI*2-open}),std('#c9473a',{roughness:.42,side:T.DoubleSide}))));
 const front=put(skin(vein,.15,{sides:12,a0:-open,a1:open}),glass('#ffb3a2',.04,.5),'capillaries');front.renderOrder=4;
 const cells=new Crowd(group,redCell(.088),std('#d63a2c',{roughness:.32}),11,'red-cells');
 // The flask.
 const FY=-.86,flask=new T.LatheGeometry([[0,-.2],[.14,-.196],[.235,-.15],[.275,-.06],[.262,.03],[.2,.11],[.125,.165],[.105,.215],[.12,.26],[.15,.285]].map(a=>new T.Vector2(a[0],a[1])),44);
 put(flask,glass('#dff1f5',.07,.75,{side:T.DoubleSide,roughness:.08}),'urine',X,FY,0).renderOrder=6;
 const lm=std('#ffffff',{roughness:.2,transparent:true,opacity:.93}),liquidPts=[[0,-.188],[.135,-.184],[.224,-.142],[.262,-.058],[.25,.026],[.19,.102],[.118,.156]];
 const inside=(y:number)=>{for(let i=1;i<liquidPts.length;i++){const a=liquidPts[i-1],b=liquidPts[i];if(y<=b[1])return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]||1);}return .118;};
 // The liquid is one lathe whose rings are pulled down to the present level.
 const RINGS=14,SEG=40,lg=new T.BufferGeometry(),lp=new Float32Array((RINGS+1)*(SEG+1)*3),li:number[]=[];for(let r=0;r<RINGS;r++)for(let s=0;s<SEG;s++){const q=r*(SEG+1)+s;li.push(q,q+1,q+SEG+1,q+1,q+SEG+2,q+SEG+1);}lg.setAttribute('position',new T.BufferAttribute(lp,3));lg.setIndex(li);
 const liquid=put(lg,lm,'urine',X,FY,0);liquid.renderOrder=3;lm.side=T.DoubleSide;let level=-1;
 const fill=(top:number)=>{if(Math.abs(top-level)<.0004)return;level=top;for(let r=0;r<=RINGS;r++){const last=r===RINGS,y=last?top:-.188+(top+.188)*r/(RINGS-1),rad=last?0:inside(Math.min(y,top));for(let s=0;s<=SEG;s++){const a=s/SEG*Math.PI*2,i=(r*(SEG+1)+s)*3;lp[i]=Math.sin(a)*rad;lp[i+1]=y;lp[i+2]=Math.cos(a)*rad;}}lg.getAttribute('position').needsUpdate=true;lg.computeVertexNormals();lg.computeBoundingSphere();};
 // Travellers: water, ADH, waste, and the drops that fall.
 const N=64,water=new Crowd(group,new T.SphereGeometry(.026,12,10),std(WATER,{emissive:WATER,emissiveIntensity:.5,roughness:.25}),N,'water'),waste=new Crowd(group,new T.IcosahedronGeometry(.024,1),std(WASTE,{emissive:WASTE,emissiveIntensity:.35,roughness:.35}),12,'waste');
 const adhM=std('#c07bff',{emissive:'#c07bff',emissiveIntensity:.45,roughness:.3}),hormone=new Crowd(group,new T.TorusKnotGeometry(.017,.0085,36,6,2,3),adhM,16,'adh'),dm=std('#ffffff',{roughness:.2}),drops=new Crowd(group,new T.SphereGeometry(.03,14,10).scale(.8,1.15,.8),dm,5,'urine');
 const s=Array.from({length:N},(_,i)=>({u:rnd(),rank:((i*0.618)%1),y:.86-rnd()*1.1,x:(rnd()-.5)*.3,z:.1+rnd()*.12})),p=new T.Vector3(),col=new T.Color(),top=new T.Color();
 let adh=.5,dark=.45,litres=2,clock=0;
 const base=tagged(group);
 return {group,box:new T.Box3(new T.Vector3(-.68,-1.08,-.2),new T.Vector3(.68,1.0,.2)),yaw:.12,pitch:.1,margin:.92,
  pick:reach(group,{capillaries:['red-cells','adh','water'],urine:['water','water-channels','waste']}),focus(id){base.focus(id);if(id!=='water-channels'){ringM.emissive.set('#3f9df0');ringM.emissiveIntensity=.25;}},
  update(f){
   const b=balance(f.control.drunk??.5),e=f.reduced?1:1-Math.exp(-f.dt*3.2);adh+=(b.adh-adh)*e;dark+=(b.dark-dark)*e;litres+=(b.litres-litres)*e;
   if(!f.reduced)clock+=f.dt;const t=f.reduced?2.4:clock;uT.value=t;
   urine(dark,col);uEnd.value.copy(col);top.copy(PALE).lerp(MID,.15);uTop.value.copy(top).lerp(col,.15);lm.color.copy(col);dm.color.copy(col);
   fluidM.uniforms.uFill.value=.62+.38*Math.sqrt(litres/8);
   fill(-.15+.27*Math.pow(litres/8,.62));
   holes.forEach((h,i)=>{const on=smooth(0,.18,adh-((i*.618)%1)*.82-.03);p.set(X+Math.sin(h.a)*(R-.004),h.y,Math.cos(h.a)*(R-.004));rings.put(i,p,on,0,h.a,0);});rings.done();
   // Drops go down with the stream; those that find an open channel cross the wall and join the blood.
   for(let i=0;i<N;i++){const w=s[i],back=w.rank<adh*.92,q=(t*.13+w.u)%1,fallen=TOP-.02-q*(TOP-END)*1.02;
    if(!back){p.set(X+w.x*(.6+.4*Math.sqrt(litres/8)),fallen,w.z);water.put(i,p,Math.min(1,q*10,(1-q)*8));continue;}
    const turn=(TOP-w.y)/(TOP-END)*.62;
    if(q<turn)p.set(X+w.x,TOP-.02-(TOP-.02-w.y)*q/turn,w.z);
    else{const k=(q-turn)/(1-turn),c=Math.min(1,k/.55);p.set(X+w.x+(.52-X-w.x)*smooth(0,1,c),w.y+.03*Math.sin(c*Math.PI)+Math.max(0,k-.55)*.9,w.z+(.2-w.z)*Math.sin(c*Math.PI)*.9+(.1-w.z)*c*.6);}
    water.put(i,p,Math.min(1,q*10,(1-q)*8));}
   water.done();
   for(let i=0;i<12;i++){const q=(t*.1+i/12)%1;p.set(X+.17*Math.sin(i*2.4),TOP-.02-q*(TOP-END),.1+.09*Math.cos(i*1.7));waste.put(i,p,Math.min(1,q*10,(1-q)*8),t*.4+i,i,0);}waste.done();
   for(let i=0;i<11;i++){const u=1-(t*.06+i/11)%1,x=u*(vein.p.length-1),j=Math.min(vein.p.length-2,Math.floor(x));p.copy(vein.p[j]).lerp(vein.p[j+1],x-j);p.x+=.03*Math.sin(i*2.6);cells.put(i,p,1,1.2+.5*Math.sin(i*2+t*.5),i,.5*Math.sin(i*1.3+t*.3));}cells.done();
   for(let i=0;i<16;i++){const q=(t*.09+i/16)%1,on=smooth(0,.12,adh-(i%8)/8*.9-.02),y=.8-((i*5)%16)/16*1.05,a=Math.min(1,q*1.5);p.set(.5-(.5-X-R-W+.03)*smooth(.15,1,a),y-.12*(1-a),.17);hormone.put(i,p,on*Math.min(1,q*9,(1-q)*7),t*.7+i,t*.5,i);}hormone.done();
   const rate=.45+.8*litres/8;for(let i=0;i<5;i++){const q=(t*rate+i/5)%1,y=END-.02-(q*q)*(END-FY-level-.02);p.set(X,y,0);drops.put(i,p,(i/5<.25+litres/7?1:0)*Math.min(1,q*7)*(.75+.3*litres/8));}drops.done();
  }};
}
