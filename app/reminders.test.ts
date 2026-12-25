import {describe,expect,it,vi} from 'vitest';
// No device storage under Node.
vi.mock('@capacitor/preferences',()=>({Preferences:{get:async()=>({value:null}),set:async()=>{},remove:async()=>{}}}));
import {parseTime,reminderPlan} from './reminders';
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
