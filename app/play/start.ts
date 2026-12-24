import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {practiceLeft} from '../entitlements';
import {today} from '../study/leitner';
import {DAILY_COUNT, dailyPick, sideless, type Findable} from '../study/game';
import {displayName} from '../atlas-index';
import {DEFAULT_SETUP, distinct, inTopic, makeRound, poolFor, type PlayMode, type Setup, type World} from './engine';
import {usePlay} from './progress';

// Starting a round from anywhere (Play, a study set, "Play again"). The daily round always uses English names for its
// pick, so everyone gets the same five structures whatever their language.

const nameOf=(id:string)=>useAtlas.getState().index?.concept(id)?.name??id;

let mirrors:{of:unknown;map:Map<string,string>}|null=null;
/** What the engine needs to know about structures, from the loaded atlas. */
function world():World{
 const {index,names,settings}=useAtlas.getState(),local=names?.lang===settings.language?names.map:null;
 if(index&&mirrors?.of!==index)mirrors={of:index,map:new Map(index.atlas.concepts.map(c=>[c.name.toLowerCase(),c.id]))};
 return {
  name:nameOf,label:id=>local?.get(id)??displayName(nameOf(id)),
  mirror:id=>mirrors?.map.get(nameOf(id).toLowerCase().replace(/\b(left|right)\b/g,m=>m==='left'?'right':'left')),
  overlap:(a,b)=>{const p=index?.concept(a)?.parts??[],q=index?.concept(b)?.parts??[];return p.some(i=>q.includes(i));},
  pos:id=>{
   const parts=index?.concept(id)?.parts??[],p:[number,number,number]=[0,0,0];
   for(const i of parts){const b=index!.atlas.parts[i].bounds;for(let a=0;a<3;a++)p[a]+=(b[0][a]+b[1][a])/2/parts.length;}
   return p;
  },
 };
}

export function dailyQueue(day=today()):string[]{
 const study=useAtlas.getState().study;
 return study?dailyPick(day,study.pool,nameOf).slice(0,DAILY_COUNT):[];
}

export function startDaily(){
 const st=useAtlas.getState(),day=today(),queue=dailyQueue(day);
 if(!queue.length||!useStudy.getState().hydrated||!usePlay.getState().hydrated)return false;
 const saved=useStudy.getState().daily;
 // Resume today's round where it stopped; only if it is the same five (an update could change the pool).
 const same=!!saved&&saved.day===day&&saved.answers.every((a,i)=>a.id===queue[i]),answers=same?saved.answers:[];
 st.startGame({mode:'daily',day,questions:queue.map(id=>({id,kind:'find'})),answers,tries:same?saved.tries??0:0,countdown:answers.length<queue.length});
 return true;
}

/** The structures of a study set or ready-made set that can be played (deep ones can't be seen, so they're left out). */
export function playableOf(ids:readonly string[]):Findable[]{
 const f=useAtlas.getState().study?.findable;if(!f)return [];
 return ids.map(id=>f.get(id)).filter((x):x is Findable=>!!x);
}
/** How many different structures there are: left and right count once. */
export const roundSize=(pool:readonly Findable[])=>new Set(pool.map(f=>sideless(nameOf(f.id)))).size;
/** A round shorter than this isn't worth offering. */
export const MIN_ROUND=3;

/** What a setup draws from, before its difficulty. */
export function sourcePool(s:Setup):Findable[]{
 const study=useAtlas.getState().study;if(!study)return [];
 if(!s.set)return study.pool.filter(f=>inTopic(s.topic,f));
 const {kind,id}=s.set;
 return playableOf(kind==='set'?useStudy.getState().sets.find(x=>x.id===id)?.items.map(i=>i.concept)??[]:study.sets.find(x=>x.id===id)?.items??[]);
}
/** How many different structures a setup can ask about. A chosen set is played whole, whatever the difficulty. */
export const setupSize=(s:Setup)=>roundSize(poolFor(sourcePool(s),{topic:'all',level:s.set?'mixed':s.level}));

/** Starts a round. 'limit' = today's free rounds are used up: the Pro sheet is opened instead. */
export function startPlay(mode:PlayMode,setup:Setup):boolean|'limit'{
 const st=useAtlas.getState(),study=st.study;if(!study||!useStudy.getState().hydrated||!usePlay.getState().hydrated)return false;
 if(practiceLeft()===0){if(st.game)st.endGame();st.openSheet('pro');return 'limit';}
 const w=world(),pool=sourcePool(setup);
 const questions=makeRound(mode,setup.set?{...setup,topic:'all',level:'mixed'}:setup,pool,w,Math.random,setup.set?distinct([...pool,...study.pool],w):study.pool);
 if(!questions.length)return false;
 usePlay.getState().setSetup(mode,setup);
 st.startGame({mode,day:today(),setup,questions,countdown:true});
 useStudy.getState().notePractice();
 return true;
}

/** Opens what the Games app asked for, as soon as the body and the questions are loaded. A round being played goes on. */
export function openActivity(what:'daily'|'rush'|'survival'){
 const ready=()=>{const s=useAtlas.getState();return !!(s.index&&s.study&&useStudy.getState().hydrated&&usePlay.getState().hydrated);};
 const go=(left:number)=>{
  if(!ready()){if(left)setTimeout(()=>go(left-1),250);return;}
  const st=useAtlas.getState();if(st.game)return;
  // Always the setup that counts for the leaderboards and challenges.
  if(what==='daily'?!startDaily():!startPlay(what,DEFAULT_SETUP))st.openPlay('home');
 };
 go(120);
}
