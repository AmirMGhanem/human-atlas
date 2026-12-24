import {describe, expect, it} from 'vitest';
import {EN} from './locales/en';
import {LANGUAGES} from './languages';
import {isMissesSet, LOCALES, setLabel, translate} from './i18n';
import {norm} from './search';

const ph=(s:string)=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join(',');
const forms=(v:unknown)=>typeof v==='string'?[v]:Object.values(v as Record<string,string>);

describe('locales',()=>{
 for(const {code} of LANGUAGES)it(`${code} has every string, with the same placeholders`,()=>{
  const loc=LOCALES[code] as Record<string,unknown>;
  for(const [k,v] of Object.entries(EN)){
   expect(loc[k],`${code} ${k}`).toBeDefined();
   const want=ph(forms(v).at(-1)!);
   for(const f of forms(loc[k]))for(const p of ph(f).split(',').filter(Boolean))expect(want.split(','),`${code} ${k}`).toContain(p);
  }
  expect(Object.keys(loc).filter(k=>!(k in EN))).toEqual([]);
 });
 it('picks plural forms and Western digits',()=>{
  expect(translate('en','game.triesLeft',{n:1})).toBe('1 try left');
  expect(translate('en','game.triesLeft',{n:2})).toBe('2 tries left');
  expect(translate('ar','game.dailyN',{n:12})).toContain('12');
 });
});

describe('search normalisation',()=>{
 it('ignores Arabic vowel marks and letter variants, Hebrew points, accents and width',()=>{
  expect(norm('الشِّرْيَان')).toBe(norm('الشريان'));
  expect(norm('أذين')).toBe(norm('اذين'));
  expect(norm('שְׁרִיר')).toBe(norm('שריר'));
  expect(norm('Músculo')).toBe('musculo');
  expect(norm('ＡＢＣ')).toBe('abc');
 });
 it('keeps Japanese voiced kana distinct and whole',()=>{
  expect(norm('ガ')).not.toBe(norm('カ'));
  expect(norm('大腿二頭筋')).toBe('大腿二頭筋');
  expect(norm('ガングリオン')).toBe('ガングリオン');
 });
});
describe('names of study sets',()=>{
 const ready=[{name:{en:'Muscles of the arm',he:'שרירי הזרוע'}}];
 it('shows names the app gave in the current language, whichever language they were stored in',()=>{
  expect(setLabel('en','שרירי הזרוע',ready)).toBe('Muscles of the arm');
  expect(setLabel('he','Muscles of the arm',ready)).toBe('שרירי הזרוע');
  for(const {code} of LANGUAGES){const n=translate(code,'play.missesSet');expect(isMissesSet(n)).toBe(true);expect(setLabel('en',n)).toBe('Game misses');}
 });
 it('leaves names the student typed alone',()=>{expect(setLabel('en','מבחן ינואר',ready)).toBe('מבחן ינואר');});
});
