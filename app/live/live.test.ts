import {beforeEach, describe, expect, it, vi} from 'vitest';
vi.mock('@capacitor/preferences',()=>({Preferences:{get:async()=>({value:null}),set:async()=>{},remove:async()=>{}}}));
import {readFileSync} from 'node:fs';
import {buildIndex} from '../atlas-index';
import {useAtlas} from '../store';
import {usePlay} from '../play/progress';
import {parseTarget} from '../open';
import {joinUrl} from '../links';
import {createRoom, isCode, joinRoom, leaveRoom, seatOpen, tidyCode, useLive, type RoomState} from './client';
import {decode, encode, isLook, lockOf, LOCKS, shuffled, SIZE, SLOTS, type Slot} from './look';
import {useMe} from './me';
import {qr, QR_SIZE} from './qr';
import {useExam} from '../exam/store';
import {usePro} from '../pro';
import {FREE_ROOMS, roomsLeft} from '../entitlements';

describe('avatars',()=>{
 const none={level:1,badges:[]};
 it('travel as twelve characters, and anything unknown becomes the first option',()=>{
  for(let i=0;i<200;i++){const l=shuffled({level:99,badges:['streak7','found100','organs','rush20']}),c=encode(l);expect(isLook(c)).toBe(true);expect(decode(c)).toEqual(l);}
  expect(decode('zzzzzzzzzzzz')).toEqual(decode('000000000000'));expect(isLook('00000000000A')).toBe(false);
 });
 it('never shuffle in something still locked, and every lock is on a real option',()=>{
  for(let i=0;i<300;i++){const l=shuffled(none);for(const s of SLOTS)expect(lockOf(s,l[s],none)).toBeNull();}
  for(const [s,o] of Object.entries(LOCKS))for(const i of Object.keys(o))expect(+i).toBeLessThan(SIZE[s as Slot]);
  expect(lockOf('head',1,none)).toEqual({level:3});expect(lockOf('head',1,{level:3,badges:[]})).toBeNull();
  for(const s of SLOTS)expect(lockOf(s,0,none)).toBeNull();
 });
 it('keep a few extras for Pro, whatever the level',()=>{
  expect(lockOf('outfit',6,{level:99,badges:['streak30']})).toEqual({pro:true});expect(lockOf('outfit',6,{...none,pro:true})).toBeNull();expect(lockOf('head',1,{...none,pro:true})).toEqual({level:3});
 });
});

describe('codes and invitations',()=>{
 it('reads codes as people type them',()=>{
  expect(tidyCode(' k7-qf9 ')).toBe('K7QF');expect(isCode('K7QF')).toBe(true);expect(isCode('A7QF')).toBe(false);
  expect(parseTarget('join:k7qf')).toEqual({kind:'join',code:'K7QF'});expect(parseTarget('join:12')).toBeNull();expect(joinUrl('K7QF')).toBe('https://bodyexplorer.net/j/K7QF');
 });
 it('draws the QR code a decoder can read (this pattern was checked with one)',()=>{
  const g=qr(joinUrl('K7QF'));expect(g).toHaveLength(QR_SIZE);
  expect(g.map(r=>parseInt(r.map(v=>v?1:0).join(''),2).toString(36)).join()).toBe('8u8qrj,4j6wjl,6gi8v1,6h0spp,6gndy5,4ig01t,8tz2pr,1318g,6cycln,83edip,8ewyo6,7yfhld,7ke3ho,3rc3bb,6ql7gn,zylrm,30e5yy,1u1g32,6li8is,1pb2ms,45l33w,17g9r,8tv42i,4izhga,6ges51,6hb06y,6hh89x,4ipa2y,8u06jm');
 });
 it('offers the way back only while the room can still be there',()=>{
  expect(seatOpen(null)).toBe(false);expect(seatOpen({at:1000},1000+60_000)).toBe(true);expect(seatOpen({at:0},3_600_000)).toBe(false);
 });
});

/** A server in the test's hands. */
class Fake {
 static last:Fake;static OPEN=1;static CONNECTING=0;readyState=1;sent:string[]=[];onopen?:()=>void;onmessage?:(e:{data:string})=>void;onclose?:()=>void;
 constructor(public url:string){Fake.last=this;setTimeout(()=>this.onopen?.(),0);}
 send(s:string){this.sent.push(s);}close(){this.readyState=3;}
 say(m:object){this.onmessage?.({data:JSON.stringify(m)});}
 msgs(){return this.sent.filter(s=>s!=='p').map(s=>JSON.parse(s));}
}
describe('a room on the phone',()=>{
 const index=buildIndex(JSON.parse(readFileSync('public/atlas/male/atlas.json','utf8')));
 const A='FMA13397',B='FMA7088',part=index.concept(A)!.parts[0];
 const room=(p:Partial<RoomState>):RoomState=>({code:'K7QF',phase:'lobby',setup:{topic:'all',level:'easy',count:5},host:1,you:2,game:1,at:0,total:5,left:0,players:[{id:1,name:'Ana',av:'000000000000',on:true,score:0,rank:1,was:0,right:0,done:false},{id:2,name:'Ben',av:'000000000000',on:true,score:0,rank:2,was:0,right:0,done:false}],...p});
 const say=(p:Partial<RoomState>)=>Fake.last.say({t:'room',...room(p)});
 const game=()=>useAtlas.getState().game;
 beforeEach(()=>{
  vi.useFakeTimers();vi.stubGlobal('WebSocket',Fake);leaveRoom();useAtlas.setState({index,game:null,play:'live'});useMe.setState({name:'Ben',look:'000000000000',seat:null});
  joinRoom('K7QF');vi.advanceTimersByTime(1);Fake.last.say({t:'in',key:'secret'});say({});
 });
 it('says who it is, keeps its seat, and leaves cleanly',()=>{
  expect(Fake.last.url).toBe('wss://bodyexplorer.net/api/rooms/K7QF');expect(Fake.last.msgs()[0]).toEqual({t:'hi',v:1,name:'Ben',av:'000000000000'});
  expect(useLive.getState()).toMatchObject({status:'in',code:'K7QF'});expect(useMe.getState().seat).toMatchObject({code:'K7QF',key:'secret'});
  const w=Fake.last;leaveRoom();expect(w.msgs().at(-1)).toEqual({t:'bye'});expect(useLive.getState()).toMatchObject({status:'off',room:null,trouble:null});expect(useMe.getState().seat).toBeNull();
 });
 it('follows the room through a question: judged here at once, sent on, and the room decides',()=>{
  const q={id:A,kind:'find' as const};
  say({phase:'count',left:3000,q});expect(game()).toMatchObject({mode:'live',phase:'ready'});
  say({phase:'ask',left:25000,q,me:{tries:0,done:false,late:false,ok:false,pts:0,pick:null,streak:0}});expect(game()).toMatchObject({phase:'ask',at:0,limit:25000});
  useAtlas.getState().gameTap(-1);expect(Fake.last.msgs().some(m=>m.t==='tap')).toBe(false);
  useAtlas.getState().gameTap(part);expect(game()!.phase).toBe('found');expect(Fake.last.msgs().at(-1)).toEqual({t:'tap',p:part,q:0});
  // Too late for the room: its word counts.
  say({phase:'reveal',left:6000,q,me:{tries:0,done:true,late:false,ok:false,pts:0,pick:null,streak:0}});
  const q2={id:B,kind:'name' as const,choices:[B,A]};
  say({phase:'ask',at:1,left:12000,q:q2,me:{tries:0,done:false,late:false,ok:false,pts:0,pick:null,streak:0}});expect(game()).toMatchObject({at:1,phase:'ask',limit:12000});
  useAtlas.getState().gameChoose(A);expect(Fake.last.msgs().at(-1)).toEqual({t:'pick',id:A,q:1});expect(game()).toMatchObject({phase:'revealed',picked:A});
  say({phase:'done',at:1});expect(game()).toBeNull();expect(useAtlas.getState().play).toBe('live');
 });
 it('lets someone who joins in the middle wait for the next question',()=>{
  say({phase:'ask',at:2,left:9000,q:{id:A,kind:'find'},me:{tries:0,done:true,late:true,ok:false,pts:0,pick:null,streak:0}});expect(game()!.phase).toBe('ready');
  say({phase:'ask',at:3,left:25000,q:{id:B,kind:'find'},me:{tries:0,done:false,late:false,ok:false,pts:0,pick:null,streak:0}});expect(game()).toMatchObject({phase:'ask',at:3});expect(game()!.queue[3]).toBe(B);
 });
 it('comes back with its key after a lost connection and sends what was answered meanwhile',()=>{
  const ask={phase:'ask' as const,left:25000,q:{id:A,kind:'find' as const},me:{tries:0,done:false,late:false,ok:false,pts:0,pick:null,streak:0}};
  say(ask);const old=Fake.last;old.readyState=3;old.onclose?.();expect(useLive.getState().status).toBe('back');
  useAtlas.getState().gameTap(part);vi.advanceTimersByTime(500);expect(Fake.last).not.toBe(old);expect(Fake.last.msgs()[0]).toMatchObject({t:'hi',key:'secret'});
  Fake.last.say({t:'in',key:'secret'});say(ask);expect(useLive.getState().status).toBe('in');expect(Fake.last.msgs().at(-1)).toEqual({t:'tap',p:part,q:0});
 });
 it('gives up after a while but keeps the seat, and says why a door is closed',()=>{
  Fake.last.readyState=3;Fake.last.onclose?.();for(let i=0;i<60&&useLive.getState().status!=='off';i++)vi.advanceTimersByTime(9500);
  expect(useLive.getState()).toMatchObject({status:'off',trouble:'lost'});expect(useMe.getState().seat?.code).toBe('K7QF');
  useMe.setState({seat:null});joinRoom('K7QF');vi.advanceTimersByTime(1);Fake.last.say({t:'no',why:'full'});expect(useLive.getState()).toMatchObject({status:'off',trouble:'full'});
 });
 it('opens a room through one function, and says so when that fails',async()=>{
  leaveRoom();vi.stubGlobal('fetch',async()=>new Response(JSON.stringify({error:'update'}),{status:409}));await createRoom({topic:'all',level:'easy',count:10});expect(useLive.getState()).toMatchObject({status:'off',trouble:'update'});
  vi.stubGlobal('fetch',async()=>{throw new Error('offline');});await createRoom({topic:'all',level:'easy',count:10});expect(useLive.getState().trouble).toBe('offline');
 });
 it('counts a room towards the day only when its first game starts, once, and only for the one who made it',async()=>{
  const used=()=>FREE_ROOMS-(roomsLeft()??-99),q={id:A,kind:'find' as const},setup={topic:'all',level:'easy',count:5} as const;
  usePro.setState({pro:false,gift:false,available:true});useExam.setState({rooms:{day:0,codes:[]}});
  // A room of somebody else.
  say({phase:'count',left:3000,q});expect(used()).toBe(0);
  const make=async(code:string)=>{leaveRoom();vi.stubGlobal('fetch',async()=>new Response(JSON.stringify({code})));await createRoom(setup);vi.advanceTimersByTime(1);Fake.last.say({t:'in',key:'k'});say({code,host:2});};
  await make('K7QF');expect(used()).toBe(0);
  say({host:2,phase:'count',left:3000,q});say({host:2,phase:'done',at:1});say({host:2,game:2,phase:'count',left:3000,q});expect(used()).toBe(1);
  await make('K7QG');leaveRoom();expect(used()).toBe(1);
  for(const c of ['K7QH','K7QJ']){await make(c);say({code:c,host:2,phase:'count',left:3000,q});}expect(roomsLeft()).toBe(0);
  leaveRoom();const f=vi.fn();vi.stubGlobal('fetch',f);await createRoom(setup);expect(f).not.toHaveBeenCalled();expect(useLive.getState().status).toBe('off');
  usePro.setState({pro:true});expect(roomsLeft()).toBeNull();usePro.setState({pro:false,gift:true});expect(roomsLeft()).toBeNull();
  usePro.setState({gift:false,available:false});expect(roomsLeft()).toBeNull();
 });
 it('books a round for about as much XP as any other',()=>{
  const o=usePlay.getState().finish({mode:'live',setup:null,answers:[{id:A,tries:1,found:true,ms:900,points:980}],total:1,score:4000,bestCombo:1,complete:true,bonus:30});expect(o.xp).toBe(130);expect(o.ranked).toBe(false);
 });
});
