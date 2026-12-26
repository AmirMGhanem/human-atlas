import type {RoomId} from './rooms/registry';
import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import type {SystemId} from './anatomy';
import type {AtlasIndex} from './atlas-index';
import type {CardIndex} from './study/cards';
import type {About, Fact} from './study/texts';
import {deviceLanguage,isLanguage,type Language} from './languages';
import type {SetCategory, StudyData} from './study/data';
import {judge,judgeIndex,level,MAX_TRIES,type Answer,type JudgeIndex,type Level,type Verdict} from './study/game';
import {answers as live} from './live/bridge';
import {comboOf,HEARTS,limitOf,points,RUSH_MS,scoreOf,type Mode,type PlayMode,type Question,type Setup} from './play/engine';

// The whole app's mutable state. Viewer subscribes and renders; UI reads and calls actions. Keep it small.

export type LayerGroupId='skin'|'muscles'|'arteries'|'veins'|'nerves'|'bones'|'joints'|'organs';
/** on = solid and tappable · faded = translucent context, not tappable · off = not drawn. */
export type LayerState='on'|'faded'|'off';
export interface LayerGroup {id:LayerGroupId;name:string;systems:SystemId[];color:string}

// Peel order, outside → in (spec: skin → muscle → vascular → nervous → skeletal), then the rest.
export const LAYER_GROUPS:LayerGroup[]=[
 {id:'skin',name:'Skin',systems:['integumentary'],color:'#ba9b7d'},
 {id:'muscles',name:'Muscles',systems:['muscular'],color:'#a85b50'},
 {id:'arteries',name:'Arteries',systems:['arterial'],color:'#c05245'},
 {id:'veins',name:'Veins',systems:['venous'],color:'#527c9f'},
 {id:'nerves',name:'Nerves',systems:['nervous'],color:'#d8b565'},
 {id:'bones',name:'Bones',systems:['skeletal'],color:'#e2d9ba'},
 {id:'joints',name:'Ligaments & cartilage',systems:['connective'],color:'#aec3bb'},
 {id:'organs',name:'Organs',systems:['cardiac','respiratory','digestive','urinary','reproductive','endocrine','lymphatic','sensory'],color:'#b8916b'},
];
export const groupOfSystem=(s:SystemId)=>LAYER_GROUPS.find(g=>g.systems.includes(s))!.id;
const DEFAULT_LAYERS:Record<LayerGroupId,LayerState>={skin:'off',muscles:'on',arteries:'on',veins:'on',nerves:'on',bones:'on',joints:'on',organs:'on'};

// ---------- settings (persisted on the device) ----------
/** Only the male model ships. The female pipeline exists but is disabled (see ARCHITECTURE.md → Female hybrid). */
export type BodyId='male';
/** high: device pixel ratio up to 3 · balanced: 2 · battery: 1.5 and the lighter LOD always. */
export type Quality='high'|'balanced'|'battery';
/** system follows iOS "Reduce Motion"; reduce = instant camera moves, no momentum; full = always animate. */
export type MotionPref='system'|'reduce'|'full';
export type {Language} from './languages';
export interface Settings {
 body:BodyId;
 /** External genitalia are hidden (and the skin covered over) unless this is on. */
 showIntimate:boolean;
 showLatin:boolean;
 haptics:boolean;
 motion:MotionPref;
 quality:Quality;
 language:Language;
 /** First-run tips were shown and dismissed. Reset settings shows them again. */
 tipsSeen:boolean;
 /** The study sets sheet was opened once; until then its button carries a "new" dot. */
 studySeen:boolean;
 /** The organ rooms were opened once; until then their button says they're new. */
 roomsSeen:boolean;
 /** The Move section was opened once. */
 moveSeen:boolean;
 /** Daily challenge reminder (local notification) and its time, "HH:MM". */
 reminder:boolean;
 reminderTime:string;
 /** The reminder was offered once after a finished daily (whatever the answer), so it isn't offered again. */
 reminderAsked:boolean;
 /** The day's fact as a notification, its time, whether it was offered once, and the last day whose fact was read. */
 factReminder:boolean;
 factTime:string;
 factAsked:boolean;
 factSeen:number;
}
// First launch follows the device language (Info.plist declares every supported language, so WKWebView reports it).
export const DEFAULT_SETTINGS:Settings={body:'male',showIntimate:false,showLatin:true,haptics:true,motion:'system',quality:'balanced',language:deviceLanguage(),tipsSeen:false,studySeen:false,roomsSeen:false,moveSeen:false,reminder:false,reminderTime:'19:00',reminderAsked:false,factReminder:false,factTime:'09:00',factAsked:false,factSeen:0};

/** Selected concept plus the hierarchy path it was reached by (root 'body' → concept). */
export interface Selection {concept:string;path:string[]}
/** Exploded view: the concept whose parts are pulled apart, and how far (0–1). `animate` says whether the viewer eases
 *  to the new amount (buttons) or jumps (slider drags). Collapsing animates to 0 and then clears the state. */
export interface Explode {concept:string;amount:number;animate:boolean;closing?:boolean}
/** Opening spread of the Explode button; the slider goes from 0 to 1. */
export const EXPLODE_DEFAULT=.5;
export const EXPLODE_CLOSE_MS=450;

/** Screen space covered by floating UI (CSS px). The camera frames selections in what remains. */
export interface Insets {right:number;bottom:number;left:number;top:number}

export type Sheet='settings'|'credits'|'search'|'study';

/** A round of the game (rules in play/engine.ts). Daily: the day's five structures (progress is also saved in the study
 *  store, so a round can be resumed). `phase`: ready = 3-2-1, nothing given away yet · ask = answering · found = right ·
 *  revealed = missed, the answer is shown · done = results. */
export interface Game {
 /** Unique per round, so a result is booked once. */
 rid:number;
 mode:Mode;day:number;setup:Setup|null;
 queue:string[];questions:Question[];at:number;answers:Answer[];tries:number;
 score:number;combo:number;bestCombo:number;hearts:number;
 /** How many answers the round already had when it started (a resumed daily), so reopening results isn't a new round. */
 from:number;
 phase:'ready'|'ask'|'found'|'revealed'|'done';
 /** The last answer's verdict (wrong, other side…), for feedback; `nonce` changes with every tap so feedback replays. */
 last:Verdict|null;nonce:number;
 /** The option tapped in a 'name' question. */
 picked:string|null;
 /** Points of the last answer, to show as they are won. */
 won:number;
 /** performance.now() when the current question started (moved forward while paused or in the background). */
 started:number;
 /** Time allowed for the current question in ms, 0 = none. */
 limit:number;
 /** Rush: when the round is over. */
 endsAt:number|null;
 /** performance.now() when paused; null = running. */
 paused:number|null;
}
const QUESTION_CAP_MS=5*60_000;

/** Flashcard session over one study set: the remaining queue (concept ids) and whether the answer is showing. */
export interface Review {setId:string;queue:string[];done:number;total:number;revealed:boolean}

/** Where the Study page is: its home, one body region's sets, one of the student's sets, or a ready-made set. */
export type StudyPlace={kind:'home'}|{kind:'region';category:SetCategory}|{kind:'set';id:string}|{kind:'ready';id:string}|{kind:'exam'}|{kind:'map'}|{kind:'plan'}|{kind:'fact';/** Day number; today's when left out. */day?:number};
export type PlayPlace='home'|'live'|'boards'|'badges'|'history'|{setup:PlayMode;set?:Setup['set']};

interface State {
 index:AtlasIndex|null;
 /** Structure names in the UI language (English names live in the atlas itself). */
 names:{lang:Language;map:Map<string,string>}|null;
 setNames:(names:{lang:Language;map:Map<string,string>}|null)=>void;
 /** Muscle cards, loaded after the anatomy. */
 cards:CardIndex|null;
 setCards:(cards:CardIndex|null)=>void;
 /** Daily facts and longer texts in the UI language (study/texts.ts), loaded once the body is on screen. */
 facts:Fact[]|null;
 about:About|null;
 setTexts:(t:{facts?:Fact[];about?:About})=>void;
 /** Concept waiting for a study set to be picked (the Add to set picker is open). */
 adding:string|null;
 setAdding:(concept:string|null)=>void;
 /** Set whose structures are all highlighted on the body. */
 showingSet:string|null;
 showSet:(id:string|null)=>void;
 studyAt:StudyPlace;
 openStudy:(at?:StudyPlace)=>void;
 review:Review|null;
 startReview:(setId:string,queue:string[])=>void;
 reveal:()=>void;
 /** Next card; `again` puts the current one back a few cards later. */
 nextCard:(again:boolean,gap:number)=>void;
 endReview:()=>void;
 /** Ready-made sets and game data (study.json), loaded after the anatomy. */
 study:StudyData|null;
 setStudy:(d:StudyData|null)=>void;
 game:Game|null;
 /** Starts a round; `answers` resumes a saved daily round part-way. */
 startGame:(g:{mode:Mode;day:number;setup?:Setup|null;questions:Question[];answers?:Answer[];tries?:number;countdown?:boolean})=>void;
 /** The countdown is over: the first question and the clock start. */
 gameGo:()=>void;
 /** An option tapped in a 'name' question. */
 gameChoose:(id:string)=>void;
 /** The question's time, or a Rush round's, ran out. */
 gameTimeout:()=>void;
 gamePause:(on:boolean)=>void;
 /** Ends the round early: straight to the results of what was answered. */
 gameFinish:()=>void;
 /** A tap on the model during a round (part index, -1 for empty space). */
 gameTap:(part:number)=>Verdict|null;
 /** "Show me": give up on the current structure. */
 gameReveal:()=>void;
 gameNext:()=>void;
 /** Leaves the round, back to the Play section unless told otherwise. */
 endGame:(to?:PlayPlace|null)=>void;
 /** The Play section: its home, a mode's setup, the leaderboards or the badges. */
 play:PlayPlace|null;
 openPlay:(p:PlayPlace|null)=>void;
 layers:Record<LayerGroupId,LayerState>;
 isolated:LayerGroupId|null;
 selection:Selection|null;
 insets:Insets;
 /** Incremented to ask the viewer to re-frame the current selection (or the body when none). */
 frameNonce:number;
 explode:Explode|null;
 /** Incremented to ask the viewer to return to the home view. */
 resetNonce:number;

 setIndex:(index:AtlasIndex)=>void;
 toggleLayer:(id:LayerGroupId)=>void;
 isolateLayer:(id:LayerGroupId)=>void;
 showAllLayers:()=>void;
 selectPart:(part:number)=>void;
 selectConcept:(concept:string,path:string[])=>void;
 stepOut:()=>void;
 clearSelection:()=>void;
 setInsets:(insets:Partial<Insets>)=>void;
 frame:()=>void;
 /** Fly to these parts (an attachment, a nerve) without changing the selection; cleared by the next selection. */
 frameTarget:number[]|null;
 frameOn:(parts:number[])=>void;
 resetView:()=>void;
 /** Pull apart the group a selection belongs to (see explodeTarget). */
 explodeStart:(concept:string)=>void;
 setExplodeAmount:(amount:number)=>void;
 explodeEnd:()=>void;

 settings:Settings;
 setSetting:<K extends keyof Settings>(key:K,value:Settings[K])=>void;
 resetSettings:()=>void;
 /** Which full-screen sheet is open over the viewer, if any. */
 sheet:Sheet|null;
 /** An organ room or the Move section is open: a full-screen world of its own over the body. */
 room:RoomId|'home'|'move'|null;
 /** From the section's home, closing a room goes back there. */
 roomBack:boolean;
 openRoom:(room:RoomId|'home'|'move'|null)=>void;
 openSheet:(sheet:Sheet|null)=>void;
}

export const useAtlas=create<State>()(persist((set,get)=>({
 index:null,room:null,roomBack:false,names:null,cards:null,facts:null,about:null,study:null,game:null,adding:null,showingSet:null,review:null,studyAt:{kind:'home'},layers:{...DEFAULT_LAYERS},isolated:null,selection:null,insets:{right:0,bottom:0,left:0,top:0},frameNonce:0,resetNonce:0,explode:null,

 setIndex:index=>set({index}),
 openRoom:room=>set(s=>room===null&&s.roomBack&&s.room!=='home'?{room:'home',roomBack:false}
  :{play:null,room,roomBack:!!room&&room!=='home'&&room!=='move'&&s.room==='home',sheet:null,settings:room==='move'?{...s.settings,moveSeen:true}:room?{...s.settings,roomsSeen:true}:s.settings}),
 setCards:cards=>set({cards}),
 setNames:names=>set({names}),
 setTexts:t=>set(t),
 setAdding:adding=>set({adding}),
 showSet:id=>{set({showingSet:id,selection:null});get().explodeEnd();},
 openStudy:(at={kind:'home'})=>set({studyAt:at,sheet:'study',play:null,room:null,roomBack:false,selection:null,showingSet:null}),
 startReview:(setId,queue)=>{
  if(!queue.length)return;get().explodeEnd();
  set(s=>({review:{setId,queue,done:0,total:queue.length,revealed:false},sheet:null,showingSet:null,selection:null,frameNonce:s.frameNonce+1}));
 },
 reveal:()=>set(s=>s.review?{review:{...s.review,revealed:true}}:s),
 nextCard:(again,gap)=>set(s=>{
  const r=s.review;if(!r)return s;
  const [cur,...rest]=r.queue;
  const queue=again&&cur?[...rest.slice(0,gap),cur,...rest.slice(gap)]:rest;
  return {review:{...r,queue,done:again?r.done:r.done+1,revealed:false},frameNonce:s.frameNonce+1};
 }),
 // Flashcards end where they were started: on the set's page.
 endReview:()=>set(s=>({review:null,...(s.review?{sheet:'study' as const,studyAt:{kind:'set' as const,id:s.review.setId}}:{}),resetNonce:s.resetNonce+1})),
 setStudy:study=>set({study}),
 startGame:({mode,day,setup=null,questions,answers=[],tries=0,countdown=false})=>{
  if(!questions.length)return;get().explodeEnd();
  const done=answers.length>=questions.length,now=performance.now(),at=Math.min(answers.length,questions.length-1),combo=comboOf(answers);
  set(s=>({game:{rid:++rounds,mode,day,setup,queue:questions.map(q=>q.id),questions,at,answers,from:answers.length,tries:done?0:Math.max(0,Math.min(MAX_TRIES-1,tries)),
    score:scoreOf(answers),combo,bestCombo:combo,hearts:HEARTS,phase:done?'done':countdown?'ready':'ask',last:null,nonce:0,picked:null,won:0,
    started:now,limit:limitOf(mode,questions[at].kind,setup),endsAt:mode==='rush'?now+RUSH_MS:null,paused:null},
   play:null,room:null,roomBack:false,review:null,sheet:null,showingSet:null,selection:null,adding:null,resetNonce:s.resetNonce+1}));
 },
 gameGo:()=>set(s=>{
  const g=s.game;if(!g||g.phase!=='ready')return s;const now=performance.now();
  return {game:{...g,phase:'ask',started:now,endsAt:g.mode==='rush'?now+RUSH_MS:null}};
 }),
 gameTap:part=>{
  const g=get().game,ix=judgeOf(get().index);if(!g||!ix||g.phase!=='ask'||g.paused!==null||g.questions[g.at].kind!=='find')return null;
  const v=judge(ix,g.queue[g.at],part);
  if(v.kind==='miss')return v;
  if(g.mode==='live')live.send({t:'tap',p:part});
  if(v.kind==='correct'){set({game:right(g,v,levelIn(get().study,g))});return v;}
  // In Survival a wrong tap costs a heart; elsewhere it uses up one of three tries.
  const tries=g.tries+1,hearts=g.mode==='survival'?g.hearts-1:g.hearts;
  if(tries>=MAX_TRIES||hearts<=0)set(s=>({game:{...missed(g,v,tries),hearts},frameNonce:s.frameNonce+1}));
  else set({game:{...g,tries,hearts,combo:0,last:v,nonce:g.nonce+1}});
  return v;
 },
 gameChoose:id=>{
  const g=get().game;if(!g||g.phase!=='ask'||g.paused!==null||g.questions[g.at].kind!=='name')return;
  if(g.mode==='live')live.send({t:'pick',id});
  if(id===g.queue[g.at]){set({game:{...right(g,{kind:'correct'},levelIn(get().study,g)),picked:id}});return;}
  set({game:{...missed(g,{kind:'wrong',tapped:id},1),picked:id,hearts:g.mode==='survival'?g.hearts-1:g.hearts}});
 },
 gameReveal:()=>{
  const g=get().game;if(!g||g.phase!=='ask'||g.paused!==null)return;
  // Out of time in a live round: the server knows by itself, and an answer on its way may still count there.
  if(g.mode==='live'&&performance.now()<g.started+g.limit-50)live.send({t:'pass'});
  set(s=>({game:{...missed(g,null,g.tries),hearts:g.mode==='survival'?g.hearts-1:g.hearts},frameNonce:s.frameNonce+1}));
 },
 gameTimeout:()=>{
  const g=get().game;if(!g||g.phase==='done'||g.phase==='ready'||g.paused!==null)return;
  // Rush ends on the spot; the question on screen doesn't count.
  if(g.endsAt!==null){set({game:{...g,phase:'done',last:null}});return;}
  if(g.phase==='ask')get().gameReveal();
 },
 gameNext:()=>{
  const g=get().game;if(!g||(g.phase!=='found'&&g.phase!=='revealed'))return;
  if(g.at+1>=g.queue.length||g.hearts<=0){set({game:{...g,phase:'done',last:null}});return;}
  const next=g.questions[g.at+1];
  set(s=>({game:{...g,at:g.at+1,tries:0,phase:'ask',last:null,picked:null,started:performance.now(),limit:limitOf(g.mode,next.kind,g.setup)},
   ...(next.kind==='name'?{frameNonce:s.frameNonce+1}:{})}));
 },
 gameFinish:()=>set(s=>s.game?{game:{...s.game,phase:'done',last:null,paused:null}}:s),
 gamePause:on=>set(s=>{
  const g=s.game;if(!g||g.phase==='done'||on===(g.paused!==null))return s;
  if(on)return {game:{...g,paused:performance.now()}};
  const ms=performance.now()-g.paused!;
  return {game:{...g,paused:null,started:g.started+ms,endsAt:g.endsAt===null?null:g.endsAt+ms}};
 }),
 // A round of weak spots was started from Study and goes back there.
 endGame:(to='home')=>set(s=>({game:null,...(to==='home'&&s.game?.setup?.ids?{play:null,sheet:'study' as const}:{play:to}),resetNonce:s.resetNonce+1})),
 play:null,
 openPlay:play=>set({play,room:null,sheet:null,selection:null,showingSet:null}),
 // on ↔ faded; an isolated-off layer comes back on.
 toggleLayer:id=>set(s=>({isolated:null,layers:{...s.layers,[id]:s.layers[id]==='on'?'faded':'on'}})),
 isolateLayer:id=>set(s=>s.isolated===id?{isolated:null,layers:{...DEFAULT_LAYERS}}:{isolated:id,layers:Object.fromEntries(LAYER_GROUPS.map(g=>[g.id,g.id===id?'on':'off'])) as Record<LayerGroupId,LayerState>}),
 showAllLayers:()=>set({isolated:null,layers:{...DEFAULT_LAYERS}}),

 selectPart:part=>{const p=get().index?.atlas.parts[part];if(!p)return;set(s=>({selection:{concept:p.concept,path:p.path},showingSet:null,frameTarget:null,frameNonce:s.frameNonce+1}));},
 selectConcept:(concept,path)=>{
  if(concept==='body'){get().clearSelection();get().resetView();return;}
  const at=path.indexOf(concept);set(s=>({selection:{concept,path:at>=0?path.slice(0,at+1):[...path,concept]},showingSet:null,frameTarget:null,frameNonce:s.frameNonce+1}));
 },
 stepOut:()=>{const sel=get().selection;if(!sel)return;const parent=sel.path.at(-2);if(!parent)get().clearSelection();else get().selectConcept(parent,sel.path);},
 clearSelection:()=>{set({selection:null,showingSet:null});get().explodeEnd();},
 setInsets:insets=>set(s=>{const next={...s.insets,...insets};return next.right===s.insets.right&&next.bottom===s.insets.bottom&&next.left===s.insets.left&&next.top===s.insets.top?s:{insets:next};}),
 frame:()=>set(s=>({frameTarget:null,frameNonce:s.frameNonce+1})),
 frameTarget:null,
 frameOn:parts=>set(s=>({frameTarget:parts,frameNonce:s.frameNonce+1})),
 resetView:()=>{get().explodeEnd();set(s=>({resetNonce:s.resetNonce+1}));},
 explodeStart:concept=>{if(get().explode)return;set({explode:{concept,amount:EXPLODE_DEFAULT,animate:true}});},
 setExplodeAmount:amount=>set(s=>s.explode&&!s.explode.closing?{explode:{...s.explode,amount,animate:false}}:s),
 explodeEnd:()=>{
  const e=get().explode;if(!e||e.closing)return;
  set({explode:{...e,amount:0,animate:true,closing:true}});
  // Clear once the parts are home, then re-frame the selection (if any) in the normal view.
  window.setTimeout(()=>{if(get().explode?.closing){set({explode:null});if(get().selection)get().frame();}},EXPLODE_CLOSE_MS);
 },

 settings:{...DEFAULT_SETTINGS},
 // Switching body invalidates the index and selection; page.tsx reloads the atlas for the new body.
 setSetting:(key,value)=>set(s=>key==='body'&&value!==s.settings.body
  ?{settings:{...s.settings,[key]:value},index:null,cards:null,study:null,game:null,selection:null,explode:null,review:null,showingSet:null,isolated:null,layers:{...DEFAULT_LAYERS}}
  :{settings:{...s.settings,[key]:value}}),
 resetSettings:()=>set(s=>s.settings.body===DEFAULT_SETTINGS.body?{settings:{...DEFAULT_SETTINGS}}:{settings:{...DEFAULT_SETTINGS},index:null,selection:null,isolated:null,layers:{...DEFAULT_LAYERS}}),
 sheet:null,
 openSheet:sheet=>set({sheet}),
}),{
 name:'body-explorer.settings',version:2,
 // Only preferences persist; anatomy state starts fresh each launch.
 partialize:s=>({settings:s.settings}),
 // v1 could store body 'female', which no longer exists: always male.
 merge:(saved,current)=>{
  const st={...DEFAULT_SETTINGS,...(saved as {settings?:Partial<Settings>})?.settings,body:'male' as const};
  // A language this build doesn't know (stored by a newer or older build) falls back to the device's.
  if(!isLanguage(st.language))st.language=deviceLanguage();
  return {...current,settings:st};
 },
 migrate:state=>state as never,
}));

const judges=new WeakMap<object,JudgeIndex>();
const judgeOf=(index:AtlasIndex|null)=>{if(!index)return null;let j=judges.get(index.atlas);if(!j){j=judgeIndex(index.atlas);judges.set(index.atlas,j);}return j;};

let rounds=0;
const levelIn=(study:StudyData|null,g:Game)=>level(study?.findable.get(g.queue[g.at])?.seen??0);
const took=(g:Game)=>Math.min(QUESTION_CAP_MS,performance.now()-g.started);
const right=(g:Game,v:Verdict,lv:Level):Game=>{
 const tries=g.tries+1,combo=tries===1?g.combo+1:0,ms=took(g),won=points({level:lv,kind:g.questions[g.at].kind,tries,ms,combo});
 return {...g,phase:'found',last:v,nonce:g.nonce+1,combo,bestCombo:Math.max(g.bestCombo,combo),won,score:g.score+won,answers:[...g.answers,{id:g.queue[g.at],tries,found:true,ms,points:won}]};
};
const missed=(g:Game,v:Verdict|null,tries:number):Game=>({...g,tries,phase:'revealed',last:v,nonce:g.nonce+1,combo:0,won:0,answers:[...g.answers,{id:g.queue[g.at],tries,found:false,ms:took(g),points:0}]});

/** The group Explode pulls apart for a selection: the selected concept itself if it has at least two parts, otherwise its
 *  nearest ancestor that does (a single bone explodes the region it belongs to). Never the whole body. */
export function explodeTarget(s:Pick<State,'index'|'selection'>):string|null{
 if(!s.index||!s.selection)return null;
 for(const id of [...s.selection.path].reverse()){
  if(id==='body')break;
  const parts=s.index.concept(id)?.parts.filter(i=>s.index!.atlas.parts[i].intimate!=='hide'&&s.index!.atlas.parts[i].intimate!=='cover');
  if(parts&&parts.length>=2)return id;
 }
 return null;
}

/** Parts (mesh indices) of the current selection, or null. */
export const selectionParts=(s:Pick<State,'index'|'selection'>)=>s.selection&&s.index?s.index.concept(s.selection.concept)?.parts??null:null;
