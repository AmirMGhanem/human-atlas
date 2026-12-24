import * as T from 'three';
import {seeded, smooth, std, tagged, type MicroWorld} from '../stage';
import {blob, brick, course, Crowd, glass, limb, lip, melt, reach, redCell, skin, type Course} from './shapes';

// The kidney's microscopic levels: one nephron, its filter, and the wall of its first tubule. Original and schematic:
// a real nephron is far longer and more tangled, and has many neighbours.

export const WATER='#5fb8ff',SALT='#eef6f2',SUGAR='#ffb347',WASTE='#d9a11c',BLOOD='#d8402f',VEIN='#5272c4',PROTEIN='#c79bff';
const TAU=Math.PI*2;
const adder=(group:T.Group)=>(g:T.BufferGeometry,m:T.Material,id:string,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.userData.id=id;group.add(o);return o;};
/** A point part-way along a course (u = 0–1), without making new objects. */
const along=(c:Course,u:number,out:T.Vector3)=>{const x=Math.min(1,Math.max(0,u))*(c.p.length-1),i=Math.min(c.p.length-2,Math.floor(x));return out.copy(c.p[i]).lerp(c.p[i+1],x-i);};

/** One nephron, laid out flat: the filter at the top, the long loop dipping into the salty depth, the collecting duct on the right. */
export function buildNephron():MicroWorld{
 const rnd=seeded(77),group=new T.Group(),add=adder(group),G=new T.Vector3(-.2,.66,0);
 // The tubule is a single course; the segments are stretches of it.
 const pts:number[][]=[[-.31,.47,.02],[-.38,.385,.05]];
 for(let i=0;i<=19;i++){const a=i*1.02+.4,k=i/19;pts.push([-.5+Math.cos(a)*(.165+.02*Math.sin(i*2.3)),.35-k*.42+.03*Math.sin(i*1.7),Math.sin(a)*.13]);}
 const coilEnd=pts.length;pts.push([-.45,-.17,0],[-.445,-.32,0],[-.44,-.5,0],[-.43,-.7,0],[-.4,-.87,0]);
 const bend=pts.length;pts.push([-.29,-.955,0],[-.18,-.87,0],[-.15,-.7,0]);
 const thick=pts.length;pts.push([-.14,-.5,0],[-.13,-.25,0],[-.115,0,.02],[-.07,.25,.06],[.02,.46,.09],[.062,.6,.1]);
 const pole=pts.length;pts.push([.085,.74,.09]);
 for(let i=0;i<=13;i++){const a=i*1.08+2.3,k=i/13;pts.push([.22+k*.2+Math.cos(a)*.085,.66-k*.12+Math.sin(a)*.13,Math.sin(a*1.0+1.2)*.09]);}
 const join=pts.length;pts.push([.56,.4,.02],[.66,.3,0]);
 const c=course(pts,.022),m=c.mark,R=(i:number)=>{const a=smooth(m[coilEnd]+4,m[coilEnd+2],i),b=smooth(m[thick]-3,m[thick]+8,i);return .047-.026*a+.017*b+.004*Math.sin(i*.9)*(1-a)*.5;};
 const seg=(id:string,color:string,a:number,b:number,mid=.7)=>{const o=add(skin(c,R,{from:a,to:b,sides:14}),glass(color,mid,1),id);o.renderOrder=3;};
 seg('proximal','#f0a55c',0,m[coilEnd+1]);seg('loop','#f2dc84',m[coilEnd+1],m[pole-1]);seg('distal','#86cfa6',m[pole-1],c.p.length-1);
 // The collecting duct, taking in the ends of neighbours.
 const duct=course([[.66,.98,0],[.665,.6,0],[.66,.2,0],[.655,-.4,0],[.65,-1.06,0]],.03),dr=(i:number)=>.06+.03*smooth(0,duct.p.length,i);
 const dm=glass('#eab040',.6,1);add(skin(duct,dr,{sides:20}),dm,'collecting').renderOrder=3;
 for(const y of [.72,-.02]){const w=course([[.95,y+.16,-.05],[.86,y+.1,.02],[.78,y+.09,0],[.68,y,0]],.02);add(skin(w,.036,{sides:12}),dm,'collecting').renderOrder=3;}
 // The filter: a ball of looping capillaries inside a double-walled cup.
 const gm=std('#dd4636',{roughness:.34});
 for(let k=0;k<9;k++){const l:number[][]=[],tilt=k*1.31,w=.08+.05*rnd();for(let i=0;i<=8;i++){const a=i/8*TAU,q=new T.Vector3(.055+Math.cos(a)*.125,Math.sin(a)*w*1.15,Math.sin(a*2+k)*.045).applyEuler(new T.Euler(tilt,k*2.39,k*.9));q.multiplyScalar(Math.min(1,.18/q.length()));l.push([G.x+q.x,G.y+q.y,G.z+q.z]);}add(skin(course(l,.02),.026,{sides:10}),gm,'glomerulus');}
 const cup=glass('#ffe3b0',.14,.9);add(new T.SphereGeometry(.232,40,30),cup,'bowman',G.x,G.y,G.z).renderOrder=4;
 // Its blood supply: a small artery climbs through the cortex and gives one twig to this filter.
 const art=std(BLOOD,{roughness:.36}),ven=std(VEIN,{roughness:.38});
 add(skin(course([[-.9,-.07,-.34],[-.5,-.03,-.32],[0,-.02,-.33],[.5,-.05,-.34],[.98,-.1,-.36]],.03),.03,{sides:14}),art,'artery-branches');
 add(skin(course([[-.9,-.19,-.38],[-.5,-.15,-.36],[0,-.14,-.38],[.5,-.17,-.38],[.98,-.21,-.4]],.03),.04,{sides:14}),ven,'vein-branches');
 const up=course([[.4,-.04,-.33],[.36,.1,-.33],[.33,.4,-.31],[.31,.7,-.28],[.29,1.02,-.28]],.03);add(skin(up,i=>.034-.014*i/up.p.length,{sides:12}),art,'artery-branches');
 const dn=course([[.5,-.15,-.37],[.49,.05,-.37],[.46,.4,-.35],[.45,.7,-.33],[.44,1.02,-.33]],.03);add(skin(dn,i=>.042-.016*i/dn.p.length,{sides:12}),ven,'vein-branches');
 const aff=course([[.31,.72,-.28],[.24,.84,-.24],[.13,.86,-.14],[.05,.78,-.05],[-.04,.7,0]],.02),eff=course([[-.04,.63,0],[.03,.55,-.04],[.02,.42,-.1],[-.08,.3,-.14],[-.2,.24,-.2]],.02);
 add(skin(aff,.026,{sides:12}),std('#e0452f',{roughness:.34}),'afferent');add(skin(eff,.018,{sides:12}),std('#c9402f',{roughness:.34}),'efferent');
 // Capillaries wrap the coils and dip beside the loop, turning from red to blue as they give up oxygen.
 const cm=std('#ffffff',{roughness:.4,vertexColors:true}),red=new T.Color('#cf3a2e'),blue=new T.Color('#5a6fc0'),nets:Course[]=[];
 const net=(l:number[][],r=.0125)=>{const k=course(l,.024);nets.push(k);add(skin(k,r,{sides:8,tint:i=>red.clone().lerp(blue,smooth(.25,.9,i/k.p.length))}),cm,'capillaries');};
 for(let s=0;s<2;s++){const l=[[-.2,.24,-.2],[-.3,.27+s*.04,-.2]];for(let i=0;i<=13;i++){const a=-i*.82-1.2+s*.5,k=i/13;l.push([-.5+Math.cos(a)*(.245+.02*Math.sin(i*3+s)),.34-s*.05-k*(.33-s*.03)+.04*Math.sin(i*2.1+s*2),Math.sin(a)*.2]);}l.push([-.3,-.08-s*.03,-.28],[-.2,-.13,-.36]);net(l);}
 net([[-.2,.24,-.2],[-.02,.3,-.2],[.12,.44,-.16],[.13,.6,.13],[.24,.5,.16],[.36,.66,.12],[.42,.48,.14],[.52,.58,.02],[.48,.5,-.2],[.46,.42,-.34]]);
 net([[-.2,.24,-.2],[0,.36,-.18],[.14,.78,.02],[.28,.84,.06],[.4,.74,.08],[.5,.7,-.1],[.46,.66,-.32]]);
 net([[-.2,.24,-.2],[-.27,.05,-.13],[-.345,-.2,.03],[-.35,-.5,.05],[-.34,-.72,.05],[-.295,-.83,.05],[-.25,-.72,.05],[-.235,-.5,.05],[-.23,-.2,.02],[-.2,-.13,-.34]],.0135);
 net([[-.2,.24,-.2],[-.04,.08,-.12],[-.03,-.2,.02],[-.035,-.5,.05],[-.01,-.86,.04],[.07,-.95,.03],[.14,-.84,.03],[.14,-.5,.03],[.13,-.2,-.05],[.1,-.13,-.34]],.0135);
 net([[.13,-.13,-.3],[.4,-.12,-.18],[.53,-.25,.02],[.54,-.55,.04],[.53,-.85,.04],[.46,-.93,.03],[.4,-.82,.02],[.4,-.45,0],[.42,-.2,-.34]],.0135);
 // Salt: hardly any near the top, crowded at the bottom of the loop.
 const salt=new Crowd(group,new T.OctahedronGeometry(.0125),std(SALT,{roughness:.25,transparent:true,opacity:.9}),190,'salt'),sp=Array.from({length:190},()=>{const k=Math.pow(rnd(),.5);return new T.Vector3(-.75+rnd()*1.62,-.2-k*.84,-.16+rnd()*.1);});
 const haze=new T.Mesh(new T.PlaneGeometry(2.7,1.5),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uK:{value:.5}},vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 vU;uniform float uK;void main(){vec2 p=(vU-vec2(.5,.36))*vec2(2.,2.6);float a=smoothstep(1.,.1,length(p))*smoothstep(1.,.25,vU.y);gl_FragColor=vec4(vec3(.62,.80,.78),a*uK*.5);}'}));haze.position.set(.05,-.72,-.55);group.add(haze);
 // What travels: 180 parts of fluid enter, and nearly all of the water leaves again on the way.
 const N=130,water=new Crowd(group,new T.SphereGeometry(.0155,10,8),std(WATER,{emissive:WATER,emissiveIntensity:.5,roughness:.3,transparent:true}),N),waste=new Crowd(group,new T.SphereGeometry(.0165,10,8),std('#c9820a',{emissive:'#c9820a',emissiveIntensity:.45,roughness:.3,transparent:true}),26);
 const blood=new Crowd(group,redCell(.021),std('#ff6a50',{emissive:'#ff4a35',emissiveIntensity:.35}),34);
 // Drawn after the tubes, so they show clearly inside them.
 water.mesh.renderOrder=waste.mesh.renderOrder=5;
 // Where each water drop leaves: most in the first tubule, some in the thin limb down, a little in the duct. None in the thick limb up.
 const leave=Array.from({length:N},(_,i)=>{const k=i/N;return k<.67?[0,.04+.9*rnd()]:k<.84?[1,.15+.75*rnd()]:k<.98?[2,.25+.7*rnd()]:[2,2];}),phase=leave.map(()=>rnd()),out=leave.map(()=>{const a=rnd()*TAU;return new T.Vector3(Math.cos(a)*.75,Math.sin(a)*.35,.55).multiplyScalar(.13);});
 const total=c.p.length-1,e1=m[coilEnd+1]/total,e2=m[bend]/total,p=new T.Vector3(),q=new T.Vector3();
 /** 0–1 = along the tubule, 1–1.45 = down the duct. */
 const place=(u:number,v:T.Vector3)=>u<=1?along(c,u,v):along(duct,.33+(u-1)/.45*.67,v);
 const exit=leave.map(([w,k])=>w===0?k*e1:w===1?e1+k*(e2-e1):1+k*.45);
 const base=tagged(group);
 return {group,box:new T.Box3(new T.Vector3(-.82,-1.04,-.2),new T.Vector3(.86,.98,.2)),yaw:.13,pitch:.05,margin:.86,...base,pick:reach(group,{bowman:['glomerulus']}),
  update(f){
   const t=f.reduced?1.7:f.t,deep=f.step===4;
   for(let i=0;i<N;i++){const s=(t*.055+phase[i])%1,u=s*1.6,x=exit[i];
    if(u<x&&u<1.45){place(u,p);p.addScaledVector(out[i],.09);water.put(i,p,Math.min(1,u*30));}
    else if(x<1.45&&u<x+.11){const k=(u-x)/.11;place(x,p);p.addScaledVector(out[i],.09+k*1.1);water.put(i,p,1.15*(1-k*k));}
    else water.put(i,p,0);}
   water.done();
   for(let i=0;i<26;i++){const u=((t*.055+i/26)%1)*1.6;if(u<1.45){place(u,p);waste.put(i,p,Math.min(1,u*30));}else waste.put(i,p,0);}waste.done();
   for(let i=0;i<34;i++){
    if(i<10){const s=(t*.28+i/10)%1;along(aff,s,p);p.z+=.02;blood.put(i,p,Math.min(1,s*8,(1-s)*8),s*5,i,0);}
    else{const n=nets[i%nets.length],s=(t*.1+i/24)%1;along(n,s,p);q.set(0,0,.012);p.add(q);blood.put(i,p,.6*Math.min(1,s*8,(1-s)*8),s*9,i,0);}}
   blood.done();
   for(let i=0;i<190;i++){p.copy(sp[i]);if(!f.reduced){p.x+=Math.sin(t*.7+i)*.008;p.y+=Math.cos(t*.6+i*2)*.008;}salt.put(i,p,deep?1.5:.8,i,i*2,0);}salt.done();
   const h=haze.material as T.ShaderMaterial;h.uniforms.uK.value+=((deep?1:.42)-h.uniforms.uK.value)*Math.min(1,f.dt*4);
  }};
}

/** The filter, close up: a capillary opened at the front, its three layers stepped back like a cutaway, and the cells that wrap it. */
export function buildFilter():MicroWorld{
 const rnd=seeded(19),group=new T.Group(),add=adder(group),D=Math.PI/180;
 const skinIn=std('#e98b7f',{roughness:.45,side:T.DoubleSide}),mem=std('#f3e3b8',{roughness:.5,side:T.DoubleSide});
 // Windows in the innermost layer: real holes, too small for cells but not for water.
 skinIn.onBeforeCompile=s=>{s.vertexShader='varying vec2 vU2;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvU2=uv;');
  s.fragmentShader='varying vec2 vU2;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n{vec2 g=vec2(vU2.x/.05,vU2.y/.155);g.x+=.5*mod(floor(g.y),2.);vec2 q=fract(g)-.5;float d=length(q);if(d<.2)discard;diffuseColor.rgb*=.72+.28*smoothstep(.2,.34,d);}');};
 const A='#f0b548',B='#59b3a4',footM=std('#ffffff',{roughness:.42}),foot=new T.Color(),feet:{c:Course;r:number;a0:number;a1:number;k:number;dim:number}[]=[];
 // A capillary wrapped by two cells: long arms run along it, and send out feet that lock together like a zip.
 const wrap=(cc:Course,r:number,a0:number,a1:number,k:number,dim=1)=>{feet.push({c:cc,r,a0,a1,k,dim});
  for(let j=0;j<=k;j++){const a=a0+(a1-a0)*j/k;if(j===k&&a1-a0>6)break;
   const arm=course(cc.p.filter((_,i)=>i%4===0||i===cc.p.length-1).map((_,j2)=>{const i=Math.min(cc.p.length-1,j2*4),w=a+.07*Math.sin(cc.len[i]*9+j*2);const v=cc.p[i].clone().addScaledVector(cc.n[i],Math.cos(w)*(r+.012)).addScaledVector(cc.b[i],Math.sin(w)*(r+.012));return v.toArray();}),.05);
   add(skin(arm,i=>.026+.006*Math.sin(i*.8+j),{sides:9}),std('#'+foot.set(j%2?B:A).multiplyScalar(dim).getHexString(),{roughness:.42}),'podocytes');}};
 const main=course([[-2.1,-.82,-.1],[-1.65,-.52,0],[-1.25,-.30,0],[-.8,-.13,0],[-.3,-.04,0],[.2,-.04,0],[.7,-.14,0],[1.25,-.34,0],[1.65,-.56,0],[2.1,-.88,-.1]],.07),R=.335,open=46*D;
 add(skin(main,R,{sides:40,a0:open,a1:TAU-open}),skinIn,'endothelium');
 add(skin(main,R+.022,{sides:40,a0:open+4*D,a1:TAU-open-4*D}),mem,'membrane');add(skin(main,R+.036,{sides:40,a0:open+4*D,a1:TAU-open-4*D}),mem,'membrane');
 for(const s of [1,-1])add(lip(main,R+.02,R+.036,s>0?open+4*D:-open-4*D,s<0),mem,'membrane');
 wrap(main,R+.05,open+20*D,TAU-open-20*D,5);
 // A whole loop behind, further off and so a little darker.
 const rear=course([[-2.2,-.05,-.7],[-1.35,.5,-.62],[-.8,.72,-.6],[-.2,.8,-.6],[.4,.74,-.6],[.9,.56,-.6],[1.4,.3,-.62],[2.2,-.25,-.7]],.07);add(skin(rear,.25,{sides:24}),std('#a89a72'),'membrane');wrap(rear,.264,0,TAU,6,.62);
 let count=0;const list:T.Matrix4[]=[],tone:number[]=[];
 for(const w of feet){const L=w.c.len[w.c.len.length-1],gap=(w.a1-w.a0)/w.k,X=new T.Vector3(),Yv=new T.Vector3(),Zv=new T.Vector3(),P=new T.Vector3();
  for(let j=0;j<w.k;j++)for(let i=0;i<L/.042;i++){
   const s=(i+.5)*.042,h=w.c.len.findIndex(v=>v>=s),I=h<0?w.c.p.length-1:h,mine=i%2,arm=mine?j+1:j,full=w.a1-w.a0>6?arm%w.k:arm,a=w.a0+gap*(j+(mine?.56:.44))+.07*Math.sin(s*9);
   Zv.set(0,0,0).addScaledVector(w.c.n[I],Math.cos(a)).addScaledVector(w.c.b[I],Math.sin(a));X.copy(w.c.t[I]);Yv.copy(Zv).cross(X);const f0=I?(s-w.c.len[I-1])/(w.c.len[I]-w.c.len[I-1]):0;P.copy(w.c.p[Math.max(0,I-1)]).lerp(w.c.p[I],f0).addScaledVector(Zv,w.r);
   const M=new T.Matrix4().makeBasis(X,Yv,Zv).setPosition(P),sc=gap*w.r*.86;M.scale(new T.Vector3(1,sc/.3,1));list.push(M);tone.push((full%2)+(w.dim<1?2:0));count++;}}
 // Each foot is a slim, blunt-ended ridge, bent to the capillary's curve.
 const fg=new T.SphereGeometry(1,6,8),fp=fg.getAttribute('position') as T.BufferAttribute;for(let i=0;i<fp.count;i++){const y=fp.getY(i),q=Math.sqrt(Math.max(1e-6,1-y*y)),w=Math.pow(1-Math.pow(Math.abs(y),5),.5)/q*.0155,Y=y*.15;fp.setXYZ(i,fp.getX(i)*w,Y,fp.getZ(i)*w-Y*Y*1.15);}fg.computeVertexNormals();
 const fm=new T.InstancedMesh(fg,footM,count);list.forEach((M,i)=>{fm.setMatrixAt(i,M);fm.setColorAt(i,foot.set(tone[i]%2?B:A).multiplyScalar(tone[i]>1?.62:1));});fm.userData.id='feet';fm.frustumCulled=false;group.add(fm);
 // One of those cells in full: a soft body on legs that run down onto the capillary.
 const O=[-.34,.6,.06],legs=[[[-.34,.58,.06],[-.62,.4,.16],[-.8,.17,.24]],[[-.34,.58,.06],[-.4,.38,.24],[-.36,.27,.23]],[[-.34,.6,.06],[-.02,.42,.16],[.12,.27,.22]],[[-.34,.62,.04],[-.1,.62,-.1],[.2,.42,-.12]],[[-.36,.6,.02],[-.62,.6,-.14],[-.82,.5,-.24]]].flatMap(l=>[limb(l[0],l[1],.1,.05),limb(l[1],l[2],.05,.03)]);
 const pod=(o:number[],parts:((x:number,y:number,z:number)=>number)[])=>(x:number,y:number,z:number)=>{let d=(Math.hypot((x-o[0])/1.25,(y-o[1])/.86,(z-o[2])/1.0)-.17)*.9;for(const p of parts)d=melt(d,p(x,y,z),.09);return d;};
 add(blob(pod(O,legs),[-1,.1,-.36],[.34,.9,.4],.03),std(A,{roughness:.4}),'podocytes');
 add(new T.SphereGeometry(.09,20,14).scale(1.2,.72,.6),std('#c98a2a',{roughness:.45}),'podocytes',O[0],O[1]+.02,O[2]+.125);
 const O2=[.62,.36,-.05],l2=[[[.62,.36,-.05],[.78,.22,.12],[.86,.1,.2]],[[.62,.36,-.05],[.46,.28,.12],[.42,.22,.2]],[[.62,.36,-.05],[.72,.52,-.16],[.74,.6,-.2]],[[.62,.36,-.05],[.9,.4,-.12],[1.06,.34,-.24]]].flatMap(l=>[limb(l[0],l[1],.08,.045),limb(l[1],l[2],.045,.028)]);
 add(blob(pod(O2,l2),[.2,.0,-.4],[1.2,.75,.36],.032),std(B,{roughness:.4}),'podocytes');
 // The far wall of the cup that catches the filtrate.
 const floor=course([[-2.2,-.55,0],[-1.3,-.86,0],[-.7,-1.0,0],[0,-1.05,0],[.7,-1.0,0],[1.3,-.86,0],[2.2,-.55,0]],.06);const sheet=new T.BufferGeometry();{const pos:number[]=[],idx:number[]=[];floor.p.forEach((v,i)=>{for(let k=0;k<=8;k++){const z=-.55+k*.12;pos.push(v.x,v.y+.012*Math.cos(v.x*24)*Math.cos(z*22)+.16*z*z,z);}if(i)for(let k=0;k<8;k++){const q0=(i-1)*9+k;idx.push(q0,q0+1,q0+9,q0+1,q0+10,q0+9);}});sheet.setAttribute('position',new T.Float32BufferAttribute(pos,3));sheet.setIndex(idx);sheet.computeVertexNormals();}
 add(sheet,std('#e9c98f',{roughness:.5,side:T.DoubleSide}),'bowman');for(let i=0;i<7;i++)for(const z of [.3,-.12])add(new T.SphereGeometry(.05,16,10).scale(1.5,.4,1.1),std('#c79a58',{roughness:.5}),'bowman',-.9+i*.3+(z<0?.15:0),-1.0+.12*Math.pow(-.9+i*.3,2)+.03+.16*z*z,z);
 // Blood cells and proteins stay in; water, salt, sugar and waste slip out.
 const cells=new Crowd(group,redCell(.17),std('#d63a2c',{roughness:.32}),13,'red-cells'),pg=new T.SphereGeometry(.036,14,10),pp=pg.getAttribute('position') as T.BufferAttribute;for(let i=0;i<pp.count;i++){const k=1+.22*Math.sin(pp.getX(i)*130)*Math.cos(pp.getY(i)*120);pp.setXYZ(i,pp.getX(i)*k*1.25,pp.getY(i)*k,pp.getZ(i)*k);}pg.computeVertexNormals();
 const prot=new Crowd(group,pg,std(PROTEIN,{roughness:.35,emissive:PROTEIN,emissiveIntensity:.18}),26,'proteins');
 const small=[WATER,WATER,WATER,SALT,SUGAR,WASTE].map((k,i)=>new Crowd(group,new T.SphereGeometry(i<3?.015:.0175,8,6),std(k,{emissive:k,emissiveIntensity:.45,roughness:.3}),18,'filtrate'));
 const seed=Array.from({length:108},()=>[rnd(),rnd(),rnd(),rnd()]),p=new T.Vector3(),n=new T.Vector3();
 const L=main.p.length-1,at=(u:number,rr:number,a:number)=>{const x=Math.min(.9999,Math.max(0,u))*L,i=Math.floor(x);p.copy(main.p[i]).lerp(main.p[i+1],x-i);n.set(0,0,0).addScaledVector(main.n[i],Math.cos(a)).addScaledVector(main.b[i],Math.sin(a));p.addScaledVector(n,rr);return p;};
 const base=tagged(group);
 return {group,box:new T.Box3(new T.Vector3(-.8,-1.0,-.2),new T.Vector3(.8,.92,.3)),yaw:.1,pitch:.1,margin:.82,...base,
  update(f){
   const t=f.reduced?2.2:f.t;
   for(let i=0;i<13;i++){const u=(t*.03+i/13)%1;at(u,.07+.05*Math.sin(i*2.7),i*2.1+.6);cells.put(i,p,1,1.0+Math.sin(i*1.9+t*.5)*.7,i*.8,.5+Math.sin(i*3.1+t*.4)*.6);}cells.done();
   for(let i=0;i<26;i++){const u=(t*.03+i/26+.02)%1,b=Math.abs(Math.sin(t*.8+i*1.7));at(u,.2+.09*b,(i%2?-1:1)*(35+((i*47)%50))*D);prot.put(i,p,1,t*.4+i,i,0);}prot.done();
   small.forEach((g,k)=>{for(let i=0;i<18;i++){const s=seed[k*18+i],q=(t*.11+s[0])%1,a=-(50+s[1]*34)*D+(s[3]>.8?100*D:0),u=.22+s[2]*.56;
    // Along with the blood, then out through the layers, then away across the cup.
    if(q<.35)at(u-(.35-q)*.22,.12+.2*q/.35,a);else{const w=(q-.35)/.65;at(u,.32+.44*w,a);p.y-=a<0?w*w*.25:0;p.z+=.05*w;}
    g.put(i,p,Math.min(1,q*9,(1-q)*6));}g.done();});
  }};
}

/** The wall of the first tubule: tall cells in a gentle curve, the fluid above them, a capillary below. */
export function buildWall():MicroWorld{
 const rnd=seeded(53),group=new T.Group(),add=adder(group),CY=1.42,R0=1.12,R1=1.74,ANG=.292,H=R1-R0,RM=(R0+R1)/2,cells=[-4,-3,-2,-1,0,1,2,3,4];
 /** Position in the curved wall: angle, and distance from the middle of the tubule. */
 const pol=(a:number,r:number,z:number,out:T.Vector3)=>out.set(Math.sin(a)*r,CY-Math.cos(a)*r,z);
 const shape=brick(ANG*RM*.965,.62,H,RM,.055).rotateX(Math.PI/2);
 // brick() bends in x–z with +z outwards; turned so that outwards is down.
 const shellM=glass('#f3b487',.16,.8),backM=std('#c97a5a',{roughness:.55}),nucM=std('#7a5fb0',{roughness:.35}),mitoM=std('#ef7f4a',{roughness:.35}),pumpM=std('#4fc3b0',{roughness:.3});
 const nuc=new T.SphereGeometry(.115,26,18),core=new T.SphereGeometry(.036,14,10),mito=new T.CapsuleGeometry(.026,.12,3,9);
 const slot=(a:number,z:number)=>{const g=new T.Group();g.position.set(0,CY,z);g.rotation.z=a;group.add(g);return g;};
 const put=(g:T.Group,geo:T.BufferGeometry,m:T.Material,id:string,x:number,r:number,z:number)=>{const o=new T.Mesh(geo,m);o.position.set(x,-r,z);o.userData.id=id;g.add(o);return o;};
 const mitoSpots=[[-.13,1.6,.12],[-.13,1.42,.05],[.14,1.6,.1],[.14,1.41,.14],[-.045,1.63,.18],[.05,1.62,.2],[-.14,1.55,-.12],[.13,1.56,-.12],[0,1.63,-.02],[-.08,1.28,.1],[.09,1.29,.05]];
 for(const k of cells){
  const g=slot(k*ANG,0),s=put(g,shape,shellM,'tubule-cell',0,0,0);s.renderOrder=3;
  put(g,nuc,nucM,'nucleus',.01*k,1.47,.03);put(g,core,std('#4f3a86'),'nucleus',.03,1.45,.115);
  mitoSpots.forEach(([x,r,z],i)=>{const o=put(g,mito,mitoM,'mitochondria',x,r+.012*Math.sin(i*3+k),z);o.rotation.z=x*1.1+.12*Math.sin(i*5+k);});
  for(const x of [-.13,-.045,.045,.13])for(const z of [.2,.02]){const o=put(g,PUMP,pumpM,'pumps',x,R1-.012,z);o.rotation.x=0;}
  // A second row behind keeps the wall solid.
  put(slot(k*ANG+ANG*.5,-.66),shape,backM,'tubule-cell',0,0,0);
 }
 put(slot(-4.5*ANG,-.66),shape,backM,'tubule-cell',0,0,0);
 // Brush border: thousands of tiny fingers in life.
 const NX=9,NZ=6,villi=new T.InstancedMesh(new T.CapsuleGeometry(.0125,.13,1,7),std('#f8c9a0',{roughness:.4}),9*NX*NZ+10*NX*3);villi.userData.id='brush-border';villi.frustumCulled=false;group.add(villi);
 {let i=0;const o=new T.Object3D();for(const [ks,z0,nz,sh] of [[cells,.24,NZ,0],[[-4.5,-3.5,-2.5,-1.5,-.5,.5,1.5,2.5,3.5,4.5],-.46,3,0]] as [number[],number,number,number][])for(const k of ks)for(let x=0;x<NX;x++)for(let z=0;z<nz;z++){const a=k*ANG+(x/(NX-1)-.5)*ANG*.86+sh;pol(a,R0-.07-.012*rnd(),z0-z*.095,o.position);o.rotation.set((rnd()-.5)*.12,0,a+(rnd()-.5)*.12);o.updateMatrix();villi.setMatrixAt(i++,o.matrix);}villi.count=i;}
 // Thin membrane under the cells, then a capillary, opened so its cells show.
 const arc=(r:number,z:number)=>course(Array.from({length:13},(_,i)=>pol((i/12-.5)*2*1.33,r,z,new T.Vector3()).toArray()),.05);
 const base0=arc(R1+.03,0),sheet=(c:Course,z0:number,z1:number)=>{const pos:number[]=[],idx:number[]=[];c.p.forEach((q,i)=>{pos.push(q.x,q.y,z0,q.x,q.y,z1);if(i){const b=i*2;idx.push(b-2,b-1,b,b,b-1,b+1);}});const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;};
 add(sheet(base0,.31,-.95),std('#f1dca6',{roughness:.5,side:T.DoubleSide}),'membrane');add(skin(course(base0.p.filter((_,i)=>i%5===0).map(q=>[q.x,q.y,.31]),.05),.011,{sides:8}),std('#f1dca6'),'membrane');
 const cap=arc(R1+.24,.05),D=Math.PI/180;add(skin(cap,.165,{sides:30,a0:62*D,a1:298*D}),std('#cf4a3c',{roughness:.45,side:T.DoubleSide}),'capillaries');add(skin(cap,.165,{sides:12,a0:-62*D,a1:62*D}),glass('#ffb3a2',.05,.5),'capillaries').renderOrder=3;
 const rbc=new Crowd(group,redCell(.1),std('#d63a2c',{roughness:.32}),14,'red-cells');
 // Taken back: water, sugar, salt. Left behind: waste.
 const kinds:[string,T.BufferGeometry,string,number][]=[[WATER,new T.SphereGeometry(.0205,12,10),'water',44],[SUGAR,new T.CylinderGeometry(.026,.026,.02,6).rotateX(Math.PI/2),'sugar',18],[SALT,new T.OctahedronGeometry(.0235),'salt',28]];
 const goods=kinds.map(([c,g,id,n])=>({n,m:new Crowd(group,g,std(c,{emissive:c,emissiveIntensity:.42,roughness:.3}),n,id),s:Array.from({length:n},(_,i)=>[(i+rnd()*.6)/n,rnd(),rnd(),rnd()])}));
 const waste=new Crowd(group,new T.IcosahedronGeometry(.026,1),std(WASTE,{emissive:WASTE,emissiveIntensity:.5,roughness:.35}),20,'waste');
 const p=new T.Vector3(),span=1.3,basex=tagged(group);
 return {group,box:new T.Box3(new T.Vector3(-.8,-.76,-.3),new T.Vector3(.8,.74,.3)),yaw:.1,pitch:.13,margin:.84,...basex,pick:reach(group,{'tubule-cell':['nucleus','mitochondria','pumps','water','sugar','salt'],capillaries:['red-cells','water','sugar','salt']}),
  update(f){
   const t=f.reduced?3.1:f.t;
   for(let i=0;i<14;i++){const u=(t*.045+i/14)%1;pol((u-.5)*2*span,R1+.24+.035*Math.sin(i*2.3),.06,p);rbc.put(i,p,1,1.1+.5*Math.sin(i*2+t*.4),i,.4*Math.sin(i+t*.3));}rbc.done();
   goods.forEach((g,gi)=>{for(let i=0;i<g.n;i++){const s=g.s[i],q=(t*.085+s[0])%1,cell=Math.floor(s[1]*7)-3,x=(s[2]-.5)*.62,a1=(cell+x)*ANG,r0=.72+s[3]*.2,z=.14+.14*((i*7)%5)/5;
     let a=a1,r=r0;
     // Drift with the fluid, down through the fingers and the cell, out at the bottom, away with the blood.
     if(q<.3){a=a1-(.3-q)*1.1;r=r0+(R0-.16-r0)*smooth(.1,.3,q);}else if(q<.75)r=R0-.16+(R1+.16-R0+.16)*smooth(0,1,(q-.3)/.45);else{r=R1+.16+.05*smooth(.75,.85,q);a=a1+(q-.75)*1.6;}
     pol(a,r,z,p);g.m.put(i,p,Math.abs(a)>span+.03?0:Math.min(1,q*12,(1-q)*12),gi===1?.5:t*.5+i,i,0);}g.m.done();});
   for(let i=0;i<20;i++){const u=(t*.035+i/20)%1;pol((u-.5)*2*span,.62+.3*((i*5)%7)/7,.1+.2*((i*3)%5)/5,p);waste.put(i,p,Math.min(1,u*10,(1-u)*10),t*.3+i,i,0);}waste.done();
  }};
}
/** A pump in the cell's base: a short barrel with a waist. */
const PUMP=new T.LatheGeometry([[0,-.036],[.022,-.034],[.027,-.018],[.018,0],[.027,.018],[.022,.034],[0,.036]].map(a=>new T.Vector2(Math.max(1e-4,a[0]),a[1])),14);
