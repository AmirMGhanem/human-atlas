import type {SystemId} from '../anatomy';
import type {Atlas} from '../atlas';
import type {LayerState} from '../store';

// "Find it": the app names a structure, the player finds it on the 3D body and taps it.
// Pure logic here (scenes, the daily draw, judging a tap, scoring); the store and UI drive it.

/** Which layers are shown while looking for a structure. The target's own layer is solid and tappable; a few
 *  layers around it are faded for orientation (faded parts let taps through). Everything else is off. */
export type Scene='muscles'|'bones'|'joints'|'arteries'|'veins'|'nerves'|'heart'|'organs';
const ORGANS:SystemId[]=['respiratory','digestive','urinary','endocrine','lymphatic','sensory','cardiac'];
export const SCENE_LAYERS:Record<Scene,Partial<Record<SystemId,LayerState>>>={
 muscles:{muscular:'on',skeletal:'on'},
 bones:{skeletal:'on'},
 joints:{connective:'on',skeletal:'on'},
 arteries:{arterial:'on',cardiac:'on',skeletal:'faded'},
 veins:{venous:'on',cardiac:'on',skeletal:'faded'},
 nerves:{nervous:'on',skeletal:'faded'},
 heart:{cardiac:'on',arterial:'faded',venous:'faded'},
 organs:{...Object.fromEntries(ORGANS.map(s=>[s,'on'])),skeletal:'faded'},
};
/** The scene a structure is played in, or null when it can't be played (skin or intimate anatomy). `partSystems`
 *  has one entry per part. An organ's or the heart's own vessels and muscle don't make it a vessel or muscle question,
 *  so organs come first, then heart, muscle, bone, cartilage, nerve, artery, vein. */
const PRIORITY:[SystemId,Scene][]=[['digestive','organs'],['respiratory','organs'],['urinary','organs'],['endocrine','organs'],['lymphatic','organs'],['sensory','organs'],
 ['cardiac','heart'],['muscular','muscles'],['skeletal','bones'],['connective','joints'],['nervous','nerves'],['arterial','arteries'],['venous','veins']];
export function sceneFor(partSystems:readonly SystemId[]):Scene|null{
 if(!partSystems.length||partSystems.some(s=>s==='integumentary'||s==='reproductive'))return null;
 const set=new Set(partSystems);
 return PRIORITY.find(([s])=>set.has(s))?.[1]??null;
}
/** Layers for a question: the scene's, plus the target's own nerve and vessel layers (an organ's own vessels, the
 *  brain's nerves) so all of it can be seen. Muscle and bone stay as the scene has them: switching them on would bury
 *  the target. Showing a whole layer gives nothing away. */
const SEE_THROUGH:SystemId[]=['nervous','arterial','venous','cardiac','digestive','respiratory','urinary','endocrine','lymphatic','sensory','connective'];
export function layersFor(scene:Scene,partSystems:readonly SystemId[]):Partial<Record<SystemId,LayerState>>{
 const out={...SCENE_LAYERS[scene]};for(const s of partSystems)if(SEE_THROUGH.includes(s))out[s]='on';return out;
}

/** A playable structure, from findable.json (measured by scripts/measure-findable.mjs). `seen` is the most of it
 *  visible from any angle with the body filling a 4000 px tall frame (about what a player sees zoomed in 4×), in
 *  pixels: it sets the difficulty. */
export interface Findable {id:string;scene:Scene;seen:number}
export type Level='easy'|'medium'|'hard';
/** Calibrated on the taught structures (scripts/build-study.mjs prints the mix): about the top eighth is easy (big
 *  superficial muscles, major organs), the next two fifths medium, the rest hard. */
export const level=(seen:number):Level=>seen>=8000?'easy':seen>=1500?'medium':'hard';
/** The daily challenge never asks for slivers, even as its hard one; practice rounds may. */
export const DAILY_MIN_SEEN=400;
/** Smallest visible area worth asking about: below this a structure is a sliver even when zoomed in. */
export const MIN_SEEN=150;

// ---------- the daily challenge ----------
/** Day number (local calendar) of the first daily challenge; the puzzle number counts from here. */
export const DAILY_EPOCH=20809; // 2026-12-22, before the first release that has it, so the number is never below 1
export const DAILY_COUNT=5;
export const dailyNumber=(day:number)=>day-DAILY_EPOCH+1;

/** Small deterministic PRNG (mulberry32), so everyone gets the same structures on the same day. */
export function rng(seed:number){
 let a=seed>>>0;
 return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
/** Strips the side, so "right deltoid" and "left deltoid" count as the same structure. */
export const sideless=(name:string)=>name.toLowerCase().replace(/\b(left|right) /g,'').trim();

/** The day's five structures: two easy, two medium, one hard, easiest first, each from a different scene where the
 *  pool allows, never the same structure twice (either side). Same input → same output. */
export function dailyPick(day:number,pool:readonly Findable[],nameOf:(id:string)=>string):string[]{
 const r=rng(day*2654435761);
 const by:Record<Level,Findable[]>={easy:[],medium:[],hard:[]};
 for(const f of [...pool].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0))if(f.seen>=DAILY_MIN_SEEN)by[level(f.seen)].push(f);
 const plan:Level[]=['easy','easy','medium','medium','hard'];
 const out:Findable[]=[],names=new Set<string>(),scenes=new Set<Scene>();
 for(const lv of plan){
  const want=by[lv].length?lv:(['medium','easy','hard'] as Level[]).find(l=>by[l].length);
  if(!want)break;
  const cands=by[want].filter(f=>!names.has(sideless(nameOf(f.id))));
  if(!cands.length)continue;
  const fresh=cands.filter(f=>!scenes.has(f.scene));
  const from=fresh.length?fresh:cands;
  const f=from[Math.floor(r()*from.length)];
  out.push(f);names.add(sideless(nameOf(f.id)));scenes.add(f.scene);
 }
 return out.map(f=>f.id);
}

/** A random practice round of n structures from a pool, optionally one scene only. */
export function practicePick(pool:readonly Findable[],n:number,nameOf:(id:string)=>string,random:()=>number=Math.random,scene?:Scene):string[]{
 const cands=pool.filter(f=>!scene||f.scene===scene).map(f=>f.id);
 for(let i=cands.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[cands[i],cands[j]]=[cands[j],cands[i]];}
 const out:string[]=[],names=new Set<string>();
 for(const id of cands){const k=sideless(nameOf(id));if(names.has(k))continue;names.add(k);out.push(id);if(out.length>=n)break;}
 return out;
}

// ---------- judging a tap ----------
export type Verdict=
 |{kind:'correct'}
 |{kind:'otherSide';tapped:string}  // the same structure on the other side
 |{kind:'close';tapped:string}      // another part of the same structure (e.g. the other head of a muscle)
 |{kind:'wrong';tapped:string}
 |{kind:'miss'};                    // tapped empty space
export interface JudgeIndex {atlas:Atlas;concept:(id:string)=>{id:string;name:string;parts:number[]}|undefined;byName:Map<string,string>}
export function judgeIndex(atlas:Atlas):JudgeIndex{
 const byId=new Map(atlas.concepts.map(c=>[c.id,c]));
 return {atlas,concept:id=>byId.get(id),byName:new Map(atlas.concepts.map(c=>[c.name.toLowerCase(),c.id]))};
}
const mirror=(name:string)=>name.replace(/\b(left|right)\b/gi,m=>/^l/i.test(m)?'right':'left');
/** What a tap on `part` means when looking for `target`. */
export function judge(ix:JudgeIndex,target:string,part:number):Verdict{
 if(part<0)return {kind:'miss'};
 const t=ix.concept(target);if(!t)return {kind:'miss'};
 if(t.parts.includes(part))return {kind:'correct'};
 const tapped=ix.atlas.parts[part]?.concept??'';
 const m=ix.byName.get(mirror(t.name).toLowerCase());
 if(m&&m!==target&&ix.concept(m)?.parts.includes(part))return {kind:'otherSide',tapped};
 // Same structure, different piece: the tapped part and the target share a small parent (one muscle's heads).
 const path=ix.atlas.parts[part]?.path??[];
 for(let k=path.length-2;k>=0;k--){
  const c=ix.concept(path[k]);if(!c||c.parts.length>8)break;
  if(t.parts.every(p=>c.parts.includes(p)))return {kind:'close',tapped};
 }
 return {kind:'wrong',tapped};
}

// ---------- scoring ----------
export const MAX_TRIES=3;
export interface Answer {id:string;tries:number;found:boolean;ms:number;/** Points won (rounds before 1.5 have none). */points?:number}
/** 🟩 first try · 🟨 found on a later try · 🟥 not found. */
export const mark=(a:Answer)=>!a.found?'🟥':a.tries<=1?'🟩':'🟨';
export const grid=(answers:readonly Answer[])=>answers.map(mark).join('');
export const found=(answers:readonly Answer[])=>answers.filter(a=>a.found).length;
export const totalMs=(answers:readonly Answer[])=>answers.reduce((s,a)=>s+a.ms,0);
/** m:ss, capped at 59:59. */
export function clock(ms:number){const s=Math.min(3599,Math.round(ms/1000));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;}
