import {describe,expect,it} from 'vitest';
import {aboutKey,checkAbout,checkFacts,notWritten,translated} from './texts.mjs';

const atlas={parts:[{},{intimate:'hide'}],concepts:[{id:'F1',name:'right humerus',parts:[0]},{id:'F2',name:'trunk of left coronary artery',parts:[0]},{id:'F3',name:'hidden thing',parts:[1]}]};
const src=['https://x.org'],said={about:'A',remember:'R',sources:src};
const fact=o=>({id:'a',title:'T',text:'X',concept:'right humerus',sources:src,...o});

describe('checks on the longer texts',()=>{
 it('drops the side wherever it stands in a name',()=>{expect(aboutKey('Right humerus')).toBe('humerus');expect(aboutKey('trunk of left coronary artery')).toBe('trunk of coronary artery');});
 it('turns a fact’s concept into its id, and refuses unknown or hidden concepts, missing sources and double ids',()=>{
  const ok=[];expect(checkFacts([fact()],atlas,ok)[0].concept).toBe('F1');expect(ok).toEqual([]);
  for(const bad of [[fact({concept:'wing'})],[fact({concept:'hidden thing'})],[fact({sources:[]})],[fact({text:' '})],[fact(),fact()]]){const e=[];checkFacts(bad,atlas,e);expect(e,JSON.stringify(bad)).toHaveLength(1);}
 });
 it('refuses unknown structures and sets, and texts without sources',()=>{
  const e=[];checkAbout({arm:{structures:{humerus:said,wing:said,'trunk of coronary artery':{...said,sources:[]}},sets:{gone:{intro:'I',sources:src}}}},atlas,[{id:'arm'}],e);
  expect(e).toHaveLength(3);
 });
 it('lists what is still to be written',()=>{
  expect(notWritten({structures:{humerus:said},sets:{}},{a:{arm:['humerus','ulna']}})).toEqual(['set arm','ulna']);
 });
 it('keeps what is translated, lists the rest, and refuses keys the English doesn’t have',()=>{
  const en={facts:[fact()],about:{structures:{humerus:{...said,know:'K'}},sets:{arm:{intro:'I',sources:src}}}},e=[];
  const {pack,missing}=translated(en,{facts:{a:{title:'Titel'}},about:{structures:{humerus:{about:'Über'},wing:{about:'?'}}}},'de',e);
  expect(pack).toEqual({facts:{a:{title:'Titel'}},about:{structures:{humerus:{about:'Über'}},sets:{}}});
  expect(missing).toEqual(['fact a: text','text humerus: remember','text humerus: know','set arm: intro']);
  expect(e).toHaveLength(1);
  expect(translated(en,{facts:null,about:null},'fr',[]).missing).toHaveLength(6);
 });
});
