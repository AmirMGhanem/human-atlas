import {beforeEach, describe, expect, it, vi} from 'vitest';

// Each score sent to Game Center uses up a try in a friends' challenge, so a round may be sent once only.
const sent:{score:number;boards:string[]}[]=[];let offline=false;
vi.mock('@capacitor/preferences',()=>({Preferences:{get:async()=>({value:null}),set:async()=>{},remove:async()=>{}}}));
(globalThis as Record<string,unknown>).__gameCenter={signIn:async()=>({signedIn:true,name:'A',region:'DE',challenges:true}),award:async()=>{},photo:async()=>({url:null}),load:async()=>({entries:[],me:null,total:0}),
 submit:async(o:{score:number;boards:string[]})=>{if(offline)throw new Error('offline');sent.push(o);}};
const {usePlay}=await import('./progress'),{signIn,syncScores}=await import('./gamecenter'),{BOARD}=await import('./countries'),{DEFAULT_SETUP}=await import('./engine');
const play=(score:number,setup=DEFAULT_SETUP)=>usePlay.getState().finish({mode:'rush',setup,answers:[{id:'a',found:true,tries:1,ms:900}] as never,total:1,score,bestCombo:1,complete:false});
const rush=()=>sent.filter(s=>s.boards.includes(BOARD.rush)).map(s=>s.score);

describe('scores sent to Game Center',()=>{
 beforeEach(async()=>{offline=false;usePlay.setState({hydrated:true,pending:{},rankedBest:{}});await signIn();await syncScores();sent.length=0;});
 it('sends every ranked round once, also when it is no record',async()=>{
  play(900);await syncScores();await syncScores();play(400);await syncScores();await syncScores();
  expect(rush()).toEqual([900,400]);
 });
 it('keeps the best round played offline for the next time',async()=>{
  offline=true;play(500);await syncScores();play(700);await syncScores();play(300);await syncScores();
  offline=false;await syncScores();await syncScores();
  expect(rush()).toEqual([700]);
 });
 it('leaves out rounds that are not ranked',async()=>{play(900,{...DEFAULT_SETUP,topic:'bones'});await syncScores();expect(rush()).toEqual([]);});
 it('sends the week to the world and the player’s country',async()=>{play(900);await syncScores();expect(sent.at(0)?.boards??[]).toEqual([BOARD.week,BOARD.country('DE')]);});
});
