import {describe, expect, it} from 'vitest';
import {dailyPick, judge, judgeIndex, layersFor, level, practicePick, sceneFor, DAILY_MIN_SEEN, grid, clock, type Findable} from './game';
import {streakOf} from './streak';
import type {Atlas} from '../atlas';

const pool:Findable[]=[];
const scenes=['muscles','bones','organs','arteries','veins','nerves'] as const;
for(let i=0;i<120;i++)pool.push({id:`C${i}`,scene:scenes[i%6],seen:[20000,4000,600,200][i%4]});
const nameOf=(id:string)=>`${+id.slice(1)%2?'left':'right'} structure ${Math.floor(+id.slice(1)/2)}`;
const bare=(id:string)=>nameOf(id).replace(/^(left|right) /,'');

describe('daily challenge',()=>{
 it('is the same for everyone on a day and changes the next day',()=>{
  const a=dailyPick(20900,pool,nameOf),b=dailyPick(20900,[...pool].reverse(),nameOf),c=dailyPick(20901,pool,nameOf);
  expect(a).toEqual(b);expect(a).not.toEqual(c);expect(a).toHaveLength(5);
 });
 it('goes easy, easy, medium, medium, hard and never asks a sliver or one structure twice',()=>{
  for(let d=20809;d<20900;d++){
   const ids=dailyPick(d,pool,nameOf),f=ids.map(id=>pool.find(p=>p.id===id)!);
   expect(f.map(x=>level(x.seen))).toEqual(['easy','easy','medium','medium','hard']);
   expect(f.every(x=>x.seen>=DAILY_MIN_SEEN)).toBe(true);
   const sideless=ids.map(bare);
   expect(new Set(sideless).size).toBe(5);
  }
 });
 it('practice skips the other side of a structure already asked',()=>{
  const ids=practicePick(pool,30,nameOf,()=>0.5);
  expect(new Set(ids.map(bare)).size).toBe(ids.length);expect(ids.length).toBe(30);
  expect(practicePick(pool,8,nameOf,Math.random,'bones').every(id=>pool.find(p=>p.id===id)!.scene==='bones')).toBe(true);
 });
});

describe('scenes',()=>{
 it('plays organs with their own vessels as organs, and the heart as heart',()=>{
  expect(sceneFor(['digestive','arterial','venous'])).toBe('organs');
  expect(sceneFor(['cardiac','arterial'])).toBe('heart');
  expect(sceneFor(['muscular'])).toBe('muscles');
  expect(sceneFor(['integumentary'])).toBeNull();
 });
 it('turns on a see-through system the target is made of, never muscle over a nerve',()=>{
  const l=layersFor('nerves',['nervous','arterial']);
  expect(l.nervous).toBe('on');expect(l.arterial).toBe('on');expect(l.muscular).toBeUndefined();
 });
});

describe('judging a tap',()=>{
 const part=(concept:string,path:string[])=>({id:concept,name:concept,concept,system:'muscular',bounds:[[0,0,0],[1,1,1]],path});
 const atlas={parts:[part('a1',['body','deltoid','a1']),part('a2',['body','deltoid','a2']),part('b',['body','left deltoid','b']),part('c',['body','c'])],
  concepts:[{id:'deltoid',name:'right deltoid',parts:[0,1]},{id:'a1',name:'right deltoid anterior',parts:[0]},{id:'a2',name:'right deltoid posterior',parts:[1]},
   {id:'left deltoid',name:'left deltoid',parts:[2]},{id:'c',name:'right biceps',parts:[3]}]} as unknown as Atlas;
 const ix=judgeIndex(atlas);
 it('knows right, other side, a neighbouring piece, wrong and empty space',()=>{
  expect(judge(ix,'deltoid',0).kind).toBe('correct');
  expect(judge(ix,'deltoid',2).kind).toBe('otherSide');
  expect(judge(ix,'a1',1).kind).toBe('close');
  expect(judge(ix,'deltoid',3).kind).toBe('wrong');
  expect(judge(ix,'deltoid',-1).kind).toBe('miss');
 });
});

describe('scoring and streaks',()=>{
 it('shares a spoiler-free grid',()=>{
  expect(grid([{id:'a',tries:1,found:true,ms:1},{id:'b',tries:3,found:true,ms:1},{id:'c',tries:3,found:false,ms:1}])).toBe('🟩🟨🟥');
  expect(clock(65_400)).toBe('1:05');expect(clock(1e9)).toBe('59:59');
 });
 it('keeps a streak through today until a whole day is missed',()=>{
  expect(streakOf([10,11,12],12)).toBe(3);
  expect(streakOf([10,11,12],13)).toBe(3);
  expect(streakOf([10,11,12],14)).toBe(0);
  expect(streakOf([],5)).toBe(0);
 });
});
