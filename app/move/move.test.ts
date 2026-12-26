import {beforeAll, describe, expect, it} from 'vitest';
import {EN} from '../locales/en';
import {dist, lengthOf, place, placeMuscle, poseAt, range, ROLES, sub, dot, tension, thickness, type ArmData, type Muscle, type P3} from './kinematics';
import {answer, judge, NEW_QUIZ, next, QUIZ, SAY, sayAt, sayKey, spotOf} from './words';

// The model itself, built from the committed meshes: the numbers checked here are the ones the phone gets.
type Built={groups:Record<string,{pos:Float32Array;idx:Uint32Array;w:Float32Array}>;extra:ArmData};
let arm:Built,data:ArmData;
beforeAll(async()=>{const file='../../scripts/rooms/arm.mjs',{buildArm}=await import(/* @vite-ignore */file) as {buildArm:()=>Promise<Built>};arm=await buildArm();data=arm.extra;},60000);
const steps=Array.from({length:21},(_,i)=>i/20),of=(role:string)=>Object.values(data.muscles).filter(m=>m.role===role);
const points=(id:string)=>{const g=arm.groups[id];return Array.from({length:g.pos.length/3},(_,i)=>({p:[g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]] as P3,w:g.w.subarray(i*4,i*4+4)}));};
const middle=(l:P3[]):P3=>l.reduce<[number,number,number]>((a,p)=>[a[0]+p[0]/l.length,a[1]+p[1]/l.length,a[2]+p[2]/l.length],[0,0,0]);

describe('the joints, read from the bones',()=>{
 it('puts the elbow axis across the body and the palm axis along the forearm',()=>{
  const j=data.joint;expect(Math.hypot(...j.axis)).toBeCloseTo(1,5);expect(Math.abs(j.axis[0])).toBeGreaterThan(.95);
  expect(Math.abs(dot(j.pivot,j.fore))).toBeGreaterThan(.97);expect(j.rest*57.3).toBeGreaterThan(5);expect(j.rest*57.3).toBeLessThan(25);
 });
 it('bends the hand forward and up, evenly',()=>{
  const j=data.joint,r=range(j);let last=-1;
  for(const f of steps){const pose=poseAt(j,f,0),w=place(j,j.wrist,1,1,pose),v=sub(w,j.elbow),up=Math.acos(-dot(v,[0,-1,0])*-1/Math.hypot(...v));expect(up).toBeGreaterThan(last-.001);last=up;expect(dist(w,j.elbow)).toBeCloseTo(dist(j.wrist,j.elbow),6);}
  expect(place(j,j.wrist,1,1,poseAt(j,.6,0))[2]).toBeGreaterThan(j.wrist[2]+.1);expect(place(j,j.wrist,1,1,poseAt(j,1,0))[1]).toBeGreaterThan(j.elbow[1]);expect(r.bend[1]).toBeGreaterThan(r.bend[0]);
 });
 it('carries the thumb across the front to the other side, while the ulna stays',()=>{
  const j=data.joint,hand=points('hand').map(x=>x.p),thumb=hand.reduce((a,p)=>p[0]<a[0]?p:a),at=(f:number)=>place(j,thumb,1,1,{bend:0,turn:poseAt(j,0,f).turn});
  expect(at(1)[0]).toBeGreaterThan(at(0)[0]+.05);expect(at(.5)[2]).toBeGreaterThan(at(0)[2]);
  expect(points('ulna').every(x=>x.w[0]===1&&x.w[1]===0)).toBe(true);expect(points('radius').every(x=>x.w[0]===1&&x.w[1]===1)).toBe(true);expect(points('humerus').every(x=>!x.w[0]&&!x.w[1])).toBe(true);
 });
 it('crosses the radius over the front of the ulna, without the shafts going through each other',()=>{
  const j=data.joint,mid=(id:string)=>points(id).map(x=>x.p).filter(p=>{const d=dot(sub(p,j.elbow),j.fore);return d>.07&&d<.19;}),ulna=mid('ulna'),radius=mid('radius');
  const low=(id:string)=>middle(points(id).map(x=>x.p).filter(p=>dot(sub(p,j.elbow),j.fore)>.2));
  const side=(f:number)=>place(j,low('radius'),0,1,{bend:0,turn:poseAt(j,0,f).turn})[0]-low('ulna')[0];expect(side(0)).toBeLessThan(0);expect(side(1)).toBeGreaterThan(0);
  for(const f of [0,.25,.5,.75,1]){const turned=radius.map(p=>place(j,p,0,1,{bend:0,turn:poseAt(j,0,f).turn}));let near=9;for(const a of turned)for(const b of ulna)near=Math.min(near,dist(a,b));expect(near,`at ${f}`).toBeGreaterThan(.0005);expect(middle(turned)[2],`front at ${f}`).toBeGreaterThan(middle(ulna)[2]);}
 });
});

describe('the muscles',()=>{
 it('finds every muscle of the two movements',()=>{for(const r of ROLES)expect(of(r).length,r).toBeGreaterThan(0);expect(of('biceps')).toHaveLength(2);expect(of('triceps')).toHaveLength(3);});
 const monotone=(m:Muscle,move:'bend'|'turn',dir:1|-1)=>{const l=steps.map(f=>lengthOf(data.joint,m,move==='bend'?poseAt(data.joint,f,0):{bend:0,turn:poseAt(data.joint,0,f).turn}));for(let i=1;i<l.length;i++)expect((l[i]-l[i-1])*dir,`${m.name} ${move} ${steps[i]}`).toBeGreaterThan(-.0003);expect((l[20]-l[0])*dir,m.name).toBeGreaterThan(.0025);};
 it('shorten in the movement they make, and lengthen in the opposite one',()=>{
  for(const r of ['biceps','brachialis','brachioradialis'])for(const m of of(r))monotone(m,'bend',-1);
  for(const r of ['triceps','anconeus'])for(const m of of(r))monotone(m,'bend',1);
  for(const r of ['pronatorTeres','pronatorQuadratus'])for(const m of of(r))monotone(m,'turn',-1);
  for(const m of of('supinator'))monotone(m,'turn',1);
 });
 it('colours agree with those lengths',()=>{
  expect(tension(['flex','up'],'bend',1)).toBe(1);expect(tension(['extend'],'bend',1)).toBe(-1);expect(tension(['down'],'turn',1)).toBe(1);expect(tension(['flex','up'],'turn',0)).toBe(1);expect(tension(['flex'],'turn',1)).toBe(0);
 });
 it('thickens a shorter belly and thins a longer one, within reason',()=>{expect(thickness(.03,.25)).toBeGreaterThan(1);expect(thickness(-.03,.25)).toBeLessThan(1);expect(thickness(9,.1)).toBeLessThanOrEqual(1.35);expect(thickness(-9,.1)).toBeGreaterThanOrEqual(.8);});
 it('never tears: neighbouring points stay together in every pose',()=>{
  const j=data.joint;
  for(const [id,m] of Object.entries(data.muscles)){
   const g=arm.groups[id],pts=points(id),B=m.mid.length-1,mid=(t:number):P3=>{const x=t*B,b=Math.min(B-1,Math.floor(x)),f=x-b;return [0,1,2].map(k=>m.mid[b][k]*(1-f)+m.mid[b+1][k]*f) as unknown as P3;};
   for(const pose of [poseAt(j,1,0),poseAt(j,.1,1)]){
    const at=pts.map(({p,w})=>m.role?placeMuscle(j,m,p,mid(w[3]),w[0],w[1],w[3],pose):place(j,p,w[0],w[1],pose));let worst=0;
    for(let i=0;i<g.idx.length;i+=3)for(let k=0;k<3;k++){const a=g.idx[i+k],b=g.idx[i+(k+1)%3];worst=Math.max(worst,dist(at[a],at[b])-3*dist(pts[a].p,pts[b].p));}
    expect(worst,m.name).toBeLessThan(.012);expect(at.every(p=>p.every(Number.isFinite))).toBe(true);
   }
  }
 });
 it('keeps the blood lines running from shoulder to wrist',()=>{expect(data.flows).toHaveLength(4);for(const f of data.flows){expect(f.line.length).toBeGreaterThan(20);for(let i=1;i<f.line.length;i++)expect(dist(f.line[i].slice(0,3) as unknown as P3,f.line[i-1].slice(0,3) as unknown as P3)).toBeLessThan(.05);expect(f.line[0][3]).toBeLessThan(.1);expect(f.line.at(-1)![3]).toBeGreaterThan(.9);}});
});

describe('words',()=>{
 it('has a text for whatever the arm and the layer show',()=>{
  for(const move of ['bend','turn'] as const)for(const layer of ['muscles','bones','blood','warmth'] as const){
   for(const id of SAY[move][layer])expect(sayKey(move,layer,id) in EN,sayKey(move,layer,id)).toBe(true);
   for(const f of steps)for(const down of [true,false]){expect(SAY[move][layer]).toContain(sayAt(move,layer,f,down));expect(`move.at.${spotOf(move,f,down)}` in EN).toBe(true);}
  }
  for(const r of ROLES)expect(`move.role.${r}` in EN,r).toBe(true);
 });
 it('says the bending muscles, not the triceps, control the way down',()=>{const q=QUIZ.find(q=>q.motion==='lower')!;expect(judge(q,'biceps')).toBe('right');expect(judge(q,'triceps')).toBe('wrong');expect(EN['move.say.bend.muscles.lowering']).not.toMatch(/triceps/i);});
});

describe('quiz',()=>{
 it('offers exactly one right answer among four, with words for each question',()=>{
  for(const q of QUIZ){expect(new Set(q.options).size).toBe(4);expect(q.options.filter(o=>judge(q,o)==='right')).toHaveLength(1);expect(q.options.some(o=>judge(q,o)==='close')).toBe(false);for(const k of ['ask','right'])expect(`move.${k}.${q.motion}` in EN).toBe(true);}
 });
 it('gives the point only for right first time, and helpers cost nothing',()=>{
  let s=answer(NEW_QUIZ,'pronatorTeres');expect(s.last?.verdict).toBe('close');s=answer(s,'biceps');expect(s.score).toBe(1);expect(answer(s,'triceps')).toBe(s);
  s=next(s);s=answer(s,'biceps');expect(s.wrong).toEqual(['biceps']);s=answer(s,'triceps');expect(s.score).toBe(1);
  for(let i=2;i<QUIZ.length;i++){s=next(s);s=answer(s,QUIZ[i].answers[0]);}s=next(s);expect(s.done).toBe(true);expect(s.score).toBe(QUIZ.length-1);
 });
});
