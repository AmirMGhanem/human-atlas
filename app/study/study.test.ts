import {beforeEach, describe, expect, it, vi} from 'vitest';

// Preferences is native on iOS; in tests it is an in-memory map.
const prefs=new Map<string,string>();
vi.mock('@capacitor/preferences',()=>({Preferences:{
 get:async({key}:{key:string})=>({value:prefs.get(key)??null}),
 set:async({key,value}:{key:string;value:string})=>{prefs.set(key,value);},
 remove:async({key}:{key:string})=>{prefs.delete(key);},
}}));

const {grade,queue,status,today,INTERVALS,NEW_STATE,requeueAt}=await import('./leitner');
const {decodeSet,encodeSet,MAX_ITEMS}=await import('./share');
const {useStudy,migrateStudy,nativeStorage}=await import('./sets');

describe('leitner',()=>{
 const day=20000;
 it('knew climbs a box and waits that box\'s interval',()=>{
  let s=grade(NEW_STATE,'knew',day);expect(s).toEqual({box:1,due:day+INTERVALS[1],seen:day});
  s=grade(s,'knew',day);expect(s.box).toBe(2);expect(s.due).toBe(day+INTERVALS[2]);
  for(let k=0;k<10;k++)s=grade(s,'knew',day);expect(s.box).toBe(4);
 });
 it('again drops to box 0, due now; shaky holds at least box 1 and comes back tomorrow',()=>{
  const high={box:3,due:day+7,seen:day-7};
  expect(grade(high,'again',day)).toEqual({box:0,due:day,seen:day});
  expect(grade(high,'shaky',day)).toEqual({box:3,due:day+1,seen:day});
  expect(grade(NEW_STATE,'shaky',day).box).toBe(1);
 });
 it('status: new until seen, known from box 2',()=>{
  expect(status(NEW_STATE)).toBe('new');
  expect(status({box:1,due:day,seen:day})).toBe('shaky');
  expect(status({box:2,due:day,seen:day})).toBe('known');
 });
 it('queue: due mode keeps new and overdue, lowest boxes first, stable',()=>{
  const items=[{id:'a',box:2,due:day+3,seen:day},{id:'b',box:0,due:0,seen:0},{id:'c',box:1,due:day-1,seen:day-2},{id:'d',box:0,due:0,seen:0}];
  expect(queue(items,'due',day).map(x=>x.id)).toEqual(['b','d','c']);
  expect(queue(items,'all',day).map(x=>x.id)).toEqual(['b','d','c','a']);
  expect(queue(items,'shaky',day).map(x=>x.id)).toEqual(['b','d','c']);
 });
 it('today uses the local calendar day',()=>{
  expect(today(new Date(2026,0,1,0,5))).toBe(today(new Date(2026,0,1,23,55)));
  expect(today(new Date(2026,0,2,0,5))-today(new Date(2026,0,1,23,55))).toBe(1);
 });
 it('missed cards come back after a few cards, or at the end',()=>{expect(requeueAt(10)).toBe(3);expect(requeueAt(1)).toBe(1);});
});

describe('share codes',()=>{
 it('round-trips names (Hebrew too), ids and notes',()=>{
  const set={name:'גפה עליונה – מבחן',items:[{concept:'FMA9629',note:'starts abduction'},{concept:'system:muscular',note:''}]};
  const code=encodeSet(set,true);
  expect(code.startsWith('BE1-')).toBe(true);
  const back=decodeSet(`Look at this set\n${code}\nhttps://apps.apple.com`);
  expect(back).toEqual({ok:true,set});
 });
 it('leaves notes out unless asked',()=>{
  const back=decodeSet(encodeSet({name:'x',items:[{concept:'FMA1',note:'private'}]},false));
  expect(back.ok&&back.set.items[0].note).toBe('');
 });
 it('rejects text without a code, and garbage',()=>{
  expect(decodeSet('hello')).toEqual({ok:false,reason:'none'});
  expect(decodeSet('BE1-AAAAAAAA')).toEqual({ok:false,reason:'invalid'});
  expect(decodeSet('BE1-'+btoa('{"n":5}'))).toEqual({ok:false,reason:'invalid'});
 });
 it('drops duplicates and bad ids, caps the size',()=>{
  const ids=[9629,9629,-3,'',{},...Array.from({length:600},(_,i)=>i+1)];
  const code='BE1-'+btoa(JSON.stringify({n:'big',i:ids})).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const r=decodeSet(code);expect(r.ok).toBe(true);
  if(r.ok){expect(r.set.items[0].concept).toBe('FMA9629');expect(r.set.items.length).toBeLessThanOrEqual(MAX_ITEMS);expect(new Set(r.set.items.map(i=>i.concept)).size).toBe(r.set.items.length);}
 });
});

describe('study sets',()=>{
 beforeEach(()=>{prefs.clear();useStudy.setState({sets:[],lastSetId:null});});
 it('creates, adds without duplicates, notes, reorders and deletes with undo',()=>{
  const s=useStudy.getState();const id=s.createSet('  Upper   limb ');
  expect(useStudy.getState().sets[0].name).toBe('Upper limb');
  expect(s.addItem(id,'FMA1')).toBe(true);expect(s.addItem(id,'FMA1')).toBe(false);s.addItem(id,'FMA2');
  s.setNote(id,'FMA2','note');s.moveItem(id,1,0);
  expect(useStudy.getState().sets[0].items.map(i=>[i.concept,i.note])).toEqual([['FMA2','note'],['FMA1','']]);
  const del=s.deleteSet(id)!;expect(useStudy.getState().sets).toHaveLength(0);
  s.restoreSet(del.set,del.at);expect(useStudy.getState().sets[0].id).toBe(id);
 });
 it('grades items and resets progress',()=>{
  const s=useStudy.getState();const id=s.createSet('x');s.addItem(id,'FMA1');s.grade(id,'FMA1','knew');
  expect(useStudy.getState().sets[0].items[0].box).toBe(1);
  s.resetProgress(id);expect(useStudy.getState().sets[0].items[0]).toMatchObject({box:0,seen:0});
 });
 it('imports a shared set as a new set',()=>{
  const id=useStudy.getState().importSet({name:'Shared',items:[{concept:'FMA1',note:'n'}]});
  expect(useStudy.getState().sets.find(s=>s.id===id)?.items[0]).toMatchObject({concept:'FMA1',note:'n',box:0});
 });
 it('persists to native storage with a backup, and loads from the backup if the main copy is corrupt',async()=>{
  useStudy.getState().createSet('Saved');
  await new Promise(r=>setTimeout(r,0));
  expect(prefs.get('body-explorer.study')).toContain('Saved');
  expect(prefs.get('body-explorer.study.backup')).toContain('Saved');
  prefs.set('body-explorer.study','{broken');
  const loaded=await nativeStorage.getItem('body-explorer.study');
  expect(JSON.parse(loaded as string).state.sets[0].name).toBe('Saved');
 });
 it('repairs malformed stored data instead of failing',()=>{
  const out=migrateStudy({sets:[{id:'a',name:'',items:[{concept:'FMA1',box:99},{concept:'FMA1'},{nope:1}]},{bad:true}],lastSetId:5},0);
  expect(out.sets).toHaveLength(1);
  expect(out.sets[0]).toMatchObject({name:'Study set',exam:''});
  expect(out.sets[0].items).toEqual([{concept:'FMA1',note:'',added:0,box:4,due:0,seen:0}]);
  expect(out.lastSetId).toBeNull();
 });
});
