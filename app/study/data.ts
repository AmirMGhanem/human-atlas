import type {Language} from '../languages';
import type {Findable, Scene} from './game';

// Ready-made sets and the "Find it" game data (scripts/build-study.mjs → atlas/<body>/study.json). Loaded after the
// anatomy; without it the study home simply has no ready-made sets or game.

export type SetCategory='upper-limb'|'lower-limb'|'head-neck'|'trunk'|'organs'|'vessels-nerves';
export interface ReadySet {id:string;category:SetCategory;name:Partial<Record<Language,string>>&{en:string};description:Partial<Record<Language,string>>&{en:string};items:string[]}
export interface StudyData {
 sets:ReadySet[];
 /** Every structure that can be found and tapped in the game, by concept id. */
 findable:Map<string,Findable>;
 /** The structures the game asks about unprompted (taught structures that can be found). */
 pool:Findable[];
}

export async function loadStudyData(body:string):Promise<StudyData>{
 const r=await fetch(`atlas/${body}/study.json`);
 if(!r.ok)throw new Error(`study.json: ${r.status}`);
 const d=await r.json() as {sets:ReadySet[];findable:[string,Scene,number][];pool:string[]};
 const findable=new Map(d.findable.map(([id,scene,seen])=>[id,{id,scene,seen}]));
 return {sets:d.sets,findable,pool:d.pool.map(id=>findable.get(id)).filter((f):f is Findable=>!!f)};
}

export const setText=(t:{en:string}&Partial<Record<Language,string>>,lang:Language)=>t[lang]||t.en;
