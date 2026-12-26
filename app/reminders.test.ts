import {describe,expect,it,vi} from 'vitest';
// No device storage under Node.
vi.mock('@capacitor/preferences',()=>({Preferences:{get:async()=>({value:null}),set:async()=>{},remove:async()=>{}}}));
import {FACT_ID,factPlan,parseTime,reminderPlan} from './reminders';
import {factOf,localFacts} from './study/texts';
import {today} from './study/leitner';

describe('daily reminder schedule',()=>{
 const morning=new Date(2027,0,10,8,0);
 it('starts today when the time is still ahead and the daily is not done',()=>{
  const p=reminderPlan(morning,'19:00',false);
  expect(p).toHaveLength(14);
  expect(p[0].at.getHours()).toBe(19);
  expect(p[0].day).toBe(today(morning));
  expect(p[13].day-p[0].day).toBe(13);
 });
 it('skips today once the daily is done, and when the time has passed',()=>{
  expect(reminderPlan(morning,'19:00',true)[0].day).toBe(today(morning)+1);
  expect(reminderPlan(new Date(2027,0,10,20,0),'19:00',false)[0].day).toBe(today(morning)+1);
 });
 it('keeps the clock time across a daylight-saving change',()=>{
  const p=reminderPlan(new Date(2027,2,20,8,0),'07:30',false);
  expect(p.every(x=>x.at.getHours()===7&&x.at.getMinutes()===30)).toBe(true);
 });
 it('falls back to the default for a malformed time',()=>{
  expect(parseTime('25:99')).toEqual([19,0]);
  expect(parseTime('7:05')).toEqual([7,5]);
 });
});

describe('daily fact notifications',()=>{
 const facts=localFacts(Array.from({length:90},(_,i)=>({id:`f${i}`,title:`Title ${i}`,text:`Text ${i} `.repeat(40),concept:'FMA1',sources:['x']})),null);
 const early=new Date(2027,0,10,8,0);
 it('carries each day’s own fact for two weeks, at its time, and opens that day',()=>{
  const p=factPlan(facts,early,'09:00',0);
  expect(p).toHaveLength(14);
  for(const n of p){
   expect(n.schedule.at.getHours()).toBe(9);expect(n.extra).toEqual({kind:'fact',day:today(n.schedule.at)});
   expect(n.title).toBe(factOf(facts,n.extra.day)!.title.text);expect(n.body.length).toBeLessThanOrEqual(140);
  }
 });
 it('leaves today out once its fact was read, and falls back to nine for a malformed time',()=>{
  expect(factPlan(facts,early,'09:00',today(early))[0].extra.day).toBe(today(early)+1);
  expect(factPlan(facts,early,'',0)[0].schedule.at.getHours()).toBe(9);
  expect(factPlan([],early,'09:00',0)).toEqual([]);
 });
 it('never uses the ids of the challenge (7100-7114) or trial (7200) reminders',()=>{
  const ids=factPlan(facts,early,'09:00',0).map(n=>n.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(Math.min(...ids)).toBe(FACT_ID);expect(ids.every(i=>i>=7300&&i<=7314)).toBe(true);
 });
});
