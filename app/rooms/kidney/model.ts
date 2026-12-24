import * as T from 'three';
import {seeded, type Effect, type OrganModel, type StageApi} from '../stage';
import {buildDuct} from './duct';
import {buildFilter, buildNephron, buildWall} from './micro';
import {fitted} from './shapes';

// The kidney: HRA's left kidney (scripts/rooms/kidney.mjs), 2.2 units tall, its opening at -x, cut from pole to pole
// facing +z. The finer vessels are generated on the real pyramids; the cut face is painted here, by a shader.

export const LEVELS=['surface','blood','cut','drainage','nephron','filter','wall'] as const;

const BODY={capsule:1,cortex:1,columns:1,sinus:1,pyramids:1,papillae:1};
const gone=Object.fromEntries(Object.keys(BODY).map(k=>[k,0]));
export const MODEL:OrganModel={
 file:'kidney',
 light:{key:'#fff1de',rim:'#ffd59a'},
 parts:{
  capsule:{color:'#9c4334',roughness:.44,flesh:'#dc9a7e'},cortex:{color:'#b85a45',flesh:'#c96a50'},columns:{color:'#bd6049',flesh:'#c96a50'},
  sinus:{color:'#ecc988',kind:'thin',roughness:.6},pyramids:{color:'#96383a',flesh:'#a5454a',roughness:.5},papillae:{color:'#e8a596',flesh:'#e0968a'},
  'minor-calyces':{color:'#f0c777',kind:'thin',roughness:.4},'major-calyces':{color:'#eab95e',kind:'thin',roughness:.4},
  pelvis:{color:'#e5ad4b',kind:'vessel',roughness:.4},ureter:{color:'#e5ad4b',kind:'vessel',roughness:.42},
  artery:{color:'#cf3527',kind:'vessel',roughness:.36},vein:{color:'#4a68b0',kind:'vessel',roughness:.36},
  'artery-branches':{color:'#d8402f',kind:'vessel',roughness:.4},'vein-branches':{color:'#5474bd',kind:'vessel',roughness:.4},
 },
 view:{yaw:-.25,pitch:.08,margin:1,on:['capsule']},
 cut:{normal:[0,0,1],from:.56,to:.0},
 levels:[
  {id:'surface',look:{cortex:0,'artery-branches':0,'vein-branches':0},view:{yaw:-.42,pitch:.1,margin:1,box:[[-1.05,-1.2,-.4],[.54,1.1,.4]]}},
  {id:'blood',look:{...gone,capsule:.14,pyramids:.16,'minor-calyces':0,'major-calyces':0,pelvis:.16,ureter:.16},view:{yaw:-.3,pitch:.08,margin:.98,box:[[-.85,-1.1,-.4],[.54,1.1,.4]]}},
  {id:'cut',cut:1,look:{'artery-branches':0,'vein-branches':0},view:{yaw:-.12,pitch:.06,margin:.98,box:[[-.72,-1.1,-.4],[.54,1.1,.2]]}},
  {id:'drainage',look:{...gone,capsule:.1,pyramids:.2,papillae:1,artery:0,vein:0,'artery-branches':0,'vein-branches':0},view:{yaw:-.3,pitch:.06,margin:.98,box:[[-.95,-1.2,-.3],[.54,1.05,.3]]}},
  {id:'nephron',micro:'nephron'},{id:'filter',micro:'filter'},{id:'wall',micro:'wall'},
  // Behind the Water tab only: one collecting duct, close up.
  {id:'water',micro:'water'},
 ],
 micro:{nephron:()=>fitted(buildNephron()),filter:()=>fitted(buildFilter()),wall:()=>fitted(buildWall()),water:()=>fitted(buildDuct())},
 effects:api=>[flesh(api),travellers(api,'flow','blood','#ff5a41',150,.55),travellers(api,'back','blood','#7f9dea',110,.5),travellers(api,'drains','drainage','#ffe98f',100,.34)],
};

const NOISE=`float h1(float n){return fract(sin(n)*43758.5453);}
float h3(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.72)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
/** The tissue itself: fine rays running to the tip of each pyramid, a speckled cortex, and a softly mottled surface.
 *  It adds to the stage's own materials, where these paint a cut face in one flat colour. */
function flesh(api:StageApi):Effect{
 const axes=api.data.axes as number[][][],n=axes.length,uA={value:axes.map(a=>new T.Vector3(...a[0]))},uB={value:axes.map(a=>new T.Vector3(...a[1]))};
 const kind:Record<string,number>={capsule:0,cortex:1,columns:1,pyramids:2,papillae:2};
 for(const o of api.world.children){
  const m=o as T.Mesh,k=kind[m.userData.id as string];if(k===undefined)continue;
  const mat=m.material as T.MeshStandardMaterial,before=mat.onBeforeCompile;
  mat.onBeforeCompile=(s,r)=>{
   before.call(mat,s,r);Object.assign(s.uniforms,{uA,uB});
   s.fragmentShader=`uniform vec3 uA[${n}],uB[${n}];\n${NOISE}
vec3 tissue(vec3 p,vec3 base){
 float best=1e9,side=0.,al=0.;for(int i=0;i<${n};i++){vec3 ax=uB[i]-uA[i];float L=length(ax);ax/=L;vec3 q=p-uA[i]+ax*.1;float a=dot(q,ax),r=length(q-ax*a),d=r/max(a,.02)+max(0.,a-L)*.6;if(a>0.&&d<best){best=d;al=clamp((a-.1)/L,0.,1.3);side=atan(dot(cross(ax,vec3(0,0,1)),q),a)+float(i)*3.;}}
 float ray=n1(side*46.)*.6+n1(side*105.)*.4,grain=n3(p*46.)*.6+n3(p*95.)*.4;
${k===2?` vec3 c=mix(vec3(.80,.40,.33),base*vec3(1.,.86,.9),smoothstep(0.,.42,al));c=mix(c,base*.62,smoothstep(.72,1.05,al)*.55);return c*(.74+.5*ray)*(.94+.12*grain);`
:` vec3 c=base*(.84+.3*grain);c*=1.-.13*smoothstep(.45,.8,n1(side*34.));vec3 g=p*24.;vec3 gi=floor(g);float d2=9.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec3 o=gi+vec3(x,y,0);vec3 q=o+vec3(h3(o),h3(o+7.),.5);d2=min(d2,length(vec2(g.xy-q.xy)));}return mix(c,vec3(.50,.10,.07),.55*(1.-smoothstep(.10,.2,d2)));`}
}\n`+s.fragmentShader
    .replace('outgoingLight=uFlesh*.95;',k?'if(uCut>9.)outgoingLight=uFlesh*.9;else{vec3 v=vRest-cameraPosition;float dn=dot(v,uCutN);vec3 cp=cameraPosition+v*((uCut-dot(cameraPosition,uCutN))/dn);outgoingLight=tissue(cp,uFlesh)*.86;}':'outgoingLight=uFlesh*.95;')
    .replace('#include <color_fragment>',k?'#include <color_fragment>':'#include <color_fragment>\nfloat mo=n3(vRest*5.)*.6+n3(vRest*13.)*.4;diffuseColor.rgb*=.82+.36*mo;float ve=abs(n3(vRest*7.+n3(vRest*16.)*.9)-.5);diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.72,.55,.6),diffuseColor.rgb,smoothstep(.0,.035,ve)*.5+.5);')
    // Where two parts share a wall, the cut face of the one we are in wins.
    .replace(/\}\s*$/,`gl_FragDepth=gl_FragCoord.z${k?'-(gl_FrontFacing||uCut>9.?0.:.0006/vViewPosition.z)':''};}`);
  };
  mat.customProgramCacheKey=()=>`kidney-flesh-${k}-${m.userData.id}`;
 }
 return {};
}

/** Drops moving along the real course of the vessels, or of the urine. */
function travellers(api:StageApi,key:string,level:string,color:string,count:number,speed:number):Effect{
 const rnd=seeded(key.length*97+count),paths=(api.data[key] as number[][][]).map(p=>{const c=new T.CatmullRomCurve3(p.map(q=>new T.Vector3(...q)),false,'centripetal');return {p:c.getSpacedPoints(90),len:c.getLength()};});
 const urine=key==='drains',geo=urine?new T.SphereGeometry(.017,10,8):new T.SphereGeometry(.0155,10,7).scale(1,.5,1);
 const mat=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:urine?.55:.35,roughness:.35,depthTest:!urine,transparent:urine}),mesh=new T.InstancedMesh(geo,mat,count);if(urine)mesh.renderOrder=6;mesh.frustumCulled=false;api.world.add(mesh);
 const one=Array.from({length:count},(_,i)=>({k:i%paths.length,at:rnd(),off:new T.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).multiplyScalar(urine?.02:.036),spin:rnd()*6}));
 const o=new T.Object3D(),last=90;
 return {update(f){
  mesh.visible=f.level===level;if(!mesh.visible)return;
  const amount=.55+.45*f.flow,t=f.reduced?0:f.t;
  one.forEach((b,i)=>{
   const w=paths[b.k],u=(b.at+t*speed*(.6+.4*f.flow)/w.len)%1,x=(urine?Math.pow(u,1.5):u)*last,j=Math.min(last-1,Math.floor(x));
   // Bunched near the walls of wide vessels, single file in the finest ones; fading in and out at the ends.
   const narrow=key==='flow'?1-u:key==='back'?u:.7;
   o.position.copy(w.p[j]).lerp(w.p[j+1],x-j).addScaledVector(b.off,narrow);o.rotation.set(b.spin+t,b.spin,0);
   o.scale.setScalar(i/count<amount?Math.min(1,u*14,(1-u)*14)*(urine?1:.55+.55*narrow):0);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);});
  mesh.instanceMatrix.needsUpdate=true;
 }};
}
