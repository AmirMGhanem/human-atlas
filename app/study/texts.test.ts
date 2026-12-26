import {describe,expect,it} from 'vitest';
import {factOf,introOf,localFacts,opening,saidIn,sourceOf,textOf,type About} from './texts';

const raw=Array.from({length:90},(_,i)=>({id:`f${i}`,title:`Title ${i}`,text:`Text ${i}`,concept:'FMA1',sources:['x']}));
const S=['https://x.org'];
const en={structures:{humerus:{about:'A',remember:'R',know:'K',sources:S},ventricle:{about:'Both',remember:'R',sources:S},'left ventricle':{about:'Left',remember:'R',sources:S}},sets:{arm:{intro:'I',sources:S}}};
const about:About={en,own:{structures:{humerus:{about:'Über'}}}};

describe('fact of the day',()=>{
 it('shows every fact once before any comes again',()=>{
  for(const n of [1,2,7,89,90,91]){const list=raw.slice(0,1).concat(Array(Math.max(0,n-1)).fill(0).map((_,i)=>({...raw[0],id:`g${i}`})));
   expect(new Set(Array.from({length:n},(_,d)=>factOf(list,20_000+d)!.id)).size,String(n)).toBe(n);}
 });
 it('is the same on a day in every language, and neighbours in the list are not on neighbouring days',()=>{
  const de=localFacts(raw,{f3:{title:'Titel'}}),e=localFacts(raw,null);
  for(let d=20_800;d<20_900;d++){
   expect(factOf(de,d)!.id).toBe(factOf(e,d)!.id);
   const a=Number(factOf(e,d)!.id.slice(1)),b=Number(factOf(e,d+1)!.id.slice(1));expect(Math.abs(a-b)).toBeGreaterThan(5);
  }
 });
 it('has none when there are no facts',()=>{expect(factOf([],20_000)).toBeNull();});
 it('opens a notification with whole words, whatever the script',()=>{
  expect(opening('Short.')).toBe('Short.');
  const s=opening('The smallest bone in the body sits in the ear and moves with every sound you hear all day long.',40);
  expect(s).toBe('The smallest bone in the body sits in…');
  expect([...opening('人体で最も小さい骨は耳の中にあります'.repeat(6),30)]).toHaveLength(30);
 });
});

describe('texts about structures',()=>{
 it('finds a structure on either side, prefers its own text, and nothing for the rest',()=>{
  expect(textOf(about,'right humerus')!.about.text).toBe('Über');
  expect(textOf(about,'Left humerus')!.about.text).toBe('Über');
  expect(textOf(about,'right ventricle')!.about.text).toBe('Both');expect(textOf(about,'left ventricle')!.about.text).toBe('Left');
  expect(textOf(about,'constructor')).toBeNull();expect(textOf(about,'ulna')).toBeNull();expect(textOf(null,'humerus')).toBeNull();
  expect(textOf(about,'ventricle')!.know).toBeUndefined();
 });
 it('says untranslated texts in English and marks them, field by field',()=>{
  const t=textOf(about,'humerus')!;
  expect(saidIn(t.about)).toEqual({});expect(t.remember).toEqual({text:'R',en:true});expect(saidIn(t.remember)).toEqual({lang:'en',dir:'ltr'});
  expect(introOf(about,'arm')!.intro.en).toBe(true);expect(introOf(about,'gone')).toBeNull();
  expect(textOf({en,own:null},'humerus')!.about).toEqual({text:'A',en:false});
  const [f]=localFacts(raw,{f0:{title:'Titel'}});expect(f.title.en).toBe(false);expect(f.text.en).toBe(true);
 });
 it('names sources briefly',()=>{
  expect(sourceOf('https://en.wikipedia.org/wiki/Deltoid_muscle').name).toBe('Wikipedia: Deltoid muscle');
  expect(sourceOf('https://www.example.org/a').name).toBe('example.org');
  expect(sourceOf('Gray’s Anatomy, 42nd ed.')).toEqual({name:'Gray’s Anatomy, 42nd ed.',url:null});
 });
});
