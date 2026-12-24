import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@capacitor/preferences',()=>({Preferences:{get:async()=>({value:null}),set:async()=>{},remove:async()=>{}}}));
const {KEEP_ROUNDS,pastRounds,repairPlay,usePlay}=await import('./progress'),{DEFAULT_SETUP}=await import('./engine'),{today}=await import('../study/leitner');
const a=(id:string,found:boolean)=>({id,found,tries:1,ms:900});
const play=(mode:'find'|'daily',answers=[a('x',true),a('y',false)],now=Date.now())=>usePlay.getState().finish({mode,setup:mode==='daily'?null:{...DEFAULT_SETUP,topic:'bones'},answers,total:answers.length,score:300,bestCombo:1,complete:true},now);

describe('history',()=>{
 beforeEach(()=>usePlay.setState({history:[],hydrated:true}));
 it('keeps each finished round, newest first, with what was missed',()=>{
  play('find',undefined,1000);play('daily',undefined,2000);
  const h=usePlay.getState().history;
  expect(h.map(p=>p.mode)).toEqual(['daily','find']);
  expect(h[1]).toMatchObject({at:1000,score:300,right:1,total:2,topic:'bones',missed:['y']});
 });
 it('leaves out a round without answers and keeps a limited number',()=>{
  play('find',[]);expect(usePlay.getState().history).toEqual([]);
  for(let i=0;i<KEEP_ROUNDS+5;i++)play('find');expect(usePlay.getState().history).toHaveLength(KEEP_ROUNDS);
 });
 it('fills in older daily challenges once each',()=>{
  const now=Date.now(),day=today(new Date(now));play('daily',undefined,now);
  const list=pastRounds(usePlay.getState().history,[{day:day-3,found:4,total:5},{day,found:1,total:2}]);
  expect(list).toHaveLength(2);expect('score' in list[1]).toBe(false);expect(today(new Date(list[1].at))).toBe(day-3);
 });
 it('survives malformed storage',()=>{
  expect(repairPlay({history:[null,{at:5},{at:9,mode:'rush',topic:'nope',missed:[1,'k']}]}).history).toEqual([{at:9,mode:'rush',score:0,right:0,total:0,stars:0,topic:'all',missed:['k']}]);
  expect(repairPlay({}).history).toEqual([]);
 });
});
