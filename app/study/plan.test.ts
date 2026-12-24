import {describe, expect, it} from 'vitest';
import {counts, dueIn, lastWeek, nextSet, ownCopy} from './plan';
import type {StudySet} from './sets';

const day=20_000,has=(c:string)=>c!=='gone';
const set=(id:string,over:Partial<StudySet>={},seen=0,due=0):StudySet=>({id,name:id,exam:'',created:0,updated:0,items:['a','b'].map(concept=>({concept,note:'',added:0,box:seen?2:0,due,seen})),...over});
const iso=(d:number)=>new Date(d*864e5).toISOString().slice(0,10);

describe('what to study now',()=>{
 it('goes on with the set whose exam is nearest, ignoring past exams',()=>{
  const sets=[set('plain',{updated:9}),set('later',{exam:iso(day+20)}),set('soon',{exam:iso(day+3)}),set('past',{exam:iso(day-2)})];
  expect(nextSet(sets,has,day)?.id).toBe('soon');
 });
 it('prefers a set already started, then the last one changed',()=>{
  expect(nextSet([set('new',{updated:9}),set('old',{updated:1},day-3,day-1)],has,day)?.id).toBe('old');
  expect(nextSet([set('x',{updated:1}),set('y',{updated:2})],has,day)?.id).toBe('y');
 });
 it('has nothing to suggest when nothing is due',()=>{
  expect(nextSet([set('done',{},day,day+5),set('empty',{items:[]})],has,day)).toBeNull();
 });
 it('leaves out structures this model does not have',()=>{
  const s=set('s');s.items[0].concept='gone';expect(dueIn(s,has,day).map(i=>i.concept)).toEqual(['b']);
 });
 it('finds the student’s copy of a ready-made set even after reordering',()=>{
  const ready={id:'r',category:'organs' as const,name:{en:'R'},description:{en:''},items:['b','a','gone']};
  expect(ownCopy(ready,[set('other',{items:[]}),set('mine',{name:'Renamed'})],has)?.id).toBe('mine');
  expect(ownCopy(ready,[],has)).toBeNull();
 });
 it('counts and shows the week',()=>{
  expect(counts(set('s',{},day,day+3).items)).toEqual({known:2,shaky:0,new:0});
  const w=lastWeek([day,day-2,day-30],day);expect(w).toHaveLength(7);expect(w.filter(d=>d.on).map(d=>d.day)).toEqual([day-2,day]);
 });
});
