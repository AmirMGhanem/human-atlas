import {useAtlas, type Game} from '../store';
import {useStudy} from '../study/sets';
import {practiceLeft} from '../entitlements';
import {today} from '../study/leitner';
import {DAILY_COUNT, dailyPick, practicePick, sideless, type Findable, type Scene} from '../study/game';

// Starting a round from anywhere (dock, study home, a set, "Play again"). The daily round always uses English names
// for its pick, so everyone gets the same five structures whatever their language.

const PRACTICE_COUNT=8;
const nameOf=(id:string)=>useAtlas.getState().index?.concept(id)?.name??id;

export function dailyQueue(day=today()):string[]{
 const study=useAtlas.getState().study;
 return study?dailyPick(day,study.pool,nameOf).slice(0,DAILY_COUNT):[];
}

export function startDaily(){
 const st=useAtlas.getState(),day=today(),queue=dailyQueue(day);
 if(!queue.length||!useStudy.getState().hydrated)return false;
 const saved=useStudy.getState().daily;
 // Resume today's round where it stopped; only if it is the same five (an update could change the pool).
 const same=!!saved&&saved.day===day&&saved.answers.every((a,i)=>a.id===queue[i]);
 st.startGame({mode:'daily',day,source:{kind:'daily'},queue,answers:same?saved.answers:[],tries:same?saved.tries??0:0});
 return true;
}

/** The structures of a study set or ready-made set that can be played (deep ones can't be seen, so they're left out). */
export function playableOf(ids:readonly string[]):Findable[]{
 const f=useAtlas.getState().study?.findable;if(!f)return [];
 return ids.map(id=>f.get(id)).filter((x):x is Findable=>!!x);
}

/** How many questions a round from these structures can have: left and right count once, as in practicePick. */
export const roundSize=(pool:readonly Findable[])=>Math.min(PRACTICE_COUNT,new Set(pool.map(f=>sideless(nameOf(f.id)))).size);
/** A round shorter than this isn't worth offering. */
export const MIN_ROUND=3;

/** Scenes with enough structures for a proper round (some, like joints, have only a couple of visible ones). */
export function sceneSize(scene:Scene){
 const pool=useAtlas.getState().study?.pool??[];
 return roundSize(pool.filter(f=>f.scene===scene));
}

/** Starts a practice round. 'limit' = today's free rounds are used up: the Pro sheet is opened instead. */
export function startPractice(source:Game['source']={kind:'random'}):boolean|'limit'{
 const st=useAtlas.getState(),study=st.study;if(!study||!useStudy.getState().hydrated)return false;
 if(practiceLeft()===0){if(st.game)st.endGame();st.openSheet('pro');return 'limit';}
 let pool:Findable[];
 if(source.kind==='set')pool=playableOf(useStudy.getState().sets.find(s=>s.id===source.id)?.items.map(i=>i.concept)??[]);
 else if(source.kind==='ready')pool=playableOf(study.sets.find(s=>s.id===source.id)?.items??[]);
 else pool=study.pool;
 const scene:Scene|undefined=source.kind==='random'?source.scene:undefined;
 const queue=practicePick(pool,PRACTICE_COUNT,nameOf,Math.random,scene);
 if(!queue.length)return false;
 st.startGame({mode:'practice',day:today(),source:source.kind==='daily'?{kind:'random'}:source,queue});
 useStudy.getState().notePractice();
 return true;
}
