import type {AtlasIndex} from './atlas-index';
import type {AtlasConcept} from './atlas';

// Concept search over English, Hebrew and Latin names. Built once per atlas; a query is a linear scan (~3.5k concepts).

export interface SearchHit {concept:AtlasConcept;path:string[]}
interface Entry {concept:AtlasConcept;keys:string[];path:string[];intimate:boolean}
export interface SearchIndex {entries:Entry[];byName:Map<string,Entry>}

/** Lower case, no Hebrew points or Latin diacritics, one space between words. */
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05c7]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

const sharedPrefix=(paths:string[][])=>{
 let n=0;while(paths.every(p=>n<p.length&&p[n]===paths[0][n]))n++;
 return paths[0].slice(0,n);
};

export function buildSearch(index:AtlasIndex):SearchIndex{
 const parts=index.atlas.parts,entries:Entry[]=[];
 for(const c of index.atlas.concepts){
  // Whole systems are the layer panel's job; listing them here would also duplicate names ("Heart" the system and the organ).
  if(c.id==='body'||c.id.startsWith('system:')||!c.parts.length)continue;
  // Reach the concept through a hierarchy path that contains it, so the breadcrumb and "Part of" make sense. A grouping
  // concept that is on no part's path (e.g. "skull") hangs below the deepest ancestor all its parts share.
  const via=c.parts.map(i=>parts[i].path).find(p=>p.includes(c.id));
  const path=via?via.slice(0,via.indexOf(c.id)+1):[...sharedPrefix(c.parts.map(i=>parts[i].path)),c.id];
  const keys=[c.name,c.he,c.latin].filter((k):k is string=>!!k).map(norm);
  entries.push({concept:c,keys,path,intimate:c.parts.every(i=>parts[i].intimate==='hide')});
 }
 return {entries,byName:new Map(entries.map(e=>[e.concept.name.toLowerCase(),e]))};
}

/** Best matches first: whole name, then whole first word, then name start, then a word start, then anywhere; shorter names win ties. */
export function search(s:SearchIndex,query:string,{showIntimate,limit=40}:{showIntimate:boolean;limit?:number}):SearchHit[]{
 const q=norm(query);if(!q)return [];
 const scored:{e:Entry;score:number}[]=[];
 for(const e of s.entries){
  if(e.intimate&&!showIntimate)continue;
  let best=Infinity;
  for(const k of e.keys){
   const at=k.indexOf(q);if(at<0)continue;
   const wholeWord=(at===0||k[at-1]===' ')&&(at+q.length===k.length||k[at+q.length]===' ');
   const rank=k===q?0:at===0&&wholeWord?1:at===0?2:wholeWord?3:k[at-1]===' '?4:5;
   best=Math.min(best,rank*1000+k.length);
  }
  if(best<Infinity)scored.push({e,score:best});
 }
 return scored.sort((a,b)=>a.score-b.score).slice(0,limit).map(({e})=>({concept:e.concept,path:e.path}));
}

/** Starting points shown before anything is typed (English source names). */
const SUGGESTED=['heart','brain','skull','liver','femur','spinal cord','rib cage','small intestine','diaphragm','aorta','stomach','pancreas'];
export const suggestions=(s:SearchIndex):SearchHit[]=>SUGGESTED.map(n=>s.byName.get(n)).filter((e):e is Entry=>!!e).map(e=>({concept:e.concept,path:e.path}));
