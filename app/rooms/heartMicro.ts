import * as T from 'three';
import type {BeatState} from './beat';
import type {Tappable} from './heartScene';

// The two microscopic levels: a block of the heart wall, and the muscle cells inside it. Original, procedural and
// schematic (no scan data): proportions are widened so every layer can be seen, and the room's text says so.

export interface Micro {group:T.Group;box:T.Box3;yaw:number;pitch:number;margin:number;
 update:(t:number,b:BeatState,dt:number,playing:boolean)=>void;focus:(id:Tappable|null)=>void;pick:(r:T.Raycaster)=>Tappable|null}

let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const CYAN=new T.Color('#2fb6c6');
const std=(color:string,o:T.MeshStandardMaterialParameters={})=>new T.MeshStandardMaterial({color,roughness:.5,envMapIntensity:.8,...o});
/** Focus = a cyan glow on everything carrying that id; picks return the id of the nearest hit. */
function tagged(group:T.Group){
 const each=(f:(m:T.Mesh,id:Tappable)=>void)=>group.traverse(o=>{const m=o as T.Mesh;if(m.isMesh&&m.userData.id)f(m,m.userData.id);});
 return {
  focus:(id:Tappable|null)=>each((m,mid)=>{const x=m.material as T.MeshStandardMaterial;x.emissive?.copy(CYAN);x.emissiveIntensity=mid===id?.38:0;}),
  pick:(r:T.Raycaster):Tappable|null=>{const list:T.Object3D[]=[];each(m=>list.push(m));return r.intersectObjects(list,false)[0]?.object.userData.id??null;},
 };
}

/** A slab of wall seen from its corner: epicardium on top with a coronary artery in its fat, sheets of muscle whose
 *  direction turns with depth, endocardium below facing the blood. */
export function buildWall():Micro{
 seed=11;const group=new T.Group(),W=1.5,D=1.05;
 const sheet=(y:number,th:number,color:string,id:Tappable,wave:number,rough=.4)=>{
  const g=new T.BoxGeometry(W,th,D,48,3,34),p=g.getAttribute('position');
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+wave*(Math.sin(p.getX(i)*7+y)*.6+Math.cos(p.getZ(i)*9)*.4));
  g.computeVertexNormals();const m=new T.Mesh(g,std(color,{roughness:rough}));m.position.y=y;m.userData.id=id;group.add(m);return m;
 };
 const epi=sheet(.64,.03,'#e3a78f','epicardium',.008,.25);
 const fat=sheet(.49,.15,'#dfb75a','epicardium',.012,.6);
 const endo=sheet(-.6,.035,'#dba596','endocardium',.008,.2);
 // The coronary artery and vein run in the fat, and drop branches into the muscle.
 const vessel=(pts:number[][],r:number,color:string,id:Tappable='capillary')=>{const m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p as [number,number,number]))),40,r,12),std(color,{roughness:.35}));m.userData.id=id;group.add(m);return m;};
 const vessels=[
  vessel([[-.752,.5,.2],[-.3,.51,.3],[.2,.5,.22],[.752,.5,.3]],.052,'#d8402f','coronary-arteries'),
  vessel([[-.752,.5,.02],[-.2,.5,.1],[.3,.5,.0],[.752,.5,.12]],.044,'#4a6fc4','cardiac-veins'),
  vessel([[-.2,.5,.28],[-.16,.3,.44],[-.24,0,.53],[-.12,-.35,.535]],.024,'#d8402f'),
  vessel([[.42,.5,.24],[.46,.25,.42],[.36,-.05,.53],[.44,-.4,.535]],.022,'#d8402f'),
 ];
 // Muscle: twelve sheets of fibres. From outside to inside the fibre angle turns by about 120°.
 const LAYERS=12,PER=22,fibre=new T.CapsuleGeometry(.028,1,3,8);fibre.rotateZ(Math.PI/2);
 const sheets:{mesh:T.InstancedMesh;y:number;i:number}[]=[];
 for(let l=0;l<LAYERS;l++){
  const f=l/(LAYERS-1),y=.4-f*.9,ang=(60-120*f)*Math.PI/180,mat=std(new T.Color('#9c2f27').lerp(new T.Color('#b84a3c'),(l%2)*.5+rnd()*.15).getStyle());
  // Fibres are longer than the block and trimmed to it, so the sides show clean cut ends.
  mat.onBeforeCompile=s=>{s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');s.fragmentShader='varying vec3 vW;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`if(abs(vW.x)>${(W/2).toFixed(3)}||abs(vW.z)>${(D/2).toFixed(3)})discard;`).replace('#include <opaque_fragment>','if(!gl_FrontFacing)outgoingLight=vec3(.62,.2,.16);\n#include <opaque_fragment>');};
  mat.customProgramCacheKey=()=>'fibre';mat.side=T.DoubleSide;
  const mesh=new T.InstancedMesh(fibre,mat,PER),m=new T.Matrix4(),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),ang),dir=new T.Vector3(Math.sin(ang),0,Math.cos(ang));
  for(let i=0;i<PER;i++)mesh.setMatrixAt(i,m.compose(dir.clone().multiplyScalar((i-(PER-1)/2)*.092).add(new T.Vector3(0,(rnd()-.5)*.02,0)),q,new T.Vector3(2.2,1.28+rnd()*.2,1.45)));
  mesh.position.y=y;mesh.userData.id='myocardium';mesh.computeBoundingSphere();group.add(mesh);sheets.push({mesh,y,i:l});
 }
 const base=new Map<T.Object3D,number>([epi,fat,endo,...vessels].map(m=>[m as T.Object3D,m.position.y]));
 return {group,box:new T.Box3(new T.Vector3(-W/2,-.68,-D/2),new T.Vector3(W/2,.72,D/2)),yaw:.62,pitch:.34,margin:1.12,...tagged(group),
  // The layers sit slightly apart, and the wall thickens as the muscle contracts.
  update:(_t,b)=>{const k=1.06+.1*b.ventricles;for(const s of sheets)s.mesh.position.y=s.y*k;for(const [o,y] of base)o.position.y=y+(o===endo?-1:o===epi?2.6:1)*(.035+.05*b.ventricles);group.scale.set(1-.035*b.ventricles,1,1-.035*b.ventricles);}};
}

/** Heart muscle cells: short, branched, striped, joined end to end by discs, with a capillary alongside. */
export function buildCells():Micro{
 seed=23;const group=new T.Group(),R=.105,LEN=.62,rows=[[-.24,.0],[0,.13],[.24,-.02],[-.12,-.24],[.14,-.27],[.38,.12]];
 const uSqueeze={value:0};
 const cellMat=(c:string)=>{const m=std(c,{roughness:.42});
  // Stripes = the repeating units that shorten (sarcomeres); they crowd together as the cell contracts.
  m.onBeforeCompile=s=>{s.uniforms.uSqueeze=uSqueeze;s.vertexShader='varying vec3 vP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;');s.fragmentShader='varying vec3 vP;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat st=sin(vP.x*150.);diffuseColor.rgb*=mix(.70,1.12,smoothstep(-.35,.35,st));');};
  m.customProgramCacheKey=()=>'cell';return m;};
 const mats=['#a8392f','#b4473a','#9f332a'].map(cellMat),junction=std('#ffd9a8',{roughness:.3}),nucleus=std('#6a4a9c',{roughness:.35});
 const body=(len:number)=>{const g=new T.CapsuleGeometry(R,len-R*1.1,10,40);g.rotateZ(Math.PI/2);const p=g.getAttribute('position');
  for(let i=0;i<p.count;i++){const x=p.getX(i),e=1+.07*Math.sin(x*11)+.05*Math.cos(x*5);p.setY(i,p.getY(i)*e);p.setZ(i,p.getZ(i)*e);
   // Blunt ends, so neighbours meet face to face.
   p.setX(i,Math.sign(x)*Math.min(Math.abs(x),len/2-.012));}
  g.computeVertexNormals();return g;};
 const long=body(LEN);
 rows.forEach(([y,z],r)=>{
  const off=(r%3)*.21-.2;
  for(let k=-2;k<=2;k++){
   const x=k*LEN+off,m=new T.Mesh(long,mats[(r+k+4)%3]);m.position.set(x,y,z);m.rotation.x=rnd()*3;m.userData.id='muscle-cell';group.add(m);
   // One nucleus per cell, showing at the surface.
   const n=new T.Mesh(new T.SphereGeometry(.036,16,12),nucleus);n.scale.set(1.7,1,.75);n.position.set(x+.03,y+R*.35,z+R*.86);n.userData.id='muscle-cell';group.add(n);
   const d=new T.Mesh(new T.CylinderGeometry(R*.99,R*.99,.026,22),junction);d.rotation.z=Math.PI/2;d.position.set(x+LEN/2,y,z);d.userData.id='cell-junction';group.add(d);
  }
 });
 // Branches tie neighbouring rows into one net.
 for(const [a,b,x] of [[0,1,-.35],[1,2,.25],[0,3,.4],[2,4,-.3],[2,5,-.05],[3,4,.05]]){
  const A=rows[a],B=rows[b],c=new T.CatmullRomCurve3([new T.Vector3(x-.16,A[0],A[1]),new T.Vector3(x-.02,A[0]*.7+B[0]*.3,A[1]*.7+B[1]*.3),new T.Vector3(x+.08,A[0]*.3+B[0]*.7,A[1]*.3+B[1]*.7),new T.Vector3(x+.22,B[0],B[1])]);
  const m=new T.Mesh(new T.TubeGeometry(c,20,R*.62,14),cellMat('#a8392f'));m.userData.id='muscle-cell';group.add(m);
 }
 // Capillary: one red cell wide, glassy, with cells squeezing through.
 const path=new T.CatmullRomCurve3([[-1.2,-.2,.24],[-.55,-.12,.3],[0,-.1,.33],[.5,-.16,.28],[1.2,-.05,.3]].map(p=>new T.Vector3(...p as [number,number,number])));
 const tube=new T.Mesh(new T.TubeGeometry(path,60,.05,16),std('#ffb3a6',{transparent:true,opacity:.34,roughness:.15,depthWrite:false}));tube.userData.id='capillary';tube.renderOrder=3;group.add(tube);
 const disc=new T.SphereGeometry(.036,16,12);disc.scale(1,1,.42);
 const reds=Array.from({length:11},(_,i)=>{const m=new T.Mesh(disc,std('#e0382c',{roughness:.3}));m.userData.s=i/11;group.add(m);return m;});
 const p=new T.Vector3(),tan=new T.Vector3();
 return {group,box:new T.Box3(new T.Vector3(-.62,-.4,-.35),new T.Vector3(.62,.42,.5)),yaw:.3,pitch:.16,margin:.95,...tagged(group),
  update:(_t,b,dt,playing)=>{const s=b.ventricles;uSqueeze.value=s;group.scale.set(1-.13*s,1+.07*s,1+.07*s);
   for(const m of reds){if(playing)m.userData.s=(m.userData.s+dt*(.05+.06*s))%1;path.getPointAt(m.userData.s,p);path.getTangentAt(m.userData.s,tan);m.position.copy(p);m.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),tan);}}};
}
