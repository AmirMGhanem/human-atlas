import {describe, expect, it, vi} from 'vitest';
vi.mock('@capacitor/preferences',()=>({Preferences:{get:async()=>({value:null}),set:async()=>{},remove:async()=>{}}}));
import type {Findable} from '../study/game';
import {rng} from '../study/game';
import type {World} from '../play/engine';
import {areaState, knowledge, levelOf, record, weakest} from './knowledge';
import {areaScores, makeExam, mark, percent, weakArea} from './practical';
import {examDay, makePlan} from './planner';
import {EMPTY, repair, useExam} from './store';
import {examsLeft, nextFreeExam, planOpen, roomsLeft, FREE_ROOMS} from '../entitlements';
import {mayOffer} from '../offer';
import {isGift, usePro} from '../pro';
import {holdingOf, subLine} from '../shop';
import {trialReminderAt} from '../reminders';

const free={pro:false,gift:false,available:true},pro={...free,pro:true},gift={...free,gift:true,available:false},noShop={...free,available:false};
const at=(y:number,m:number,d:number,h=12)=>new Date(y,m-1,d,h).getTime();

describe('what is free',()=>{
 it('gives one exam a calendar month',()=>{
  const now=new Date(2027,0,31,23,59);
  expect(examsLeft(free,[],now)).toBe(1);
  expect(examsLeft(free,[{at:at(2027,1,1,0)}],now)).toBe(0);
  expect(examsLeft(free,[{at:at(2027,1,1)},{at:at(2027,1,9)}],now)).toBe(0);
  expect(examsLeft(free,[{at:at(2027,1,31)}],new Date(2027,1,1,0,0))).toBe(1);
  expect(examsLeft(free,[{at:at(2026,1,15)}],new Date(2027,0,15))).toBe(1);
  expect(nextFreeExam(new Date(2027,11,31))).toEqual(new Date(2028,0,1));
 });
 it('gives three rooms a day and counts a room once',()=>{
  useExam.setState({rooms:{day:0,codes:[]}});const s=useExam.getState;
  s().roomStarted('AAAA',10);s().roomStarted('AAAA',10);
  expect(roomsLeft(free,s().rooms,10)).toBe(FREE_ROOMS-1);
  s().roomStarted('BBBB',10);s().roomStarted('CCCC',10);s().roomStarted('DDDD',10);
  expect(roomsLeft(free,s().rooms,10)).toBe(0);
  expect(roomsLeft(free,s().rooms,11)).toBe(FREE_ROOMS);
  s().roomStarted('EEEE',11);expect(s().rooms).toEqual({day:11,codes:['EEEE']});
 });
 it('opens the first three days of a plan',()=>{
  expect([10,11,12,13].map(d=>planOpen(d,10,free))).toEqual([true,true,true,false]);
  expect(planOpen(10,null,free)).toBe(false);
 });
 it('limits nothing with Pro, as a gift, or when Pro cannot be bought',()=>{
  for(const p of [pro,gift,noShop]){
   expect(examsLeft(p,[{at:Date.now()}])).toBeNull();expect(roomsLeft(p,{day:1,codes:['a','b','c','d']},1)).toBeNull();expect(planOpen(99,1,p)).toBe(true);
  }
 });
});

describe('when Pro is offered',()=>{
 const o={...free,day:20,firstDay:10,closed:null};
 it('never on the first day, nor before anything was done',()=>{
  expect(mayOffer(o)).toBe(true);expect(mayOffer({...o,day:10})).toBe(false);expect(mayOffer({...o,firstDay:null})).toBe(false);expect(mayOffer({...o,day:11})).toBe(true);
 });
 it('stays quiet for seven days after being closed',()=>{
  expect([14,15,19].map(closed=>mayOffer({...o,closed}))).toEqual([false,false,false]);
  expect(mayOffer({...o,closed:13})).toBe(true);
 });
 it('never to someone who has it, where it is a gift, or where it cannot be bought',()=>{for(const p of [pro,gift,noShop])expect(mayOffer({...o,...p})).toBe(false);});
 it('knows Israel by its App Store country',()=>{expect(isGift('ISR')).toBe(true);expect(isGift('IL')).toBe(true);expect(isGift('USA')).toBe(false);expect(isGift(null)).toBe(false);expect(usePro.getState().showing).toBeNull();});
});

describe('the subscription in Settings',()=>{
 const end='2027-03-21T10:00:00Z',until=Date.parse(end),now=Date.parse('2027-03-10T10:00:00Z');
 const e=(o:object)=>({periodType:'NORMAL',willRenew:true,expirationDate:end,billingIssueDetectedAt:null,productIdentifier:'com.burrowcode.bodyexplorer.pro.yearly',...o});
 const read=(o:object,active=true)=>holdingOf({entitlements:{active:active?{pro:e(o)}:{},all:{pro:e(o)}}} as never,now);
 it('says what happens next, from what the store reports',()=>{
  expect(read({}).sub).toEqual({plan:'annual',state:'renews',until});
  expect(read({periodType:'TRIAL'}).sub).toMatchObject({state:'trial',until});
  expect(read({periodType:'TRIAL',willRenew:false}).sub).toMatchObject({state:'ends',until});
  expect(read({willRenew:false,productIdentifier:'com.burrowcode.bodyexplorer.pro.monthly'}).sub).toEqual({plan:'monthly',state:'ends',until});
 });
 it('shows a failed payment, also once Pro is paused, but not for ever',()=>{
  expect(read({willRenew:false,billingIssueDetectedAt:'2027-03-09T10:00:00Z'})).toMatchObject({pro:true,sub:{state:'billing'}});
  expect(read({willRenew:false,billingIssueDetectedAt:'2027-03-01T10:00:00Z'},false)).toMatchObject({pro:false,sub:{state:'billing'}});
  expect(read({willRenew:false,billingIssueDetectedAt:'2026-12-01T10:00:00Z'},false)).toMatchObject({pro:false,sub:null});
  expect(read({willRenew:false},false)).toEqual({pro:false,trialEnds:null,sub:null});
 });
 it('never guesses a date',()=>{
  expect(subLine({plan:'annual',state:'renews',until},now)).toEqual({key:'pro.sub.renews',date:until});
  expect(subLine({plan:'annual',state:'renews',until},until+1)).toBeNull();
  expect(subLine({plan:null,state:'ends',until:null},now)).toBeNull();
  expect(subLine({plan:'annual',state:'billing',until},until+1)).toEqual({key:'pro.sub.billing',date:null});
 });
});

describe('trial',()=>{
 const info=(e:object|null)=>({entitlements:{active:e?{pro:e}:{},all:{}}}) as never;
 it('is read from the entitlement',()=>{
  const end='2027-03-21T10:00:00Z';
  expect(holdingOf(info(null))).toEqual({pro:false,trialEnds:null,sub:null});
  expect(holdingOf(info({periodType:'TRIAL',willRenew:true,expirationDate:end}))).toMatchObject({pro:true,trialEnds:Date.parse(end)});
  expect(holdingOf(info({periodType:'TRIAL',willRenew:false,expirationDate:end})).trialEnds).toBeNull();
  expect(holdingOf(info({periodType:'NORMAL',willRenew:true,expirationDate:end})).trialEnds).toBeNull();
 });
 it('reminds two days before the end, by day, and never in the past',()=>{
  const r=trialReminderAt(at(2027,3,21,3),at(2027,3,14))!;
  expect([r.getDate(),r.getHours()]).toEqual([19,10]);
  expect(trialReminderAt(at(2027,3,21),at(2027,3,20))).toBeNull();
 });
});

describe('what the student knows',()=>{
 const T=(h:string,d=5)=>({h,d}),card=(box:number,seen=5)=>({box,due:0,seen});
 it('comes from the last answers and the flashcards',()=>{
  expect([T('0'),T('10'),T('1'),T('01'),T('011'),T('1h')].map(t=>levelOf(t,undefined))).toEqual(['weak','weak','learning','learning','known','learning']);
  expect([card(0),card(1),card(2),card(0,0)].map(c=>levelOf(undefined,c))).toEqual(['weak','learning','known',null]);
  expect(levelOf(T('0'),card(3))).toBe('learning');expect(levelOf(T('1'),card(3))).toBe('known');expect(levelOf(T('0'),card(1))).toBe('weak');
 });
 it('joins left and right, old misses and several sets',()=>{
  const name=(id:string)=>({a:'left deltoid',b:'right deltoid',c:'heart',d:'left ulna'})[id]??id;
  const k=knowledge({know:{deltoid:T('11')},cards:[{concept:'c',...card(0,3)},{concept:'c',...card(3,9)}],missedBefore:['b','d']},name);
  expect(Object.fromEntries(k)).toEqual({deltoid:'known',heart:'known',ulna:'weak'});
  expect(areaState({id:'x',items:['a','b','c','d','e']},k,name)).toEqual({id:'x',weak:1,learning:0,known:2,fresh:1});
 });
 it('keeps five answers and lists the most missed first',()=>{
  let log=record({}, '101010'.split('').map(o=>({key:'x',o})),3);expect(log.x).toEqual({h:'01010',d:3});
  log=record(log,[{key:'y',o:'0'},{key:'z',o:'0'}],4);
  expect(weakest(new Map([['y','weak'],['x','weak'],['z','weak'],['q','known']]),log)).toEqual(['x','y','z']);
 });
});

const pool:Findable[]=Array.from({length:60},(_,i)=>({id:`s${i}`,scene:'muscles',seen:i%10?2000:100}));
const world:World={name:id=>id,label:id=>id,pos:id=>[Number(id.slice(1)),0,0],mirror:()=>undefined,overlap:()=>false};
const areas=Array.from({length:6},(_,k)=>({id:`a${k}`,items:pool.slice(k*10,k*10+10).map(f=>f.id)}));

describe('the practical exam',()=>{
 const ex=makeExam(pool,areas,12,world,rng(3));
 it('asks different structures that can be seen, four answers each, a few per area',()=>{
  expect(ex).toHaveLength(12);expect(new Set(ex.map(s=>s.id)).size).toBe(12);
  for(const s of ex){expect(s.choices).toHaveLength(4);expect(s.choices).toContain(s.id);expect(Number(s.id.slice(1))%10).not.toBe(0);}
  expect(areaScores(ex,[],areas).map(a=>a.total)).toEqual([3,3,3,3]);
 });
 it('takes from more areas when the first run dry, and stops when there is nothing left',()=>{
  expect(makeExam(pool,areas,40,world,rng(1))).toHaveLength(40);expect(makeExam(pool,areas,99,world,rng(1))).toHaveLength(54);expect(makeExam([],areas,10,world)).toEqual([]);
 });
 it('marks it and names the weak area',()=>{
  const wrong=areaScores(ex,[],areas)[1].id,ids=areas.find(a=>a.id===wrong)!.items;
  const picked=ex.map(s=>ids.includes(s.id)?null:s.id),r=mark(ex,picked,areas,99,1000,'all');
  expect(r).toMatchObject({right:9,total:12,weak:wrong,at:99});expect(percent(r)).toBe(75);expect(r.missed).toHaveLength(3);
  expect(mark(ex,ex.map(s=>s.id),areas,1,1,'all').weak).toBeNull();
  expect(weakArea([{id:'one',right:0,total:1},{id:'two',right:1,total:3}])).toBe('two');
 });
});

describe('the study plan',()=>{
 const A=(id:string,fresh:number,weak=0,known=0)=>({id,fresh,weak,known,learning:0});
 it('covers every area, weakest first, and ends with a practice exam',()=>{
  const p=makePlan(100,110,[A('easy',10,0,10),A('hard',0,20)]);
  expect(p).toHaveLength(10);expect(p[0].tasks[0]).toEqual({kind:'learn',set:'hard',n:10});
  const n=(s:string)=>p.flatMap(d=>d.tasks).reduce((x,t)=>x+(t.kind==='learn'&&t.set===s?t.n:0),0);
  expect([n('easy'),n('hard')]).toEqual([10,20]);
  expect(p.at(-1)).toEqual({day:109,tasks:[{kind:'weak'},{kind:'exam'}]});expect(p.every(d=>d.tasks.length)).toBe(true);
 });
 it('fits what it can when time is short, and has nothing to say once the exam is here',()=>{
  const p=makePlan(1,3,Array.from({length:9},(_,i)=>A('a'+i,30)));
  expect(p).toHaveLength(2);expect(p[0].tasks.filter(t=>t.kind==='learn')).toHaveLength(3);
  expect(makePlan(5,5,[A('a',9)])).toEqual([]);expect(makePlan(5,6,[A('a',9)])[0].tasks[0]).toMatchObject({kind:'learn'});
 });
 it('reads dates',()=>{expect(examDay('1970-01-11')).toBe(10);expect(examDay('soon')).toBeNull();expect(examDay('')).toBeNull();});
});

describe('stored exam data',()=>{
 it('survives anything malformed',()=>{
  expect(repair(null)).toEqual(EMPTY);expect(repair('x')).toEqual(EMPTY);
  const r=repair({know:{a:{h:'10',d:2},b:{h:'zz'},c:null},exams:[{at:5,total:10,right:99,weak:3},{total:1}],date:'tomorrow',scope:['trunk','moon'],planStart:'x',rooms:null,todays:{tasks:[{kind:'learn',set:'s',n:4},{kind:'?'}],day:3,of:'q'}});
  expect(r.know).toEqual({a:{h:'10',d:2}});expect(r.exams).toEqual([{at:5,scope:'all',right:10,total:10,ms:0,weak:null,missed:[]}]);
  expect(r).toMatchObject({date:'',scope:['trunk'],planStart:null,rooms:{day:0,codes:[]},todays:{day:3,of:'q',tasks:[{kind:'learn',set:'s',n:4}]}});
 });
 it('keeps the plan when the date moves, and starts a new one after the exam',()=>{
  useExam.setState({...EMPTY});const s=useExam.getState;
  s().setExam('1970-02-01',['trunk'],10);expect(s()).toMatchObject({planStart:10,asked:true,scope:['trunk']});
  s().setExam('1970-02-05',[],12);expect(s().planStart).toBe(10);
  s().setExam('',[],13);s().setExam('1970-02-05',[],14);expect(s().planStart).toBe(10);
  s().setExam('1970-04-01',[],60);expect(s().planStart).toBe(60);
 });
});
