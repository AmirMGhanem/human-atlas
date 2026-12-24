import {describe, expect, it} from 'vitest';
import {badgeProgress, choicesFor, comboOf, COUNTS, DEFAULT_SETUP, distinct, levelOf, makeRound, multiplier, points, ranked, rankOf, rng, stars, weekEnds, weekOf, xpAt, type World} from './engine';
import {level, sideless, type Findable} from '../study/game';

const scenes=['muscles','bones','organs','arteries','veins','nerves'] as const;
const pool:Findable[]=Array.from({length:240},(_,i)=>({id:`C${i}`,scene:scenes[Math.floor(i/2)%6],seen:[20000,4000,600][Math.floor(i/12)%3]}));
const num=(id:string)=>+id.slice(1);
const w:World={name:id=>`${num(id)%2?'left':'right'} structure ${num(id)>>1}`,label:id=>`S${num(id)>>1}${num(id)%2?'l':'r'}`,pos:id=>[num(id)%2?1:-1,num(id)/10,0],mirror:id=>`C${num(id)^1}`,overlap:()=>false};
const bare=(id:string)=>sideless(w.name(id));

describe('rounds',()=>{
 it('asks as many as chosen, never one structure twice, only from the topic and level',()=>{
  for(const count of COUNTS){
   const q=makeRound('find',{...DEFAULT_SETUP,topic:'all',level:'mixed',count},pool,w,rng(count));
   expect(q).toHaveLength(count);expect(new Set(q.map(x=>bare(x.id))).size).toBe(count);
  }
  const bones=makeRound('name',{...DEFAULT_SETUP,topic:'bones',level:'hard',count:20},pool,w,rng(4));
  for(const q of bones){const f=pool.find(p=>p.id===q.id)!;expect(f.scene).toBe('bones');expect(level(f.seen)).toBe('hard');}
 });
 it('offers four different names of the same kind on the same side, the right one among them',()=>{
  for(let i=0;i<pool.length;i++){
   const c=choicesFor(pool[i],pool,w,rng(i))!;
   expect(c).toHaveLength(4);expect(c).toContain(pool[i].id);expect(new Set(c.map(bare)).size).toBe(4);
   expect(new Set(c.map(id=>num(id)%2)).size).toBe(1);
  }
 });
 it('never shows two options that read the same in the player’s language',()=>{
  const same={...w,label:(id:string)=>`S${(num(id)>>1)%20}`};
  for(let i=0;i<40;i++){const c=choicesFor(pool[i],pool,same,rng(i));if(c)expect(new Set(c.map(same.label)).size).toBe(4);}
 });
 it('never offers a structure that shares a piece with the lit one',()=>{
  const next=choicesFor(pool[0],pool,w,rng(1))!.filter(id=>id!==pool[0].id),bad={...w,overlap:(a:string)=>next.includes(a)};
  expect(choicesFor(pool[0],pool,bad,rng(1))!.some(id=>next.includes(id))).toBe(false);
 });
 it('gives up on options rather than inventing them',()=>expect(choicesFor(pool[0],pool.slice(0,4),w,rng(1))).toBeNull());
 it('survival climbs from easy to hard; rush starts easy and does not run out',()=>{
  const s=makeRound('survival',DEFAULT_SETUP,pool,w,rng(9)),lv=s.map(q=>level(pool.find(p=>p.id===q.id)!.seen));
  expect(lv.slice(0,5).every(l=>l==='easy')).toBe(true);expect(lv.slice(5,12).every(l=>l==='medium')).toBe(true);expect(lv[12]).toBe('hard');
  const tiny=makeRound('rush',{...DEFAULT_SETUP,topic:'nerves'},pool.filter(f=>f.scene==='nerves').slice(0,10),w,rng(2),pool);
  expect(tiny.length).toBeGreaterThan(100);for(let i=1;i<tiny.length;i++)expect(tiny[i].id).not.toBe(tiny[i-1].id);
  expect(makeRound('rush',DEFAULT_SETUP,[],w)).toEqual([]);
 });
 it('only the full mix counts for the leaderboard',()=>{
  expect(ranked('rush',DEFAULT_SETUP)).toBe(true);expect(ranked('rush',{...DEFAULT_SETUP,topic:'bones'})).toBe(false);
  expect(ranked('survival',{...DEFAULT_SETUP,ask:'name'})).toBe(false);expect(ranked('find',DEFAULT_SETUP)).toBe(false);
 });
 it('counts left and right once',()=>expect(distinct(pool,w)).toHaveLength(120));
});

describe('scoring',()=>{
 const q={level:'medium' as const,kind:'find' as const,tries:1,ms:60_000,combo:1};
 it('pays for difficulty, speed, first tries and combos',()=>{
  expect(points(q)).toBe(150);expect(points({...q,level:'hard'})).toBe(200);expect(points({...q,ms:0})).toBe(225);
  expect(points({...q,tries:2,combo:0})).toBe(90);expect(points({...q,combo:3})).toBe(300);expect(points({...q,kind:'name'})).toBe(105);
  expect([1,2,3,6,10,50].map(multiplier)).toEqual([1,1,2,3,4,4]);
 });
 it('knows the running combo of a resumed round',()=>{
  const a=(found:boolean,tries=1)=>({id:'x',found,tries,ms:1});
  expect(comboOf([a(true),a(false),a(true),a(true)])).toBe(2);expect(comboOf([a(true),a(true,2)])).toBe(0);expect(comboOf([])).toBe(0);
 });
 it('gives stars for accuracy, and for reach in the endless modes',()=>{
  const n=(k:number,tries=1)=>Array.from({length:k},()=>({id:'x',found:true,tries,ms:1}));
  expect(stars('find',n(10),10)).toBe(3);expect(stars('find',n(10,2),10)).toBe(1);expect(stars('daily',n(3),5)).toBe(1);expect(stars('find',[],10)).toBe(0);
  expect(stars('rush',n(10),120)).toBe(2);expect(stars('survival',n(25),120)).toBe(3);
 });
});

describe('levels and weeks',()=>{
 it('levels start where they say',()=>{for(let l=1;l<60;l++){expect(levelOf(xpAt(l))).toBe(l);if(l>1)expect(levelOf(xpAt(l)-1)).toBe(l-1);}});
 it('ranks follow levels',()=>expect([1,2,3,9,10,19,20,99].map(rankOf)).toEqual(['curious','curious','explorer','student','navigator','dissector','professor','legend']));
 it('weeks turn on Monday 00:00 UTC',()=>{
  const mon=Date.UTC(2026,11,28);expect(new Date(mon).getUTCDay()).toBe(1);
  expect(weekOf(mon)).toBe(weekOf(mon-1)+1);expect(weekOf(mon+6.9*864e5)).toBe(weekOf(mon));expect(weekEnds(weekOf(mon-1))).toBe(mon);
 });
 it('badges fill up and stop at one',()=>{
  const p=badgeProgress({rounds:3,dailies:0,streak:14,flawless:false,bestCombo:5,rushRight:10,survivalRight:0,level:1,right:50,organs:5});
  expect(p).toMatchObject({first:1,daily:0,streak7:1,combo10:.5,rush10:1,rush20:.5,found100:.5,organs:1,flawless:0});
 });
});
