import {describe, expect, it} from 'vitest';
import {EN} from '../locales/en';
import {LEVELS, ROOMS, roomFor, type RoomId} from './registry';
import type {RoomDef} from './def';
import {HEART} from './heartRoom';
import {EYE} from './eye/room';
import {EAR} from './ear/room';
import {KIDNEY} from './kidney/room';
import {LUNGS} from './lungs/room';
import type {OrganModel} from './stage';
import {MODEL as eye} from './eye/model';
import {MODEL as ear} from './ear/model';
import {MODEL as kidney} from './kidney/model';
import {MODEL as lungs} from './lungs/model';

const DEFS:Record<RoomId,RoomDef>={heart:HEART,eye:EYE,ear:EAR,kidney:KIDNEY,lungs:LUNGS};
const MODELS:Partial<Record<RoomId,OrganModel>>={eye,ear,kidney,lungs};
const has=(k:string)=>k in EN;
describe.each(ROOMS.map(id=>[id,DEFS[id]] as const))('%s room',(id,def)=>{
 it('has its levels, and words for each',()=>{
  expect(def.id).toBe(id);expect(def.levels).toHaveLength(LEVELS[id]);
  for(const l of def.levels){expect(has(`${id}.depth.${l}`),l).toBe(true);expect(has(`${id}.depth.${l}Body`),l).toBe(true);}
  // The other tabs may also use scenes of their own that aren't levels you dig through.
  const scenes=MODELS[id]?.levels.map(l=>l.id)??def.levels;
  for(const l of def.levels)expect(scenes).toContain(l);
  for(const l of [...def.cutLevels,...Object.values(def.behind),...Object.values(def.stepLevel??{}),...Object.values(def.quizLevel??{})])expect(scenes).toContain(l);
  for(const k of ['name','card','enter','title','tab.journey','tab.play','quizTitle','quizBody','quizBadge',...(def.cutLevels.length?['cut']:[]),...(def.sound?['soundOn','soundOff']:[])])expect(has(`${id}.${k}`),k).toBe(true);
 });
 it('tells the whole journey',()=>{
  def.journey.forEach((part,i)=>{
   expect(has(`${id}.step${i+1}`)&&has(`${id}.step${i+1}Body`),`step ${i+1}`).toBe(true);
   if(part)expect(has(`${id}.${part}`),part).toBe(true);
  });
 });
 it('has a quiz along one unbroken route',()=>{
  def.quiz.forEach((q,i)=>{
   expect(new Set(q.options).size).toBe(3);expect(q.options).toContain(q.answer);expect(q.options).not.toContain(q.at);
   if(i)expect(q.at).toBe(def.quiz[i-1].answer);
   for(const p of [q.at,...q.options])for(const k of ['','.text','.more'])expect(has(`${id}.${p}${k}`),p+k).toBe(true);
  });
  // The right answer isn't always in the same place.
  expect(new Set(def.quiz.map(q=>q.options.indexOf(q.answer))).size).toBe(3);
 });
 it('explains every part it names',()=>{
  for(const k of Object.keys(EN).filter(k=>k.startsWith(id+'.')&&k.endsWith('.text')))for(const s of [k.slice(0,-5),k.slice(0,-5)+'.more'])expect(has(s),s).toBe(true);
 });
});
describe('which room a structure opens',()=>{
 it.each([['Right cornea','eye'],['Left optic nerve','eye'],['External ear','ear'],['Left kidney','kidney'],['right renal artery','kidney'],['Trachea','lungs'],['Left main bronchus','lungs']])('%s → %s',(n,r)=>expect(roomFor(n)).toBe(r));
 it.each(['Suprarenal impression of liver','renal surface of spleen','Right femur','Left superior oblique','choroid plexus of cerebral hemisphere'])('%s → none',n=>expect(roomFor(n)).toBeNull());
 it('sends the heart to the heart',()=>expect(roomFor('anything','cardiac')).toBe('heart'));
});
