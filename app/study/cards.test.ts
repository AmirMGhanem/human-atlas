import {describe, expect, it} from 'vitest';
import {buildIndex} from '../atlas-index';
import {buildSearch, search} from '../search';
import {cardFor, type CardIndex, type MuscleCard} from './cards';
import type {Atlas} from '../atlas';

// A tiny atlas: two sides of one muscle with two heads on the right, plus a bone.
const part=(id:string,name:string,concept:string,system:string,path:string[])=>({id,name,concept,system,bounds:[[0,0,0],[1,1,1]],path}) as Atlas['parts'][number];
const atlas={body:'male',version:'t',source:'',triangles:0,systems:[],partial:[],modesty:{boxes:[]},
 parts:[
  part('a','Long head of right biceps brachii','C1','muscular',['body','M','C1']),
  part('b','Short head of right biceps brachii','C2','muscular',['body','M','C2']),
  part('c','Long head of left biceps brachii','C3','muscular',['body','M','C3']),
  part('d','Right humerus','B','skeletal',['body','B']),
 ],
 concepts:[
  {id:'body',name:'Body',parts:[0,1,2,3]},{id:'M',name:'biceps brachii',parts:[0,1,2]},
  {id:'C1',name:'long head of right biceps brachii',parts:[0]},{id:'C2',name:'short head of right biceps brachii',parts:[1]},
  {id:'C3',name:'long head of left biceps brachii',parts:[2]},{id:'B',name:'right humerus',parts:[3]},
 ]} as unknown as Atlas;
const index=buildIndex(atlas);
const f=(en:string)=>({en,he:en});
const card:MuscleCard={key:'biceps brachii',name:f('Biceps brachii'),origin:f('Coracoid process; supraglenoid tubercle'),insertion:f('Radial tuberosity'),nerve:f('Musculocutaneous nerve'),action:f('Flexes the elbow'),
 sides:[{side:'R',parts:[0,1],origin:{bones:[],pin:null},insertion:{bones:[3],pin:[0,0,0]},nerve:[],artery:[]},{side:'L',parts:[2],origin:{bones:[],pin:null},insertion:{bones:[],pin:null},nerve:[],artery:[]}]};
const cards:CardIndex={cards:[card],byPart:new Map([[0,{card,side:card.sides[0]}],[1,{card,side:card.sides[0]}],[2,{card,side:card.sides[1]}]])};

describe('cardFor',()=>{
 it('finds the card for one head, one side and the whole muscle',()=>{
  expect(cardFor(cards,index,'C1')?.sides.map(s=>s.side)).toEqual(['R']);
  expect(cardFor(cards,index,'M')?.sides.map(s=>s.side).sort()).toEqual(['L','R']);
 });
 it('has no card for a bone or a region mixing a muscle and a bone',()=>{
  expect(cardFor(cards,index,'B')).toBeNull();
  expect(cardFor(cards,index,'body')).toBeNull();
  expect(cardFor(null,index,'C1')).toBeNull();
 });
});

describe('search by attachment',()=>{
 it('finds muscles by where they attach, below name matches',()=>{
  const s=buildSearch(index,cards);
  const hits=search(s,'radial tuber',{showIntimate:false});
  expect(hits[0]).toMatchObject({concept:{id:'M'},via:'insertion'});
  expect(search(s,'humerus',{showIntimate:false})[0].concept.id).toBe('B');
  // Mid-word fragments of attachments don't match.
  expect(search(s,'adial',{showIntimate:false}).some(h=>h.via)).toBe(false);
 });
});
