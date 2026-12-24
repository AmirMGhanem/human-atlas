import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {seeded, smooth, std, tagged, tube, type MicroWorld} from '../stage';

// The ear's three microscopic levels: one turn of the cochlea cut across, the strip of hearing cells inside it, and a
// single hair cell. Original and schematic: real cells are more crowded and the channels less tidy.

const SIGNAL='#8fe9ff',ION='#ffcf70';
type P2=[number,number];
const dots=(group:T.Group,color:string,r:number,n:number)=>{const m=new T.InstancedMesh(new T.SphereGeometry(r,12,9),new T.MeshBasicMaterial({color,transparent:true}),n);m.frustumCulled=false;m.renderOrder=6;group.add(m);return m;};
const M=new T.Matrix4(),Q=new T.Quaternion(),S=new T.Vector3(),A=new T.Vector3(),B=new T.Vector3(),UP=new T.Vector3(0,1,0);
const dot=(m:T.InstancedMesh,i:number,p:T.Vector3,k:number)=>m.setMatrixAt(i,M.makeScale(k,k,k).setPosition(p));

/** A tap that reaches through see-through skins to the parts inside them. */
const through=(group:T.Group,skins:Set<string>,inside:Set<string>)=>(ray:T.Raycaster):string|null=>{
 const ids=ray.intersectObjects(group.children.filter(o=>o.userData.id),false).map(h=>h.object.userData.id as string);if(!ids.length)return null;
 for(const id of ids){if(inside.has(id))return id;if(!skins.has(id))break;}
 return ids[0];};

// ---------- one turn, cut across ----------
const R0=1.5,SWEEP=1.45;
/** Flat outline (x outwards, y up) → place in the turn, `a` radians behind the cut. */
const bend=(x:number,y:number,a:number,out=new T.Vector3())=>out.set((x+R0)*Math.cos(a)-R0,y,-(x+R0)*Math.sin(a));
/** Sweeps a closed outline round the axis and caps it at the cut. */
function swept(line:P2[],holes:P2[][]=[],{cap=.002,steps=44,a1=SWEEP,to=bend}:{cap?:number;steps?:number;a1?:number;to?:typeof bend}={}){
 const pos:number[]=[],idx:number[]=[],v=new T.Vector3();
 const side=(l:P2[])=>{const base=pos.length/3,n=l.length;for(let s=0;s<=steps;s++)for(const [x,y] of l){to(x,y,a1*s/steps,v);pos.push(v.x,v.y,v.z);}
  for(let s=0;s<steps;s++)for(let i=0;i<n;i++){const j=(i+1)%n,p=base+s*n;idx.push(p+i,p+j,p+n+i,p+j,p+n+j,p+n+i);}};
 // Outlines run anticlockwise, holes clockwise.
 const turn=(l:P2[],ccw:boolean)=>(T.ShapeUtils.area(l.map(p=>new T.Vector2(p[0],p[1])))>0)===ccw?l:[...l].reverse();
 const outer=turn(line,true),inner=holes.map(h=>turn(h,false));side(outer);for(const h of inner)side(h);
 const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(pos,3));body.setIndex(idx);body.computeVertexNormals();
 const shape=new T.Shape(outer.map(p=>new T.Vector2(p[0],p[1])));shape.holes=inner.map(h=>new T.Path(h.map(p=>new T.Vector2(p[0],p[1]))));
 const flat=new T.ShapeGeometry(shape),face=flat.clone().translate(0,0,cap+to(0,0,0,v).z),end=flat.clone();
 {const p=end.getAttribute('position'),f=flat.getAttribute('position');for(let i=0;i<p.count;i++){to(f.getX(i),f.getY(i),a1,v);p.setXYZ(i,v.x,v.y,v.z);}const ix=end.getIndex()!.array as Uint16Array;for(let i=0;i<ix.length;i+=3){const t=ix[i];ix[i]=ix[i+1];ix[i+1]=t;}end.computeVertexNormals();}
 return {body,face,end};
}
const arc=(cx:number,cy:number,rx:number,ry:number,from:number,to:number,n=30):P2[]=>Array.from({length:n+1},(_,i)=>{const a=from+(to-from)*i/n;return [cx+Math.cos(a)*rx,cy+Math.sin(a)*ry];});
/** A smooth line through a few points. */
const curve=(p:P2[],n=24):P2[]=>new T.CatmullRomCurve3(p.map(q=>new T.Vector3(q[0],q[1],0)),false,'centripetal').getPoints(n).map(q=>[q.x,q.y]);
/** A band of the given thickness along a line, thinning towards its ends when asked. */
function band(l:P2[],w:(t:number)=>number):P2[]{const up:P2[]=[],lo:P2[]=[];l.forEach((p,i)=>{const a=l[Math.max(0,i-1)],b=l[Math.min(l.length-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/d,ny=(b[0]-a[0])/d,k=w(i/(l.length-1))/2;up.push([p[0]+nx*k,p[1]+ny*k]);lo.push([p[0]-nx*k,p[1]-ny*k]);});return [...up,...lo.reverse()];}

export function buildTurn():MicroWorld{
 const group=new T.Group(),rnd=seeded(17);
 const put=(g:T.BufferGeometry,m:T.Material,id:string,order=0)=>{const o=new T.Mesh(g,m);o.userData.id=id;o.renderOrder=order;group.add(o);return o;};
 const solid=(line:P2[],holes:P2[][],color:string,face:string,id:string,o={})=>{const g=swept(line,holes,o),a=put(g.body,std(color,{side:T.DoubleSide,roughness:.6}),id),b=put(g.face,std(face,{roughness:.7,side:T.DoubleSide}),id);put(g.end,b.material as T.Material,id);return [a,b];};
 // The channel: a rounded tube in bone, with a thin shelf reaching in from the left.
 const RX=.78,RY=.74,wall=arc(0,0,RX,RY,0,2*Math.PI,72).slice(0,-1);
 const core=arc(-1.06,-.1,.15,.24,0,2*Math.PI,28).slice(0,-1);
 solid(curve([[.98,0],[.9,.5],[.52,.88],[0,.97],[-.55,.9],[-1.0,.72],[-1.3,.5],[-1.36,0],[-1.3,-.55],[-.95,-.8],[-.5,-.92],[0,-.97],[.55,-.86],[.9,-.5],[.98,0]],90).slice(0,-1).map(([x,y]):P2=>[x*(x>0?.92:.97),y*.92]),[wall,core],'#d9c08c','#ecd6a6','bone');
 // Pits of spongy bone on the cut face.
 const pit=new T.CircleGeometry(1,14),pits:number[][]=[];for(let i=0;i<400&&pits.length<46;i++){const a=rnd()*6.283,k=1.0+rnd()*.14,x=Math.cos(a)*k*.84,y=Math.sin(a)*k*.8,r=.012+rnd()*.024;if(Math.hypot(x/.875,y/.86)>1.0-r||Math.hypot(x/RX,y/RY)<1.05+r*1.3||pits.some(p=>Math.hypot(p[0]-x,p[1]-y)<p[2]+r+.015)||Math.hypot(x+1.06,(y+.1)*.7)<.24)continue;pits.push([x,y,r]);}
 const pm=new T.InstancedMesh(pit,std('#b89c6c',{roughness:.9}),pits.length);pits.forEach((p,i)=>pm.setMatrixAt(i,M.compose(A.set(p[0],p[1],.006),Q.setFromAxisAngle(A.clone().set(0,0,1),p[0]*9),S.set(p[2]*1.25,p[2]*.85,1))));pm.userData.id='bone';group.add(pm);
 // Shelf of bone, then the membrane that carries on from it to the outer wall.
 solid(band(curve([[-.8,-.04],[-.55,-.035],[-.26,-.045]],16),t=>.15-.085*t),[],'#e6d5ac','#f3e7c9','bone',{cap:.006});
 solid(band(curve([[-.52,.05],[-.38,.115],[-.27,.09]],14),t=>.05+.07*Math.sin(Math.PI*Math.min(1,t*1.1))),[],'#e9b9a4','#f0c9b6','tectorial',{cap:.008});
 // Outer wall: a cushion, and the red strip that keeps the middle channel charged.
 const o=(a:number,k:number):P2=>[Math.cos(a)*RX*k,Math.sin(a)*RY*k];
 solid([...arc(0,0,RX*.998,RY*.998,-.52,.9,26),...curve([o(.9,.93),o(.6,.86),o(.2,.83),o(-.08,.76),o(-.2,.79),o(-.38,.93)],22)],[],'#d9b08c','#e7c6a6','stria',{cap:.004});
 solid([...arc(0,0,RX*.865,RY*.865,.03,.62,18),...arc(0,0,RX*.79,RY*.79,.6,.05,18)],[],'#c8434a','#d95a58','stria',{cap:.009});
 // The three channels, filled with tinted fluid.
 const fluid=(line:P2[],color:string,deep:string,id:string)=>{const g=swept(line);put(g.face,new T.MeshStandardMaterial({color,transparent:true,opacity:.17,roughness:.3,depthWrite:false}),id,3);put(g.body,std(deep,{side:T.DoubleSide,roughness:.42}),id);put(g.end,std(deep,{side:T.DoubleSide}),id);};
 const K=.985,rei:P2[]=curve([[-.4,.15],[.02,.34],o(.92,.93)],20);
 fluid([...rei.map(([x,y]):P2=>[x-.008,y+.016]),...arc(0,0,RX*K,RY*K,.98,Math.PI-.06,40),[-.52,.085],[-.45,.13]],'#7db8ff','#2c66b8','scala-vestibuli');
 fluid([[-.36,.12],...rei.slice(1).map(([x,y]):P2=>[x+.008,y-.016]),...arc(0,0,RX*.772,RY*.772,.7,-.02,16),[.55,-.06],[.2,-.055],[-.2,-.02],[-.27,.05]],'#b79bff','#5f3fb0','scala-media');
 fluid([[-.74,-.125],[-.5,-.1],[-.26,-.085],[.1,-.1],[.6,-.115],...arc(0,0,RX*K,RY*K,-.42,-Math.PI+.17,44)],'#63d8c6','#1d8a80','scala-tympani');
 // Thin roof of the middle channel.
 solid(band(rei,()=>.016),[],'#f3c3cd','#ffd9df','reissner',{cap:.012});
 // Moving parts: the membrane, the strip of cells on it and the soft flap above. Bent each frame by the travelling wave.
 const movers:{g:T.BufferGeometry;rest:Float32Array;a:Float32Array;k:Float32Array}[]=[];
 const mover=(line:P2[],color:string,face:string,id:string,cap:number,extra:T.MeshStandardMaterialParameters={})=>{const g=swept(line,[],{cap,steps:72});for(const [x,m] of [[g.body,std(color,{side:T.DoubleSide,roughness:.4,...extra})],[g.face,std(face,{side:T.DoubleSide,...extra})]] as [T.BufferGeometry,T.Material][]){put(x,m,id);const p=x.getAttribute('position'),rest=Float32Array.from(p.array),n=p.count,a=new Float32Array(n),k=new Float32Array(n);for(let i=0;i<n;i++){const X=rest[i*3],Z=rest[i*3+2];a[i]=x===g.face?0:Math.atan2(-Z,X+R0);const fx=Math.hypot(X+R0,Z)-R0;k[i]=Math.sin(Math.PI*Math.min(1,Math.max(0,(fx+.27)/.88)));}movers.push({g:x,rest,a,k});}};
 mover(band(curve([[-.28,-.055],[.15,-.07],[.62,-.085]],20),t=>.034-.01*Math.sin(Math.PI*t)),'#f0a048','#ffc173','basilar',.012);
 mover([...curve([[-.27,-.036],[-.2,.045],[-.06,.12],[.1,.125],[.24,.07],[.36,-.035]],24),[.36,-.058],[-.05,-.045]],'#d85f74','#ee8494','inner-hair',.014);
 mover(band(curve([[-.36,.125],[-.18,.155],[0,.182],[.17,.17]],18),t=>.02+.055*Math.sin(Math.PI*Math.min(1,.15+t*.8))),'#8fcbe4','#b4e2f3','tectorial',.016);
 // On the cut face, the hearing cells themselves: one inner, three outer, and the small tunnel between.
 const riders:T.Mesh[]=[],ride=(g:T.BufferGeometry,c:string,id:string,x:number,y:number,z=.022,lean=0)=>{const q=put(g,std(c,{roughness:.35}),id);q.position.set(x,y,z);q.rotation.z=lean;q.userData.y=y;riders.push(q);};
 const cell=(r:number,h:number)=>new T.CapsuleGeometry(r,h,5,12).scale(1,1,.5);
 ride(cell(.019,.055),'#ff8a5c','inner-hair',-.115,.058,.024,-.3);for(let i=0;i<3;i++)ride(cell(.0125,.062),'#ffc35a','outer-hair',.115+i*.05,.052-i*.012,.024,.12);
 ride(new T.CapsuleGeometry(.008,.13,4,8),'#7fa6ee','pillars',-.035,.028,.026,-.38);ride(new T.CapsuleGeometry(.008,.13,4,8),'#7fa6ee','pillars',.045,.026,.026,.42);
 // Nerve: cell bodies in the bony core, fibres through the shelf to the hearing cells.
 const nerve=std('#f0cf62',{roughness:.4}),body=new T.InstancedMesh(new T.SphereGeometry(.043,14,10),nerve,64),v=new T.Vector3();for(let i=0;i<64;i++){const s=i<11?0:.05+rnd()*1.25,a=i*2.4,r=Math.sqrt((i%11+.5)/11);bend(-1.06+Math.cos(a)*r*.095,-.1+Math.sin(a)*r*.18,s,v);if(!s)v.z=.012-rnd()*.012;body.setMatrixAt(i,M.makeScale(1,1,1).setPosition(v));}body.userData.id='ganglion';group.add(body);
 const lines:T.CatmullRomCurve3[]=[];for(let i=0;i<16;i++){const s=i*.085,y=-.03-rnd()*.07,pts=[bend(-1.02,y-.04,s),bend(-.84,-.045,s),bend(-.55,-.03,s),bend(-.3,-.03,s),bend(-.2,.02,s)].map(p=>{p.z+=.018;return p;});const c=new T.CatmullRomCurve3(pts);lines.push(c);const m=new T.Mesh(new T.TubeGeometry(c,26,.0085,7),nerve);m.userData.id='ganglion';group.add(m);}
 const sig=dots(group,SIGNAL,.017,24);
 // Drops of fluid, nudged along by each push of the stirrup.
 const drops=[dots(group,'#d7ebff',.014,30),dots(group,'#cffff4',.014,30)],seat=Array.from({length:60},(_,i)=>{const top=i<30,a=top?.75+rnd()*1.75:-.75-rnd()*1.75,k=.3+.5*rnd();return [Math.cos(a)*RX*k*.9,top?Math.max(.42,Math.sin(a)*RY*k+.18):Math.min(-.24,Math.sin(a)*RY*k-.12),rnd()*1.2];});
 return {group,box:new T.Box3(new T.Vector3(-1.3,-.88,-.5),new T.Vector3(.95,.9,0)),yaw:.34,pitch:.2,margin:.84,...tagged(group),
  update(f){
   const t=f.reduced?0:f.t*4.2,amp=f.reduced?0:.052;
   for(const m of movers){const p=m.g.getAttribute('position') as T.BufferAttribute,arr=p.array as Float32Array;for(let i=0;i<m.a.length;i++)arr[i*3+1]=m.rest[i*3+1]+m.k[i]*amp*Math.sin(m.a[i]*8.5+t);p.needsUpdate=true;}
   for(const q of riders)q.position.y=q.userData.y+Math.sin(Math.PI*Math.min(1,(q.position.x+.27)/.88))*amp*Math.sin(t);
   for(let i=0;i<24;i++){const s=((f.reduced?0:f.t*.45)+i/24)%1,c=lines[(i*7)%lines.length];c.getPoint(1-s,A);A.z+=.014;dot(sig,i,A,smooth(0,.1,s)*(1-smooth(.88,1,s)));}
   seat.forEach((q,i)=>{const push=(i<30?1:-1)*(f.reduced?0:.07*Math.sin(t+q[2]*2));bend(q[0],q[1],Math.max(0,q[2]+push),A);A.z+=.02;dot(drops[i<30?0:1],i%30,A,1);});
   sig.instanceMatrix.needsUpdate=drops[0].instanceMatrix.needsUpdate=drops[1].instanceMatrix.needsUpdate=true;
  }};
}

// ---------- the strip of hearing cells ----------
const ROOF=.16;
export function buildCorti():MicroWorld{
 const group=new T.Group(),rnd=seeded(23),COLS=11,GAP=.142,z0=-(COLS-1)/2*GAP,D=.8;
 const u={uWave:{value:0},uAmp:{value:0}};
 // One shader rule bends the whole strip: up and down with the wave, and the hairs sideways as they meet the flap above.
 const live=<M2 extends T.Material>(m:M2,hair=false)=>{m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader='uniform float uWave,uAmp;\n'+s.vertexShader.replace('#include <project_vertex>',`vec4 wp=vec4(transformed,1.);
#ifdef USE_INSTANCING
wp=instanceMatrix*wp;
#endif
float sw=sin(wp.z*3.4+uWave),lift=smoothstep(-.8,.3,wp.x)*(1.-smoothstep(.75,1.15,wp.x));wp.y+=sw*lift*uAmp;${hair?`wp.x+=sw*uAmp*1.1*clamp((wp.y-${ROOF})/.1,0.,1.2);`:''}
vec4 mvPosition=modelViewMatrix*wp;gl_Position=projectionMatrix*mvPosition;`);};m.customProgramCacheKey=()=>'corti'+hair;return m;};
 const mats={inner:live(std('#ef7a5e',{roughness:.36})),outer:live(std('#f2ac4c',{roughness:.36})),nuc:live(std('#8a4fa0',{roughness:.4})),pillar:live(std('#6f93d8',{roughness:.38})),cup:live(std('#62b7ab',{roughness:.42})),hensen:live(std('#8d80c9',{roughness:.45})),left:live(std('#b98fb8',{roughness:.45})),mem:live(std('#e9964a',{roughness:.5,side:T.DoubleSide})),fibre:live(std('#f7bd77',{roughness:.45})),nerve:live(std('#f3d35f',{roughness:.35})),hair:live(std('#fff3cf',{roughness:.3,emissive:'#000000'}),true),roof:live(std('#8f9bd6',{roughness:.45,side:T.DoubleSide})),bone:std('#e6d2a4',{roughness:.7,side:T.DoubleSide})};
 const add=(g:T.BufferGeometry,m:T.Material,id:string)=>{const o=new T.Mesh(g,m);o.userData.id=id;o.frustumCulled=false;group.add(o);return o;};
 const many=(g:T.BufferGeometry,m:T.Material,id:string,at:T.Matrix4[])=>{const o=new T.InstancedMesh(g,m,at.length);at.forEach((x,i)=>o.setMatrixAt(i,x));o.userData.id=id;o.frustumCulled=false;group.add(o);return o;};
 const place=(x:number,y:number,z:number,s:[number,number,number]=[1,1,1],lean=0)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),lean),new T.Vector3(...s));
 const cols=(f:(z:number,i:number)=>T.Matrix4)=>Array.from({length:COLS},(_,i)=>f(z0+i*GAP,i));
 /** Pulls a flat outline along the strip, with rounded edges. */
 const slab=(l:P2[],depth:number)=>{const g=swept(l,[],{cap:0,steps:20,a1:depth,to:(x,y,a,out=new T.Vector3())=>out.set(x,y,depth/2-a)});const all=mergeGeometries([g.body,g.face,g.end].map(q=>{q.deleteAttribute('uv');return q;}));return all;};
 // Floor: the vibrating membrane, its stretched fibres, and the bony shelf it hangs from.
 add(slab(band(curve([[-.82,-.665],[0,-.675],[1.12,-.69]],30),()=>.045),D*2),mats.mem,'basilar');
 {const at:T.Matrix4[]=[];for(let i=0;i<46;i++)at.push(new T.Matrix4().compose(new T.Vector3(.15,-.725,-D+.03+i*(D*2-.06)/45),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2-.013),new T.Vector3(1,1,1)));many(new T.CylinderGeometry(.0125,.0125,1.88,7),mats.fibre,'basilar',at);}
 add(slab(curve([[-1.32,-.78],[-1.0,-.76],[-.8,-.7],[-.79,-.63],[-.86,-.5],[-1.06,-.3],[-1.12,0],[-1.05,.2],[-1.14,.33],[-1.32,.36]],40),D*2),mats.bone,'bone');
 // Cells that line the slope beside the inner row.
 many(new T.CapsuleGeometry(.062,.5,4,12),mats.left,'supporting',Array.from({length:3*COLS},(_,i)=>{const r=i%3,z=z0+Math.floor(i/3)*GAP+(r%2)*GAP/2;return place(-.86+r*.125,-.47+r*.075,z,[1,.62+r*.24,1],-.34+r*.09);}));
 // The tunnel: two rows of stiff pillars leaning on each other.
 const pil=(pts:number[][],w:number)=>tube(pts,w,14,8);
 {const a=pil([[-.27,-.63,0],[-.23,-.42,0],[-.1,-.08,0],[-.02,.1,0]],.026),b=pil([[.25,-.63,0],[.21,-.42,0],[.1,-.08,0],[.045,.09,0]],.026),foot=new T.SphereGeometry(.058,12,7);
  const twice=Array.from({length:COLS*2-1},(_,i)=>place(0,0,z0+i*GAP/2));many(a,mats.pillar,'pillars',twice);many(b,mats.pillar,'pillars',twice);
  many(foot,mats.pillar,'pillars',Array.from({length:(COLS*2-1)*2},(_,i)=>place(i%2?.25:-.27,-.625,z0+Math.floor(i/2)*GAP/2,[1.15,.55,.75])));
  many(new T.CapsuleGeometry(.036,.1,5,12),mats.pillar,'pillars',twice.map((_,i)=>place(.01,.13,z0+i*GAP/2,[1,1,.95],Math.PI/2)));}
 // Inner hair cells: one row, shaped like small flasks.
 const flask=new T.LatheGeometry([[0,-.27],[.045,-.262],[.08,-.225],[.09,-.16],[.078,-.07],[.056,.03],[.05,.1],[.058,.15],[.055,.165],[0,.17]].map(p=>new T.Vector2(p[0],p[1])),22);flask.computeVertexNormals();
 const IX=-.235,LEAN=.24;many(flask,mats.inner,'inner-hair',cols(z=>place(IX-.03,-.01,z,[1,1,1],-LEAN*.6)));
 // Outer hair cells: three rows, neat cylinders, each held in the cup of a supporting cell.
 const OX=[.27,.455,.64],can=new T.LatheGeometry([[0,-.21],[.032,-.205],[.05,-.18],[.053,-.13],[.05,0],[.05,.13],[.055,.16],[0,.165]].map(p=>new T.Vector2(p[0],p[1])),18);can.computeVertexNormals();
 const outer=OX.flatMap((x,r)=>cols(z=>place(x,-.005,z+(r%2)*GAP/2,[1,1,1],.13)));many(can,mats.outer,'outer-hair',outer);
 many(new T.LatheGeometry([[0,-.43],[.036,-.43],[.052,-.38],[.042,-.27],[.04,-.12],[.052,-.03],[.062,.03],[.05,.035],[0,-.02]].map(p=>new T.Vector2(p[0],p[1])),16),mats.cup,'supporting',OX.flatMap((x,r)=>cols(z=>place(x+.03,-.215,z+(r%2)*GAP/2))));
 many(pil([[.04,-.24,0],[.085,-.1,.03],[.075,.06,.05],[.03,.15,.055]],.0095),mats.cup,'supporting',OX.flatMap((x,r)=>cols(z=>place(x,0,z+(r%2)*GAP/2))));
 // Rounded cells that close the strip on the outside.
 {const at:T.Matrix4[]=[];for(let r=0;r<3;r++)for(let i=0;i<COLS;i++){const z=z0+i*GAP+(r%2)*GAP/2;at.push(place([.83,.95,1.07][r],[-.27,-.38,-.5][r],z,[.95,[4.3,3.2,2.0][r]*.92,1],[.1,.2,.3][r]));}many(new T.SphereGeometry(.082,16,12),mats.hensen,'supporting',at);}
 // The tiled lid the hairs poke through.
 add(slab(band(curve([[-.36,.158],[0,.166],[.4,.166],[.78,.12]],30),t=>.026*Math.sin(Math.PI*(.08+.84*t))**.4),D*2-.04),mats.roof,'supporting');
 // Hairs: short rows on the inner cells, a wide V on each outer cell, tallest at the outer edge.
 {const at:T.Matrix4[]=[],one=(x:number,z:number,h:number)=>at.push(place(x,ROOF+.012+h/2,z,[1,h,1]));
  cols(z=>{for(let r=0;r<3;r++)for(let i=0;i<7;i++)one(IX-.012+r*.022,z+(i-3)*.0165,[.045,.068,.098][r]);return M;});
  OX.forEach((x,r)=>cols(z=>{for(let q=0;q<3;q++)for(let i=0;i<9;i++){const k=(i-4)/4;one(x-.022+.018*q+.036*(1-Math.abs(k)),z+(r%2)*GAP/2+k*.05,[.042,.064,.092][q]);}return M;}));
  many(new T.CapsuleGeometry(.0074,1,1,6).scale(1,.92,1),mats.hair,'hair-bundle',at);}
 // The soft flap resting over the hairs.
 const flap=slab(band(curve([[-1.08,.3],[-.8,.37],[-.4,.345],[0,.335],[.42,.335],[.8,.3]],40),t=>.03+.1*Math.sin(Math.PI*(.12+.76*t))),D*2-.06);
 const gel=new T.MeshStandardMaterial({color:'#6fd3f5',transparent:true,opacity:.3,roughness:.2,depthWrite:false,side:T.DoubleSide});add(flap.translate(0,.045,0),live(gel),'tectorial').renderOrder=4;
 // Nerve endings: most go to the inner row; a few cross the tunnel to the outer rows.
 const runs:T.CatmullRomCurve3[]=[],wire=(pts:number[][],r:number)=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],p[1],p[2])));add(new T.TubeGeometry(c,18,r,6),mats.nerve,'nerve-ending');return c;};
 cols((z,i)=>{for(const k of [-1,0,1])runs.push(wire([[IX-.09+k*.02,-.27,z+k*.028],[IX-.12,-.38,z+k*.03],[-.55,-.555,z+k*.02],[-.8,-.565,z],[-1.3,-.575,z+rnd()*.02]],.0105));
  if(i%2)wire([[-.5,-.56,z],[-.2,-.44,z+.05],[.06,-.36,z+.06],[.3,-.3,z+.05],[OX[(i>>1)%3]-.03,-.2,z+.03]],.0075);return M;});
 many(new T.SphereGeometry(.021,12,9),mats.nerve,'nerve-ending',Array.from({length:COLS*3},(_,i)=>place(IX-.085+(i%3-1)*.02,-.262,z0+Math.floor(i/3)*GAP+(i%3-1)*.03,[1,.8,1])));
 const sig=dots(group,SIGNAL,.02,30);
 return {group,box:new T.Box3(new T.Vector3(-1.05,-.72,-.4),new T.Vector3(1.05,.45,.7)),yaw:.4,pitch:.22,margin:1.0,...tagged(group),pick:through(group,new Set(['tectorial']),new Set(['hair-bundle'])),
  update(f){
   const t=f.reduced?0:f.t;u.uWave.value=t*3.6;u.uAmp.value=f.reduced?0:.034;
   for(let i=0;i<30;i++){const s=(t*.5+i*.618)%1,k=(i*7)%runs.length;runs[k].getPoint(s,A);A.y+=.02;A.z+=.008;
    // A cell fires when the wave lifts its place.
    const z=z0+Math.floor(k/3)*GAP;dot(sig,i,A,smooth(0,.08,s)*(1-smooth(.85,1,s))*(.35+.65*Math.max(0,Math.sin(z*3.4+u.uWave.value-s*4))));}
   sig.instanceMatrix.needsUpdate=true;
  }};
}

// ---------- one inner hair cell ----------
export function buildHair():MicroWorld{
 const group=new T.Group(),rnd=seeded(41);
 const add=(g:T.BufferGeometry,m:T.Material,id:string,x=0,y=0,z=0,o=0)=>{const q=new T.Mesh(g,m);q.position.set(x,y,z);q.userData.id=id;q.renderOrder=o;group.add(q);return q;};
 const lathe=(l:P2[],n=48)=>{const g=new T.LatheGeometry(curve(l,40).map(p=>new T.Vector2(Math.max(0,p[0]),p[1])),n);g.computeVertexNormals();return g;};
 // Cell body: a flask, see-through so its working parts show.
 const OUT:P2[]=[[.002,-.83],[.13,-.815],[.25,-.73],[.31,-.58],[.3,-.4],[.235,-.18],[.19,.02],[.2,.17],[.245,.27],[.25,.3]];
 const inside=(y:number)=>{for(let i=0;i<OUT.length-1;i++)if(y>=OUT[i][1]&&y<=OUT[i+1][1]){const t=(y-OUT[i][1])/(OUT[i+1][1]-OUT[i][1]);return OUT[i][0]+(OUT[i+1][0]-OUT[i][0])*t;}return .1;};
 const skin=add(lathe(OUT,64),new T.MeshStandardMaterial({color:'#f08a6c',transparent:true,opacity:.3,roughness:.12,depthWrite:false,side:T.FrontSide,envMapIntensity:1.4}),'inner-hair',0,0,0,4);
 add(skin.geometry,new T.MeshStandardMaterial({color:'#8c3f3c',side:T.BackSide,roughness:.7,envMapIntensity:.5}),'inner-hair');
 // Neighbours holding it in place, only hinted at.
 const pale=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uC:{value:new T.Color('#9db7ff')}},vertexShader:'varying vec3 vN,vV;void main(){vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}',fragmentShader:`uniform vec3 uC;varying vec3 vN,vV;void main(){float e=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.4);gl_FragColor=vec4(uC
,.03+.42*e);
#include <colorspace_fragment>
}`});
 for(const s of [-1,1])add(lathe([[.002,-.98],[.12,-.96],[.17,-.8],[.13,-.5],[.15,-.2],[.21,.05],[.21,.22],[.17,.29],[.002,.3]],32),pale,'supporting',s*.47,0,-.12,5);
 // Lid and hairs.
 add(new T.CylinderGeometry(.25,.225,.055,56),std('#f7c9a8',{roughness:.4}),'inner-hair',0,.3,0);
 add(new T.TorusGeometry(.25,.021,12,64).rotateX(Math.PI/2),std('#e79f7e',{roughness:.4}),'inner-hair',0,.313,0);
 const ROWS=3,PER=11,H=[.2,.345,.52],stem=new T.LatheGeometry([[0,0],[.0085,.004],[.0095,.035],[.0185,.1],[.0205,.5],[.0205,.95],[.017,.985],[.009,1],[0,1.002]].map(p=>new T.Vector2(p[0],p[1])),12);stem.computeVertexNormals();
 const hairs=new T.InstancedMesh(stem,std('#ffffff',{roughness:.28}),ROWS*PER),links=new T.InstancedMesh(new T.CylinderGeometry(.0042,.0042,1,6),std('#5fd9e8',{roughness:.3,emissive:'#2fb6c6'}),(ROWS-1)*PER),gates=new T.InstancedMesh(new T.SphereGeometry(.0105,10,8),std('#ffb347',{roughness:.3}),(ROWS-1)*PER);
 {const c=['#e8b98f','#f5d8ae','#fff3da'].map(x=>new T.Color(x));for(let i=0;i<ROWS*PER;i++)hairs.setColorAt(i,c[Math.floor(i/PER)]);}hairs.userData.id='hair-bundle';links.userData.id='tip-links';gates.userData.id='tip-links';hairs.frustumCulled=links.frustumCulled=gates.frustumCulled=false;group.add(hairs,links,gates);
 const foot=(r:number,i:number,o:T.Vector3)=>{const k=(i-(PER-1)/2)/((PER-1)/2);return o.set(k*.185,.327,.075-r*.062-.045*(1-k*k)+.02);};
 const tip=(r:number,i:number,bend:number,up:number,o:T.Vector3)=>{foot(r,i,o);const w=bend*(1-.1*r);o.y+=Math.cos(w)*H[r]*up;o.z+=-Math.sin(w)*H[r]*up;return o;};
 // Engine rooms: many near the top and around the foot.
 const mito=std('#f2914f',{roughness:.35}),mg=new T.CapsuleGeometry(.021,.062,5,12),MN=40,mi=new T.InstancedMesh(mg,mito,MN);
 for(let i=0;i<MN;i++){const y=i<20?.2-rnd()*.22:-.36-rnd()*.3,a=i*2.4,r=inside(y)*(.45+.35*rnd());mi.setMatrixAt(i,M.compose(A.set(Math.cos(a)*r,y,Math.sin(a)*r),Q.setFromEuler(new T.Euler(rnd()*.9-.45,0,rnd()*.9-.45)),S.set(1,1,1)));}mi.userData.id='mitochondria';group.add(mi);
 add(new T.SphereGeometry(.142,32,24),std('#7d5cb8',{roughness:.35}),'nucleus',0,-.2,0);add(new T.SphereGeometry(.05,18,14),std('#c7a3f0',{roughness:.4}),'nucleus',.05,-.16,.1);
 // Message stations at the foot: a dark ribbon wrapped in bubbles, facing a nerve ending.
 const yb=(x:number)=>-.815+.62*x*x*1.9,ST:number[][]=[[-.17,.13],[0,.2],[.17,.13],[-.1,-.1],[.11,-.09]],ribbon=std('#4b2f63',{roughness:.4}),bub=std('#ffe2a6',{roughness:.3}),nerve=std('#f3d35f',{roughness:.35}),wires:T.CatmullRomCurve3[]=[];
 const bubbles=new T.InstancedMesh(new T.SphereGeometry(.0135,10,8),bub,ST.length*16);let b=0;
 ST.forEach(([x,z])=>{const y=yb(Math.hypot(x,z)),n=new T.Vector3(x*1.3,-.35,z*1.3).normalize(),base=new T.Vector3(x,y,z);
  add(new T.SphereGeometry(.03,16,12).scale(.62,1.25,.62),ribbon,'synapse',x-n.x*.07,y-n.y*.07,z-n.z*.07);
  for(let i=0;i<16;i++){const a=i*2.4,h=(i+.5)/16*2-1,r=Math.sqrt(1-h*h)*.052;bubbles.setMatrixAt(b++,M.makeScale(1,1,1).setPosition(x-n.x*.07+Math.cos(a)*r,y-n.y*.07+h*.055,z-n.z*.07+Math.sin(a)*r));}
  const cup=add(new T.SphereGeometry(.066,24,16).scale(1,.62,1),nerve,'nerve-ending',base.x+n.x*.052,base.y+n.y*.052,base.z+n.z*.052);cup.quaternion.setFromUnitVectors(UP,A.copy(n).negate());
  const c=new T.CatmullRomCurve3([base.clone().addScaledVector(n,.06),base.clone().addScaledVector(n,.17),new T.Vector3(x*1.1,-1.14,z*.8),new T.Vector3(x*.55-.05,-1.42,z*.4),new T.Vector3(x*.4-.1,-1.75,z*.3)]);wires.push(c);add(new T.TubeGeometry(c,34,.0215,10),nerve,'nerve-ending');});
 bubbles.userData.id='synapse';group.add(bubbles);
 const ions=dots(group,ION,.0165,34),msg=dots(group,'#ffe2a6',.012,20),sig=dots(group,SIGNAL,.027,15);
 const base=tagged(group),look=through(group,new Set(['inner-hair','supporting']),new Set(['nucleus','mitochondria','synapse','nerve-ending']));
 return {group,box:new T.Box3(new T.Vector3(-.4,-1.12,-.3),new T.Vector3(.42,.95,.3)),yaw:.62,pitch:.2,margin:.92,...base,
  pick(ray){
   // The threads are too fine for a finger: the tips of the shorter hairs count as them.
   const h=ray.intersectObjects([hairs,links,gates],false)[0];if(h){const row=Math.floor((h.instanceId??0)/PER);return h.object!==hairs||(row<ROWS-1&&h.point.y>.327+H[row]*.72)?'tip-links':'hair-bundle';}
   return look(ray);},
  focus(id){base.focus(id);if(id!=='tip-links')(links.material as T.MeshStandardMaterial).emissiveIntensity=.5;},
  update(f){
   const t=f.reduced?0:f.t,sway=f.reduced?.1:Math.sin(t*2.3),bendNow=.05+.2*sway,open=smooth(.0,.7,sway);
   for(let r=0;r<ROWS;r++)for(let i=0;i<PER;i++){foot(r,i,A);const w=bendNow*(1-.1*r);hairs.setMatrixAt(r*PER+i,M.compose(A,Q.setFromAxisAngle(S.set(1,0,0),-w),B.set(1,H[r],1)));}
   // Each link runs from a hair's tip up to the side of the taller one behind it, and tightens as they lean over.
   for(let r=0;r<ROWS-1;r++)for(let i=0;i<PER;i++){const k=r*PER+i;tip(r,i,bendNow,.985,A);tip(r+1,i,bendNow,(H[r]+.075+.012*open)/H[r+1],B);B.z+=.02;const len=B.distanceTo(A);Q.setFromUnitVectors(UP,S.copy(B).sub(A).normalize());A.add(B).multiplyScalar(.5);links.setMatrixAt(k,M.compose(A,Q,S.set(1,len,1)));tip(r,i,bendNow,1.0,A);const g=1+.7*open;gates.setMatrixAt(k,M.makeScale(g,g*.7,g).setPosition(A));}
   hairs.instanceMatrix.needsUpdate=links.instanceMatrix.needsUpdate=gates.instanceMatrix.needsUpdate=true;
   // Charged particles slip in at the tips while the links are tight, then drift down through the cell.
   for(let i=0;i<34;i++){const s=(t*.32+i*.618)%1,r=i%2,h=(i*5)%PER;tip(r,h,bendNow,1,A);
    if(s<.25){const k=s/.25;A.y+=(1-k)*.24;A.x+=Math.sin(i*4)*.12*(1-k);A.z+=.1*(1-k);}
    else{const k=(s-.25)/.75;foot(r,h,B);if(k<.35)A.lerp(B,k/.35);else{const q=(k-.35)/.65,yy=.3-q*.85,rad=inside(yy)*.6,a=i*2.4;A.set(B.x+(Math.cos(a)*rad-B.x)*smooth(0,.4,q),yy,B.z+(Math.sin(a)*rad-B.z)*smooth(0,.4,q));}}
    dot(ions,i,A,smooth(0,.05,s)*(1-smooth(.9,1,s))*(s<.25?.35+.75*open:1));}
   // Bubbles spill into the gap, and a signal leaves along the nerve.
   for(let i=0;i<20;i++){const [x,z]=ST[i%5],y=yb(Math.hypot(x,z)),s=(t*.9+i*.29)%1;A.set(x*1.3,-.35,z*1.3).normalize();B.set(x,y,z).addScaledVector(A,-.02+.045*s);B.x+=Math.sin(i*3)*.03;B.z+=Math.cos(i*5)*.03;dot(msg,i,B,open*(1-smooth(.7,1,s)));}
   for(let i=0;i<15;i++){const s=(t*.55+i/15)%1;wires[i%5].getPoint(s,A);dot(sig,i,A,1.15*smooth(0,.08,s)*(1-smooth(.85,1,s)));}
   ions.instanceMatrix.needsUpdate=msg.instanceMatrix.needsUpdate=sig.instanceMatrix.needsUpdate=true;
  }};
}
