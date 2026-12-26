import {readFileSync} from 'node:fs';
import {beforeEach, describe, expect, it, vi} from 'vitest';
vi.mock('@capacitor/preferences',()=>({Preferences:{get:async()=>({value:null}),set:async()=>{},remove:async()=>{}}}));
import {buildIndex} from './atlas-index';
import {openTarget, parseTarget} from './open';
import {searchItems, versionOf} from './spotlight';
import {isGoodRound, isPause, ratingAllowed} from './rating';
import {useAtlas} from './store';
import {useStudy} from './study/sets';
import {usePlay} from './play/progress';
import {LANGUAGES} from './languages';
import {today} from './study/leitner';
import type {StudyData} from './study/data';
import type {Findable} from './study/game';

const read=(f:string)=>JSON.parse(readFileSync(`public/atlas/male/${f}`,'utf8'));
const index=buildIndex(read('atlas.json'));
const raw=read('study.json') as {sets:StudyData['sets'];findable:[string,Findable['scene'],number][];pool:string[]};
const findable=new Map(raw.findable.map(([id,scene,seen])=>[id,{id,scene,seen}]));
const study:StudyData={sets:raw.sets,findable,pool:raw.pool.map(id=>findable.get(id)!).filter(Boolean)};
const german=new Map(Object.entries(read('i18n/de.json').names as Record<string,string>));
const items=(lang:'en'|'de')=>searchItems({index,study,cards:null,names:lang==='en'?null:german,lang});

const blank={index:null,study:null,game:null,review:null,sheet:null,room:null,play:null,selection:null,adding:null,showingSet:null};
const loaded=()=>{useAtlas.setState({index,study});useStudy.setState({hydrated:true});usePlay.setState({hydrated:true});};

describe('opening what search or Siri asked for',()=>{
 beforeEach(()=>{vi.useFakeTimers();useAtlas.setState(blank as never);useStudy.setState({hydrated:false,daily:null});usePlay.setState({hydrated:false});});
 it('knows its own targets and nothing else',()=>{
  expect(parseTarget('organ:heart')).toEqual({kind:'organ',room:'heart'});
  expect(parseTarget('rush')).toEqual({kind:'game',mode:'rush'});
  expect(parseTarget('move')).toEqual({kind:'move'});
  for(const s of ['','organ:','organ:spleen','https://x.y','pro'])expect(parseTarget(s),s).toBeNull();
 });
 it('waits for a cold start, and the last request wins',()=>{
  openTarget('organ:eye');openTarget('daily');vi.advanceTimersByTime(3000);
  expect(useAtlas.getState().game).toBeNull();
  loaded();vi.advanceTimersByTime(300);
  expect(useAtlas.getState().room).toBeNull();expect(useAtlas.getState().game?.mode).toBe('daily');
 });
 it('opens structures, sets, organs and games from any screen',()=>{
  loaded();useAtlas.getState().openPlay('boards');
  openTarget('structure:FMA9611');expect(useAtlas.getState()).toMatchObject({play:null,room:null,sheet:null,selection:{concept:'FMA9611'}});
  openTarget('organ:lungs');expect(useAtlas.getState()).toMatchObject({room:'lungs',play:null});
  openTarget('set:arm-muscles');expect(useAtlas.getState()).toMatchObject({room:null,sheet:'study',studyAt:{kind:'ready',id:'arm-muscles'}});
  openTarget('set:gone');expect(useAtlas.getState().studyAt).toEqual({kind:'home'});
  openTarget('survival');expect(useAtlas.getState().game?.mode).toBe('survival');
 });
 it('opens the fact a notification promised: that day’s, today’s when it is today, never one to come',()=>{
  loaded();const d=today();
  expect(parseTarget('fact:x')).toBeNull();
  openTarget(`fact:${d-2}`);expect(useAtlas.getState()).toMatchObject({sheet:'study',studyAt:{kind:'fact',day:d-2}});
  for(const s of ['fact',`fact:${d}`,`fact:${d+3}`]){openTarget(s);expect(useAtlas.getState().studyAt,s).toEqual({kind:'fact'});}
 });
 it('never interrupts a round, but leaves finished results',()=>{
  loaded();openTarget('rush');const g=useAtlas.getState().game!;
  openTarget('organ:heart');expect(useAtlas.getState()).toMatchObject({room:null,game:{rid:g.rid}});
  useAtlas.setState({game:{...g,phase:'done'}});openTarget('organ:heart');
  expect(useAtlas.getState()).toMatchObject({room:'heart',game:null,play:null});
 });
});

describe('entries for iPhone search',()=>{
 const en=items('en'),de=items('de');
 it('covers organs, sets and structures once each, and every entry opens something',()=>{
  expect(new Set(en.map(i=>i.id)).size).toBe(en.length);
  expect(en.length).toBeGreaterThan(1000);
  expect(en.filter(i=>i.title==='Femur')).toHaveLength(1);
  for(const i of en){
   const t=parseTarget(i.id);expect(i.title&&t,i.id).toBeTruthy();
   if(t!.kind==='structure')expect(index.concept(t!.id),i.id).toBeDefined();
  }
 });
 it('leaves intimate structures out',()=>{
  const hidden=en.filter(i=>{const t=parseTarget(i.id);return t?.kind==='structure'&&index.concept(t.id)!.parts.every(p=>index.atlas.parts[p].intimate==='hide');});
  expect(hidden).toEqual([]);
 });
 it('uses the app’s language, still finds English, and only changes when the content does',()=>{
  const femur=de.find(i=>i.id==='structure:FMA9611')!;
  expect(femur.title).toBe(german.get('FMA9611'));
  expect([femur.title,...femur.keywords]).toContain('Femur');
  expect(de.find(i=>i.id==='organ:heart')!.keywords).toEqual(['Herz','Heart']);
  expect(versionOf(items('de'))).toBe(versionOf(de));expect(versionOf(en)).not.toBe(versionOf(de));
 });
 it('has text for organs in every language',()=>{
  for(const {code} of LANGUAGES)for(const i of searchItems({index,study,cards:null,names:null,lang:code}).slice(0,5))expect(i.title&&i.text,code).toBeTruthy();
 });
});

describe('when to ask for a rating',()=>{
 const o={stars:2,isBest:false,previous:null as number|null,badges:[] as string[]};
 it('only after a round that felt good',()=>{
  expect(isGoodRound(o,9)).toBe(false);
  expect(isGoodRound({...o,stars:3},5)).toBe(true);
  expect(isGoodRound({...o,isBest:true},9)).toBe(false);
  expect(isGoodRound({...o,isBest:true,previous:400},9)).toBe(true);
  expect(isGoodRound({...o,stars:0,badges:['first']},2)).toBe(false);
 });
 it('from the second day of use, then not again for 120 days',()=>{
  const st=(activity:number[],ratingAsked:number[]=[])=>({firstDay:activity[0]??null,activity,ratingAsked}) as never;
  expect(ratingAllowed(st([]),100)).toBe(false);
  expect(ratingAllowed(st([100]),100)).toBe(false);
  expect(ratingAllowed(st([100,101]),101)).toBe(true);
  expect(ratingAllowed(st([100,101],[101]),220)).toBe(false);
  expect(ratingAllowed(st([100,101],[101]),221)).toBe(true);
 });
 it('only at a pause: not over results, flashcards, an organ, settings or a round’s setup',()=>{
  const s=blank as never as Parameters<typeof isPause>[0];
  for(const x of [{},{play:'home'},{sheet:'study'}])expect(isPause({...s,...x} as never),JSON.stringify(x)).toBe(true);
  for(const x of [{game:{}},{review:{}},{room:'heart'},{sheet:'settings'},{sheet:'pro'},{play:{setup:'rush'}},{selection:{}},{adding:'x'}])expect(isPause({...s,...x} as never),JSON.stringify(x)).toBe(false);
 });
});
