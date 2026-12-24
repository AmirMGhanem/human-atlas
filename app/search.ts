import type {AtlasIndex} from './atlas-index';
import type {AtlasConcept} from './atlas';
import type {CardIndex} from './study/cards';
import type {Language} from './languages';

// Concept search over English and Latin names plus the UI language's names. Built per atlas and language; a query is a
// linear scan (~3.5k concepts).

/** `via`: the hit matched a muscle's attachment rather than its name ("greater tubercle" → supraspinatus). */
export interface SearchHit {concept:AtlasConcept;path:string[];via?:'origin'|'insertion'}
interface Entry {concept:AtlasConcept;keys:string[];path:string[];intimate:boolean;origin?:string[];insertion?:string[]}
export interface SearchIndex {entries:Entry[];byName:Map<string,Entry>}

/** Lower case, full-width forms folded, no diacritics (Latin accents, Hebrew points, Arabic short vowels and tatweel),
 *  Arabic letter variants unified (أ إ آ ٱ → ا, ى → ي, ة → ه), one space between words. */
export const norm=(s:string)=>s.normalize('NFKC').normalize('NFD')
 .replace(/[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0670\u0640]/g,'').normalize('NFC')
 .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
 .toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
/** Chinese and Japanese don't put spaces between words, so any position counts as a word start. */
const CJK=/[\u3040-\u30ff\u3400-\u9fff]/;

const sharedPrefix=(paths:string[][])=>{
 let n=0;while(paths.every(p=>n<p.length&&p[n]===paths[0][n]))n++;
 return paths[0].slice(0,n);
};

/** A hierarchy path that contains the concept, so the breadcrumb and "Part of" make sense. A grouping concept that is on
 *  no part's path (e.g. "skull") hangs below the deepest ancestor all its parts share. */
export function pathTo(index:AtlasIndex,c:AtlasConcept):string[]{
 const paths=c.parts.map(i=>index.atlas.parts[i].path),via=paths.find(p=>p.includes(c.id));
 return via?via.slice(0,via.indexOf(c.id)+1):[...sharedPrefix(paths),c.id];
}

export function buildSearch(index:AtlasIndex,cards?:CardIndex|null,names?:Map<string,string>|null,lang:Language='en'):SearchIndex{
 const parts=index.atlas.parts,entries:Entry[]=[];
 for(const c of index.atlas.concepts){
  // Whole systems are the layer panel's job; listing them here would also duplicate names ("Heart" the system and the organ).
  if(c.id==='body'||c.id.startsWith('system:')||!c.parts.length)continue;
  const path=pathTo(index,c);
  const keys=[c.name,names?.get(c.id),c.latin].filter((k):k is string=>!!k).map(norm);
  entries.push({concept:c,keys,path,intimate:c.parts.every(i=>parts[i].intimate==='hide')});
 }
 const byName=new Map(entries.map(e=>[e.concept.name.toLowerCase(),e]));
 // Muscle cards add their attachments as secondary keys on the muscle's own (side-less) entry.
 for(const card of cards?.cards??[]){
  const e=byName.get(card.key)??byName.get(card.key+' muscle');if(!e)continue;
  e.origin=[card.origin.en,card.origin[lang]].filter((x):x is string=>!!x).map(norm);e.insertion=[card.insertion.en,card.insertion[lang]].filter((x):x is string=>!!x).map(norm);
 }
 return {entries,byName};
}

/** Best matches first: whole name, then whole first word, then name start, then a word start, then anywhere; shorter names win ties. */
export function search(s:SearchIndex,query:string,{showIntimate,limit=40}:{showIntimate:boolean;limit?:number}):SearchHit[]{
 const q=norm(query);if(!q)return [];
 const cjk=CJK.test(q);
 const scored:{e:Entry;score:number;via?:SearchHit['via']}[]=[];
 for(const e of s.entries){
  if(e.intimate&&!showIntimate)continue;
  let best=Infinity;
  for(const k of e.keys){
   const at=k.indexOf(q);if(at<0)continue;
   const wholeWord=(at===0||k[at-1]===' ')&&(at+q.length===k.length||k[at+q.length]===' ');
   const rank=k===q?0:cjk?(at===0?2:4):at===0&&wholeWord?1:at===0?2:wholeWord?3:k[at-1]===' '?4:5;
   best=Math.min(best,rank*1000+k.length);
  }
  // Attachment text only counts for a whole word or a word start, and ranks below every name match.
  let via:SearchHit['via'];
  if(best===Infinity&&q.length>=(cjk?2:4))for(const end of ['origin','insertion'] as const)for(const k of e[end]??[]){
   const at=k.indexOf(q);if(at<0||(!cjk&&at>0&&k[at-1]!==' '))continue;
   const score=6000+(end==='insertion'?0:1)*100+k.length;if(score<best){best=score;via=end;}
  }
  if(best<Infinity)scored.push({e,score:best,via});
 }
 return scored.sort((a,b)=>a.score-b.score).slice(0,limit).map(({e,via})=>via?{concept:e.concept,path:e.path,via}:{concept:e.concept,path:e.path});
}

/** Starting points shown before anything is typed (English source names). */
const SUGGESTED=['heart','brain','skull','liver','femur','spinal cord','rib cage','small intestine','diaphragm','aorta','stomach','pancreas'];
export const suggestions=(s:SearchIndex):SearchHit[]=>SUGGESTED.map(n=>s.byName.get(n)).filter((e):e is Entry=>!!e).map(e=>({concept:e.concept,path:e.path}));
