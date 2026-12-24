import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {RESPELL, spoken} from './spoken';

describe('what the voice is given',()=>{
 it('spells misread English words by sound, whole words only',()=>{
  expect(spoken('Left biceps brachii','en')).toBe('Left biceps braykey-eye');
  expect(spoken('Brachialis','en')).toBe('Brachialis');
  expect(spoken('Hepatovenous segment iv','en')).toBe('hepato-venous segment four');
 });
 it('leaves other languages alone',()=>{expect(spoken('Vena cava','it')).toBe('Vena cava');});
 it('says the side Hebrew puts in brackets, but not notes from the source',()=>{
  expect(spoken('עצם הירך (ימין)','he')).toBe('עצם הירך, ימין');
  expect(spoken('Skeleton (in vivo)','en')).toBe('Skeleton');
  expect(spoken('Region of anterior sector of left liver (in-vivo)','en')).toBe('Region of anterior sector of left liver');
  expect(spoken('骨格（生体）','ja')).toBe('骨格');
  expect(spoken('Skin (covered)','en')).toBe('Skin');
 });
 it('never leaves a name empty, and only respells words the app has',()=>{
  const atlas=JSON.parse(readFileSync('public/atlas/male/atlas.json','utf8')) as {concepts:{name:string}[]};
  const words=new Set(atlas.concepts.flatMap(c=>c.name.toLowerCase().split(/[^a-z]+/)));
  for(const c of atlas.concepts)expect(spoken(c.name,'en'),c.name).not.toBe('');
  expect(Object.keys(RESPELL).filter(w=>!words.has(w))).toEqual([]);
 });
});
