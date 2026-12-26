import {beforeAll, describe, expect, it} from 'vitest';
import {EN} from '../locales/en';
import {blend, dist, lengthOf, place, placeMuscle, poseAt, stand, tension, thickness, type P3, type Pose, type Region} from './kinematics';
import {GROUPS, isMove, MOVES, moveOf, type Layer, type MoveId, type RegionId} from './moves';
import {answer, asked, judge, newQuiz, next, pick, QUIZ, questionOf, ROUND, sayAt, sayKey, saysOf, spotKey, spotOf, spotsOf} from './words';

// The models themselves, built from the committed meshes: the numbers checked here are the ones the phone gets.
type Group={pos:Float32Array;idx:Uint32Array;j:Uint8Array;w:Float32Array;m:Float32Array};
type Built={groups:Record<string,Group>;extra:Region};
const built={} as Record<RegionId,Built>;
beforeAll(async()=>{const file='../../scripts/rooms/regions.mjs',{REGIONS}=await import(/* @vite-ignore */file) as {REGIONS:Record<RegionId,()=>Promise<Built>>};for(const [id,build] of Object.entries(REGIONS))built[id as RegionId]=await build();},240000);
const ids=Object.keys(MOVES) as MoveId[],steps=Array.from({length:21},(_,i)=>i/20),region=(m:MoveId)=>built[moveOf(m).region].extra;
const pose=(m:MoveId,f:number)=>poseAt(region(m),moveOf(m).drives,f),of=(r:Region,role:string)=>Object.values(r.muscles).filter(m=>m.role===role);
const points=(r:RegionId,id:string)=>{const g=built[r].groups[id];return Array.from({length:g.pos.length/3},(_,i)=>({p:[g.pos[i*3],g.pos[i*3+1],g.pos[i*3+2]] as P3,on:[...g.j.subarray(i*4,i*4+4)],w:[...g.w.subarray(i*4,i*4+4)],t:g.m[i*2+1]}));};
const middle=(l:P3[]):P3=>l.reduce<[number,number,number]>((a,p)=>[a[0]+p[0]/l.length,a[1]+p[1]/l.length,a[2]+p[2]/l.length],[0,0,0]);
const grip=(m:MoveId,f:number)=>{const r=region(m),g=r.grips[moveOf(m).grip];return place(r,g.at,g.on,g.share,pose(m,f));};
/** The middle of a stiff part in a pose. */
const part=(m:MoveId,id:string,f:number)=>{const r=region(m);return middle(points(moveOf(m).region,id).map(x=>place(r,x.p,x.on,x.w,pose(m,f))));};

describe('every movement',()=>{
 it('names only joints, muscles and grips its region has',()=>{
  for(const id of ids){const m=moveOf(id),r=region(id);expect(r.grips[m.grip],id).toBeTruthy();for(const d of m.drives)expect(r.joints.some(j=>j.id===d.joint),`${id} ${d.joint}`).toBe(true);for(const role of Object.keys(m.roles))expect(of(r,role).length,`${id} ${role}`).toBeGreaterThan(0);}
 });
 it('is offered once, in its own part of the body',()=>{
  expect(GROUPS.flatMap(g=>[...g.moves]).sort()).toEqual([...ids].sort());for(const g of GROUPS)for(const m of g.moves)expect(moveOf(m).group).toBe(g.id);expect(isMove('knee')).toBe(true);expect(isMove('quiz')).toBe(false);
 });
 it('gives the finger a way to follow, without jumps',()=>{for(const id of ids){let way=0;for(let i=1;i<=80;i++){const d=dist(grip(id,i/80),grip(id,(i-1)/80));way+=d;expect(d,id).toBeLessThan(.03);}expect(way,id).toBeGreaterThan(.015);}});
 it('starts and stops nothing when no joint turns',()=>{for(const id of ids){const r=region(id),s=stand(r);for(const m of Object.values(r.muscles))expect(lengthOf(r,m,s),m.name).toBeCloseTo(m.length,2);}});
 it('shortens the muscles that make it, and lengthens the opposite ones',()=>{
  for(const id of ids){const r=region(id);for(const [role,sign] of Object.entries(moveOf(id).roles))for(const m of of(r,role)){
   if(m.sheet||id==='turn'&&role==='biceps')continue; // the biceps winds round the radius: its card says it, the plain line doesn't show it
   if(m.name.startsWith('Ascending'))continue; // its fan is too wide for one middle line
   const l=[0,.25,.5,.75,1].map(f=>lengthOf(r,m,pose(id,f)));expect((l[4]-l[0])*sign,`${id}: ${m.name} ${l.map(v=>(v*1000).toFixed(0))}`).toBeLessThan(-.0008);
  }}
 });
 it('never tears: neighbouring points stay together in every pose',()=>{
  for(const id of ids){
   const r=region(id),name=moveOf(id).region;
   for(const [part,g] of Object.entries(built[name].groups)){
    const m=r.muscles[part];if(m?.role&&(moveOf(id).fade as Record<string,number>|undefined)?.[m.role]===0)continue;const pts=points(name,part);
    for(const f of [0,1]){
     const ps=pose(id,f),at=pts.map(({p,on,w,t})=>m?.role?placeMuscle(r,m,p,w,t,ps):place(r,p,on,w,ps));let worst=0;
     for(let i=0;i<g.idx.length;i+=3)for(let k=0;k<3;k++){const a=g.idx[i+k],b=g.idx[i+(k+1)%3];worst=Math.max(worst,dist(at[a],at[b])-3*dist(pts[a].p,pts[b].p));}
     expect(worst,`${id} at ${f}: ${m?.name??part}`).toBeLessThan(.016);expect(at.every(p=>p.every(Number.isFinite))).toBe(true);
    }
   }
  }
 },60000);
 it('blends between two movements of a region',()=>{const r=built.leg.extra,a=pose('knee',1),b:Pose=pose('hip',0),h=blend(a,b,.5);expect(blend(a,b,0)).toEqual(a);h.turn.forEach((v,i)=>expect(v).toBeCloseTo((a.turn[i]+b.turn[i])/2,6));expect(h.turn).toHaveLength(r.joints.length);});
});

describe('arm and hand',()=>{
 it('bends the elbow forward and up',()=>{expect(grip('bend',.6)[2]).toBeGreaterThan(grip('bend',0)[2]+.1);expect(grip('bend',1)[1]).toBeGreaterThan(region('bend').joints.find(j=>j.id==='elbow')!.pivot[1]);});
 it('carries the thumb across the front, while the ulna stays',()=>{
  const hand=points('arm','hand'),thumb=hand.reduce((a,x)=>x.p[0]<a.p[0]?x:a),at=(f:number)=>place(region('turn'),thumb.p,thumb.on,thumb.w,pose('turn',f));
  expect(at(1)[0]).toBeGreaterThan(at(0)[0]+.05);expect(at(.5)[2]).toBeGreaterThan(at(0)[2]);expect(dist(part('turn','ulna',0),part('turn','ulna',1))).toBeLessThan(1e-6);
 });
 it('crosses the radius over the ulna without the shafts going through each other',()=>{
  const r=region('turn'),j=r.joints.find(j=>j.id==='elbow')!,mid=(id:string)=>points('arm',id).filter(x=>{const d=dist(x.p,j.pivot);return d>.08&&d<.19;});
  for(const f of [0,.25,.5,.75,1]){const at=(id:string)=>mid(id).map(x=>place(r,x.p,x.on,x.w,pose('turn',f))),a=at('radius'),b=at('ulna');let near=9;for(const p of a)for(const q of b)near=Math.min(near,dist(p,q));expect(near,`at ${f}`).toBeGreaterThan(.0005);}
 });
 it('swings the hand to the palm side, and folds the fingers into the palm',()=>{
  expect(grip('wrist',1)[2]).toBeGreaterThan(grip('wrist',0)[2]+.05);
  const palm=part('fist','palm',0);expect(dist(grip('fist',1),palm)).toBeLessThan(dist(grip('fist',0),palm)-.04);
 });
 it('lifts the arm above the shoulder, and turns the shoulder blade with it',()=>{
  const r=region('shoulder'),gh=r.joints.find(j=>j.id==='gh')!.pivot;expect(grip('shoulder',0)[1]).toBeLessThan(gh[1]-.2);expect(grip('shoulder',1)[1]).toBeGreaterThan(gh[1]+.05);expect(grip('shoulder',1)[0]).toBeLessThan(gh[0]-.1);
  const d=moveOf('shoulder').drives,by=(n:string)=>{const x=d.find(q=>q.joint===n)!;return x.to-x.from;};expect(by('gh')/(by('scap')+by('clav'))).toBeGreaterThan(1.6);expect(by('gh')/(by('scap')+by('clav'))).toBeLessThan(2.4);
 });
});

describe('leg',()=>{
 it('bends the knee backwards and lifts the thigh forwards',()=>{expect(grip('knee',1)[2]).toBeLessThan(grip('knee',0)[2]-.2);expect(grip('hip',1)[2]).toBeGreaterThan(grip('hip',0)[2]+.3);expect(grip('hip',1)[1]).toBeGreaterThan(grip('hip',0)[1]+.2);});
 it('points the toes down, then up',()=>{expect(grip('ankle',1)[1]).toBeGreaterThan(grip('ankle',0)[1]+.05);});
 it('keeps the kneecap close to the thigh bone all the way',()=>{
  const r=region('knee'),femur=points('leg','femur'),low=femur.filter(x=>x.p[1]<.56);
  for(const f of [0,.25,.5,.75,1]){const c=points('leg','patella').map(x=>place(r,x.p,x.on,x.w,pose('knee',f))),near=Math.min(...c.map(p=>Math.min(...low.map(q=>dist(p,q.p)))));expect(near,`at ${f}`).toBeLessThan(.014);}
 });
});

describe('head and chest',()=>{
 it('turns both eyes the same way',()=>{const r=region('gazeSide'),x=(g:string,f:number)=>{const k=r.grips[g];return place(r,k.at,k.on,k.share,pose('gazeSide',f))[0]-k.from[0];};for(const g of ['lookR','lookL']){expect(x(g,0)).toBeLessThan(-.01);expect(x(g,1)).toBeGreaterThan(.01);}});
 it('looks down, then up',()=>{expect(grip('gazeUp',0)[1]).toBeLessThan(grip('gazeUp',1)[1]-.02);});
 it('turns the face to its left with the right sternocleidomastoid',()=>{expect(grip('headTurn',1)[0]).toBeGreaterThan(.03);expect(moveOf('headTurn').roles).toMatchObject({scmR:1,spleniusL:1,scmL:-1,spleniusR:-1});const r=region('headTurn');expect(of(r,'scmR')[0].mid[0][0]).toBeLessThan(0);});
 it('lifts the head',()=>{expect(grip('nod',1)[1]).toBeGreaterThan(grip('nod',0)[1]+.03);});
 it('lifts and widens the ribs while the dome goes down, and holds them at the spine',()=>{
  const r=region('breath'),p1=pose('breath',1),rib=points('breath','ribs'),at=rib.map(x=>place(r,x.p,x.on,x.w,p1));rib.forEach((x,i)=>{expect(at[i][1]).toBeGreaterThanOrEqual(x.p[1]-1e-6);expect(Math.abs(at[i][0])).toBeGreaterThanOrEqual(Math.abs(x.p[0])-1e-6);});
  const back=rib.filter(x=>x.p[2]<-.06&&Math.abs(x.p[0])<.03);expect(back.length).toBeGreaterThan(0);for(const x of back)expect(dist(place(r,x.p,x.on,x.w,p1),x.p)).toBeLessThan(.003);
  const dome=points('breath','FJ3131'),top=dome.reduce((a,x)=>x.p[1]>a.p[1]?x:a);expect(place(r,top.p,top.on,top.w,p1)[1]).toBeLessThan(top.p[1]-.015);
 });
});

describe('colours and shapes',()=>{
 it('is shortest where a muscle has done its work',()=>{expect(tension(1,1)).toBe(1);expect(tension(1,0)).toBe(-1);expect(tension(-1,1)).toBe(-1);expect(tension(1,.5)).toBe(0);});
 it('thickens a shorter belly and thins a longer one, within reason',()=>{expect(thickness(.03,.25)).toBeGreaterThan(1);expect(thickness(-.03,.25)).toBeLessThan(1);expect(thickness(9,.1)).toBeLessThanOrEqual(1.35);expect(thickness(-9,.1)).toBeGreaterThanOrEqual(.8);});
 it('keeps the blood lines running to the end of the limb',()=>{for(const r of ['arm','leg'] as const){const f=built[r].extra.flows;expect(f.length).toBeGreaterThan(1);for(const l of f){expect(l.line.length).toBeGreaterThan(15);for(let i=1;i<l.line.length;i++)expect(dist(l.line[i].slice(0,3) as unknown as P3,l.line[i-1].slice(0,3) as unknown as P3)).toBeLessThan(.085);}}});
 it('offers blood only where the region has vessels',()=>{for(const id of ids)if((moveOf(id).layers as readonly Layer[]).includes('blood'))expect(region(id).flows.length,id).toBeGreaterThan(0);});
});

describe('words',()=>{
 it('has a text for whatever the body and the layer show',()=>{
  for(const move of ids){
   expect(`move.name.${move}` in EN,move).toBe(true);
   for(const layer of moveOf(move).layers){
    for(const id of saysOf(move,layer))expect(sayKey(move,layer,id) in EN,sayKey(move,layer,id)).toBe(true);
    for(const f of steps)for(const down of moveOf(move).lower?[true,false]:[false]){expect(saysOf(move,layer)).toContain(sayAt(move,layer,f,down));expect(spotsOf(move)).toContain(spotOf(move,f,down));}
   }
   for(const s of spotsOf(move))expect(spotKey(move,s) in EN).toBe(true);
  }
  for(const g of GROUPS)expect(`move.group.${g.id}` in EN).toBe(true);
 });
 it('says the bending muscles, not the triceps, control the way down',()=>{const q=QUIZ.find(q=>q.id==='lower')!;expect(judge(q,'biceps')).toBe('right');expect(judge(q,'triceps')).toBe('wrong');expect(EN['move.say.bend.muscles.lowering']).not.toMatch(/triceps/i);});
});

describe('quiz',()=>{
 it('offers exactly one right answer among four, with words and muscles for each question',()=>{
  for(const q of QUIZ){
   expect(new Set(q.options).size,q.id).toBe(4);expect(q.options.filter(o=>judge(q,o)==='right'),q.id).toHaveLength(1);expect(q.options.some(o=>judge(q,o)==='close'),q.id).toBe(false);for(const k of ['ask','right'])expect(`move.${k}.${q.id}` in EN,q.id).toBe(true);
   for(const o of asked(q))expect(of(region(q.motion.move),o).length,`${q.id} ${o}`).toBeGreaterThan(0);
   // The right ones shorten in the movement shown, unless they are letting something down.
   if(q.id!=='lower')for(const o of q.answers)expect((moveOf(q.motion.move).roles as Record<string,number>)[o]*(q.motion.to-q.motion.from),`${q.id} ${o}`).toBeGreaterThan(0);
  }
 });
 it('mixes the parts of the body, or stays with one',()=>{
  for(let n=0;n<20;n++){const mix=pick(null);expect(mix).toHaveLength(ROUND);expect(new Set(mix).size).toBe(ROUND);expect(new Set(mix.map(i=>QUIZ[i].group)).size).toBe(3);}
  for(const g of GROUPS){const l=pick(g.id);expect(l.length).toBeGreaterThanOrEqual(3);expect(l.every(i=>QUIZ[i].group===g.id)).toBe(true);}
 });
 it('gives the point only for right first time, and helpers cost nothing',()=>{
  let s=answer(newQuiz([0,1,2]),'pronatorTeres');expect(s.last?.verdict).toBe('close');s=answer(s,'biceps');expect(s.score).toBe(1);expect(answer(s,'triceps')).toBe(s);
  s=next(s);s=answer(s,'biceps');expect(s.wrong).toEqual(['biceps']);s=answer(s,'triceps');expect(s.score).toBe(1);s=next(s);s=answer(s,questionOf(s).answers[0]);s=next(s);expect(s.done).toBe(true);expect(s.score).toBe(2);
 });
});

