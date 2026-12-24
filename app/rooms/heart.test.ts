import {describe, expect, it} from 'vitest';
import {beatAt, ecgAt, soundTimes, systoleSeconds} from './beat';
import {JOURNEY, QUIZ} from './journey';
import {EN} from '../locales/en';

const RATES=[45,68,100,142,180];
describe('heartbeat',()=>{
 it('fits in one beat and ends relaxed at every rate',()=>{
  for(const bpm of RATES){
   const period=60/bpm,end=beatAt(period-1e-3,bpm),start=beatAt(0,bpm);
   for(const b of [start,end]){expect(b.ventricles,`${bpm}`).toBeLessThan(.02);expect(b.outflow).toBeLessThan(.02);expect(b.inflow).toBeGreaterThan(.98);}
   expect(soundTimes(bpm)[1]).toBeLessThan(period);
   expect(Math.abs(ecgAt(period,bpm)-ecgAt(0,bpm)),`ecg ${bpm}`).toBeLessThan(.03);
  }
 });
 it('never has both sets of valves open, and squeezes the atria first',()=>{
  for(const bpm of RATES){
   let atria=0,vent=0,pa=-1,pv=-1;
   for(let t=0;t<60/bpm;t+=.002){const b=beatAt(t,bpm);expect(Math.min(b.inflow,b.outflow)).toBeLessThan(.25);if(b.atria>atria){atria=b.atria;pa=t;}if(b.ventricles>vent){vent=b.ventricles;pv=t;}}
   expect(vent).toBeGreaterThan(.95);expect(pa).toBeLessThan(pv);
  }
 });
 it('shortens rest more than the squeeze as it speeds up',()=>{
  const rest=(b:number)=>60/b-systoleSeconds(b);
  expect(rest(140)/rest(60)).toBeLessThan(systoleSeconds(140)/systoleSeconds(60));
 });
});
describe('blood route',()=>{
 it('is one unbroken path with the answer among three different options',()=>{
  QUIZ.forEach((q,i)=>{
   expect(q.options).toContain(q.answer);expect(new Set(q.options).size).toBe(3);expect(q.options).not.toContain(q.at);
   if(i)expect(q.at).toBe(QUIZ[i-1].answer);
   expect(`heart.${q.answer}` in EN).toBe(true);
  });
  expect(JOURNEY).toHaveLength(8);
 });
});
