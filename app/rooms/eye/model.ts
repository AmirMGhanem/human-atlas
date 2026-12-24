import * as T from 'three';
import {type Effect, type OrganModel, type StageApi} from '../stage';
import {buildLayers, buildReceptors} from './micro';

// The eye: HRA's right eye (scripts/rooms/eye.mjs), eyeball ≈ 2 units across, looking along +z. The light rays, the
// pupil and the lens are driven by the same few numbers, so they always agree with each other.

/** Optical axis: middle of the pupil. */
const AX=-.039,AY=.009,LENS_Z=.727,CORNEA_Z=1.08,RETINA_Z=-.765;
const uPupil={value:.17},uLens={value:0};

export const LEVELS=['surface','window','lens','inside','retina','layers','cells'] as const;

const back=(v:number)=>({sclera:v,choroid:v,retina:v,vitreous:0,macula:v,'optic-disc':v});
export const MODEL:OrganModel={
 file:'eye',
 light:{key:'#fff6ea',rim:'#bfe2ff'},
 parts:{
  sclera:{color:'#e9e4da',roughness:.32,flesh:'#f4e3d2'},cornea:{color:'#cfe9f7',kind:'thin',roughness:.05},
  iris:{color:'#2f7698',kind:'thin',roughness:.55,move:1,cutShift:9},lens:{color:'#dcebf0',roughness:.08,flesh:'#eef7f7',move:2,cutShift:9},
  'ciliary-body':{color:'#a2503f',kind:'thin',roughness:.5},zonules:{color:'#efe6cf',kind:'thin',roughness:.4},
  aqueous:{color:'#a9dcf2',kind:'thin'},vitreous:{color:'#b7dcea'},choroid:{color:'#8f2f26',flesh:'#a63c2f'},retina:{color:'#d9864e',flesh:'#eaa56a',roughness:.4},
  macula:{color:'#c9682f',kind:'thin',cutShift:9,roughness:.5},'optic-disc':{color:'#f2d39a',kind:'thin',cutShift:9},'optic-nerve':{color:'#ecd9a4',kind:'vessel',roughness:.5},
  'retinal-vessels':{color:'#c43a2d',kind:'vessel'},'ciliary-arteries':{color:'#c43a2d',kind:'vessel'},muscles:{color:'#a63d33',kind:'thin',cutShift:9},
 },
 view:{yaw:-.5,pitch:.12,margin:.92,on:['sclera','cornea']},
 cut:{normal:[-1,0,0],from:1.05,to:.035},
 flowLook:{muscles:0,vitreous:.12,cornea:.35,'ciliary-arteries':0},
 flowView:{yaw:-1.22,pitch:.1,margin:.8,box:[[-1,-1,-1.15],[1,1,2.45]]},
 levels:[
  {id:'surface',look:{cornea:.3,aqueous:0,vitreous:0,lens:0,zonules:0},view:{yaw:-.62,pitch:.16,margin:1.02,on:['sclera','cornea','muscles']}},
  {id:'window',look:{...back(.1),muscles:0,'optic-nerve':0,'retinal-vessels':0,'ciliary-arteries':0,lens:0,'ciliary-body':.12,zonules:0,cornea:.45,aqueous:.12},view:{yaw:-.85,pitch:.12,margin:1.3,on:['cornea','iris']}},
  {id:'lens',look:{...back(.07),muscles:0,'optic-nerve':0,'retinal-vessels':0,'ciliary-arteries':0,iris:.1,aqueous:0,cornea:.14},view:{yaw:Math.PI-.75,pitch:.2,margin:1.12,on:['lens','ciliary-body']}},
  {id:'inside',cut:1,look:{cornea:.4,aqueous:.14,vitreous:.16,muscles:0,'ciliary-arteries':0},view:{yaw:-1.15,pitch:.14,margin:1,on:['sclera','cornea']}},
  {id:'retina',look:{sclera:0,cornea:0,iris:0,lens:0,'ciliary-body':0,zonules:0,aqueous:0,vitreous:0,muscles:0,choroid:0,'ciliary-arteries':0},view:{yaw:0,pitch:0,margin:.8,on:['retina']}},
  {id:'layers',micro:'layers'},{id:'cells',micro:'cells'},
 ],
 micro:{layers:buildLayers,cells:buildReceptors},
 deform:{uniforms:{uPupil,uLens},glsl:`uniform float uPupil,uLens;
vec3 move(vec3 p,float k){
 if(k<1.5){vec2 c=vec2(${AX},${AY}),d=p.xy-c;float r=max(length(d),1e-4),o=.43;float q=r>=o?r:o-(o-r)*(o-uPupil)/(o-.17);return vec3(c+d/r*max(q,.02),p.z);}
 vec3 c=vec3(${AX},${AY},${LENS_Z}),d=p-c;return c+d*vec3(1.-.09*uLens,1.-.09*uLens,1.+.34*uLens);
}`},
 effects:api=>[lightRays(api),vessels(api),dark(api)],
};

/** Where light meets inside the eye, as z: on the retina when all is well, in front of it when near-sighted, behind when
 *  far-sighted. The lens can only pull the focus forwards, by getting rounder. */
export function focusOf(dist:number,sight:number,glasses:number){
 // dist 0 = far away, 1 = a hand's width. sight -1 near-sighted, 0 normal, 1 far-sighted.
 const need=dist*.62,shift=glasses?0:sight*.42,effort=Math.min(1,Math.max(0,need+shift)),z=RETINA_Z-(need+shift-effort)*1.35;
 return {effort,z};
}

/** Two points of a small scene (warm = its top, cool = its bottom), each sending a fan of rays through the pupil. */
function lightRays(api:StageApi):Effect{
 const group=new T.Group();api.world.add(group);
 const RAYS=5,SEG=4,uniforms={uT:{value:0},uA:{value:0},uOn:{value:1}};
 const mat=(c:string)=>new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,uniforms:{...uniforms,uC:{value:new T.Color(c)}},
  vertexShader:'attribute float along;varying float vS;void main(){vS=along;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 uC;uniform float uT,uA;varying float vS;void main(){float p=fract(vS*.55-uT*.55);float head=smoothstep(.55,1.,p);gl_FragColor=vec4(uC+head*.35,uA*(.3+.7*head)*smoothstep(0.,.25,vS));}'});
 const ribbons:{mesh:T.Mesh;k:number;j:number}[]=[];
 for(let j=0;j<2;j++)for(let k=0;k<RAYS;k++){
  const g=new T.BufferGeometry(),n=(SEG+1)*6,idx:number[]=[];
  for(let s=0;s<SEG;s++)for(let a=0;a<6;a++){const b=(a+1)%6,p=s*6;idx.push(p+a,p+b,p+6+a,p+b,p+6+b,p+6+a);}
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('along',new T.BufferAttribute(new Float32Array(n),1));g.setIndex(idx);
  const m=new T.Mesh(g,mat(j?'#6fb7ff':'#ffb35c'));m.renderOrder=9;m.frustumCulled=false;group.add(m);ribbons.push({mesh:m,k,j});
 }
 // The picture on the retina: two soft spots that sharpen when the light meets there.
 const spot=(c:string)=>{const m=new T.Sprite(new T.SpriteMaterial({map:glowMap(),color:c,transparent:true,depthTest:false,blending:T.AdditiveBlending}));m.renderOrder=10;group.add(m);return m;};
 const spots=[spot('#ffb35c'),spot('#6fb7ff')];
 // The scene looked at: a small lit arrow, so the flip can be seen.
 const arrow=new T.Group();for(const [y,c,h] of [[.2,'#ffb35c',.2],[-.2,'#6fb7ff',.2]] as [number,string,number][]){const m=new T.Mesh(new T.CylinderGeometry(.028,.028,h*2,12),new T.MeshBasicMaterial({color:c}));m.position.y=y;arrow.add(m);}
 const tip=new T.Mesh(new T.ConeGeometry(.085,.17,18),new T.MeshBasicMaterial({color:'#ffb35c'}));tip.position.y=.47;arrow.add(tip);group.add(arrow);
 // Glasses: one lens in front of the eye.
 const glass=new T.Mesh(new T.CylinderGeometry(.62,.62,.045,48).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:'#bfe6ff',transparent:true,opacity:.22,roughness:.05,depthWrite:false}));
 const rim=new T.Mesh(new T.TorusGeometry(.62,.03,12,64),new T.MeshStandardMaterial({color:'#2c3e4a',roughness:.35}));const specs=new T.Group();specs.add(glass,rim);specs.position.set(AX,AY,1.42);group.add(specs);
 let pupil=.17,lens=0,z=RETINA_Z,dist=0;
 const P=new T.Vector3(),N=new T.Vector3(),B=new T.Vector3();
 const put=(m:T.Mesh,pts:T.Vector3[],r:number)=>{const pos=m.geometry.getAttribute('position') as T.BufferAttribute,al=m.geometry.getAttribute('along') as T.BufferAttribute;let run=0;
  pts.forEach((p,i)=>{if(i)run+=p.distanceTo(pts[i-1]);const d=P.copy(pts[Math.min(i+1,pts.length-1)]).sub(pts[Math.max(0,i-1)]).normalize();N.set(1,0,0).cross(d).normalize();B.copy(d).cross(N);
   for(let a=0;a<6;a++){const w=a/6*6.283;pos.setXYZ(i*6+a,p.x+(N.x*Math.cos(w)+B.x*Math.sin(w))*r,p.y+(N.y*Math.cos(w)+B.y*Math.sin(w))*r,p.z+(N.z*Math.cos(w)+B.z*Math.sin(w))*r);al.setX(i*6+a,run);}});
  pos.needsUpdate=al.needsUpdate=true;};
 return {update(f){
  const c=f.control,play=c.play??0,on=Math.max(f.flow,play),e=1-Math.exp(-f.dt*7);
  // Bright light: a pinhole. Dark: wide open.
  const bright=play?c.light??.5:.5;pupil+=((.27-.19*bright)-pupil)*e;uPupil.value=pupil;
  const want=focusOf(play?c.near??0:0,play?c.sight??0:0,play?c.glasses??0:0);
  lens+=(want.effort-lens)*e;uLens.value=lens;z+=(want.z-z)*e;dist+=((play?c.near??0:0)-dist)*e;
  group.visible=on>.02;if(!group.visible)return;
  uniforms.uT.value=f.reduced?0:f.t;uniforms.uA.value=on*(.35+.5*bright);
  const oz=2.35-.55*dist,limit=(f.step??9);arrow.position.set(AX,AY,oz);
  specs.visible=!!play&&!!c.glasses&&!!c.sight;
  for(const r of ribbons){
   const top=r.j?-1:1,src=new T.Vector3(AX,AY+top*.34,oz),h=(r.k/(RAYS-1)*2-1)*pupil*.9,img=-top*.13;
   const cz=CORNEA_Z-h*h*.5,at=new T.Vector3(AX,AY+h*1.18+top*.03,cz),ln=new T.Vector3(AX,AY+h*.96,LENS_Z),foc=new T.Vector3(AX,AY+img*(LENS_Z-z)/(LENS_Z-RETINA_Z),z);
   // Rays stop at the retina, wherever they would have met.
   const end=ln.clone().lerp(foc,(LENS_Z-RETINA_Z)/(LENS_Z-z)),pts=[src,at,ln,ln.clone().lerp(end,.5),end];
   // On the first steps of the journey the light has only come so far.
   if(limit<1){for(let i=2;i<5;i++)pts[i]=at.clone().add(new T.Vector3(0,0,-.0001*i));}else if(limit<3){const stop=ln.clone().lerp(end,limit<2?.001:.12);pts[3]=stop;pts[4]=stop.clone().add(new T.Vector3(0,0,-.0001));}
   put(r.mesh,pts,.0085);
  }
  spots.forEach((s,j)=>{const blur=Math.abs(z-RETINA_Z)*pupil;s.visible=limit>=4;s.position.set(AX,AY+(j?1:-1)*.13,RETINA_Z+.02);s.scale.setScalar(.12+blur*1.5);(s.material as T.SpriteMaterial).opacity=on*Math.min(1,.95/(1+blur*7));});
 }};
}
let glow:T.Texture|null=null;
function glowMap(){if(glow)return glow;const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d')!,r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return glow=new T.CanvasTexture(c);}

/** The retina's own vessels fan out from the optic disc and steer clear of the macula (original, schematic). */
function vessels(api:StageApi):Effect{
 const group=new T.Group(),d=api.groups['optic-disc'].center,mats=[new T.MeshStandardMaterial({color:'#b32a20',roughness:.4}),new T.MeshStandardMaterial({color:'#6d2230',roughness:.45})];
 // Laid on the retina itself: a ray straight back finds its inner surface.
 const wall=new T.Mesh(api.geometry('retina'),new T.MeshBasicMaterial({side:T.DoubleSide})),ray=new T.Raycaster(),back=new T.Vector3(0,0,-1);
 const on=(x:number,y:number)=>{ray.set(new T.Vector3(x,y,0),back);const h=ray.intersectObject(wall,false)[0];return new T.Vector3(x,y,(h?h.point.z:-Math.sqrt(Math.max(.02,.76-x*x-y*y)))+.012);};
 const draw=(x:number,y:number,ang:number,bend:number,len:number,w:number,m:number,depth:number)=>{
  const pts=[on(x,y)];let a=ang,cx=x,cy=y;const n=9;
  for(let i=0;i<n;i++){a+=bend/n;cx+=Math.cos(a)*len/n;cy+=Math.sin(a)*len/n;if(Math.hypot(cx,cy)>.78)break;pts.push(on(cx,cy));
   if(depth<3&&(i===2||i===5)){const side=i===2?1:-1;draw(cx,cy,a+side*.75,-side*.5,len*.62,w*.62,m,depth+1);}}
  if(pts.length<3)return;const q=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),24,w,7),mats[m]);q.userData.id='retinal-vessels';group.add(q);};
 for(const [ang,bend,len] of [[1.9,1.15,1.35],[-1.9,-1.15,1.35],[1.05,-.5,.7],[-1.05,.5,.7]]){draw(d[0],d[1],ang,bend,len,.0125,0,0);draw(d[0]+.012,d[1],ang-Math.sign(ang)*.2,bend*1.05,len*.96,.0155,1,0);}
 api.world.add(group);
 return {update(f){const v=f.level==='retina'?1:0;group.visible=v>0;},
  focus(id){for(const m of mats){m.emissive.set('#2fb6c6');m.emissiveIntensity=id==='retinal-vessels'?.5:0;}},
  pick(ray,level){if(level!=='retina')return undefined;const h=ray.intersectObjects(group.children,false)[0];return h?'retinal-vessels':undefined;}};
}
/** Behind the pupil it is dark: from outside, that is the black dot. */
function dark(api:StageApi):Effect{
 const m=new T.Mesh(new T.CircleGeometry(.42,48),new T.MeshBasicMaterial({color:'#05070a'}));m.position.set(AX,AY,.765);m.userData.id='iris';api.world.add(m);
 return {update(f){m.visible=(f.level==='surface'||f.level==='window')&&f.flow<.5;}};
}

