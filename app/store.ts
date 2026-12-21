import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import type {SystemId} from './anatomy';
import type {AtlasIndex} from './atlas-index';
import type {CardIndex} from './study/cards';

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
/** UI language. Hebrew switches the layout to right-to-left. Anatomy names fall back to English where no Hebrew term exists. */
export type Language='en'|'he';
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
}
// First launch follows the device language (WKWebView reports Hebrew on Hebrew devices; Info.plist declares en + he).
const deviceLanguage=():Language=>typeof navigator!=='undefined'&&navigator.language?.toLowerCase().startsWith('he')?'he':'en';
export const DEFAULT_SETTINGS:Settings={body:'male',showIntimate:false,showLatin:true,haptics:true,motion:'system',quality:'balanced',language:deviceLanguage(),tipsSeen:false,studySeen:false};

/** Selected concept plus the hierarchy path it was reached by (root 'body' → concept). */
export interface Selection {concept:string;path:string[]}
/** Exploded view: the concept whose parts are pulled apart, and how far (0–1). `animate` says whether the viewer eases
 *  to the new amount (buttons) or jumps (slider drags). Collapsing animates to 0 and then clears the state. */
export interface Explode {concept:string;amount:number;animate:boolean;closing?:boolean}
/** Opening spread of the Explode button; the slider goes from 0 to 1. */
export const EXPLODE_DEFAULT=.5;
export const EXPLODE_CLOSE_MS=450;

/** Screen space covered by floating UI (CSS px). The camera frames selections in what remains. */
export interface Insets {right:number;bottom:number;left:number}

export type Sheet='settings'|'credits'|'search'|'study';

/** Flashcard session over one study set: the remaining queue (concept ids) and whether the answer is showing. */
export interface Review {setId:string;queue:string[];done:number;total:number;revealed:boolean}

interface State {
 index:AtlasIndex|null;
 /** Muscle cards, loaded after the anatomy. */
 cards:CardIndex|null;
 setCards:(cards:CardIndex|null)=>void;
 /** Concept waiting for a study set to be picked (the Add to set picker is open). */
 adding:string|null;
 setAdding:(concept:string|null)=>void;
 /** Set whose structures are all highlighted on the body. */
 showingSet:string|null;
 showSet:(id:string|null)=>void;
 review:Review|null;
 startReview:(setId:string,queue:string[])=>void;
 reveal:()=>void;
 /** Next card; `again` puts the current one back a few cards later. */
 nextCard:(again:boolean,gap:number)=>void;
 endReview:()=>void;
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
 openSheet:(sheet:Sheet|null)=>void;
}

export const useAtlas=create<State>()(persist((set,get)=>({
 index:null,cards:null,adding:null,showingSet:null,review:null,layers:{...DEFAULT_LAYERS},isolated:null,selection:null,insets:{right:0,bottom:0,left:0},frameNonce:0,resetNonce:0,explode:null,

 setIndex:index=>set({index}),
 setCards:cards=>set({cards}),
 setAdding:adding=>set({adding}),
 showSet:id=>{set({showingSet:id,selection:null});get().explodeEnd();},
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
 endReview:()=>set(s=>({review:null,frameNonce:s.frameNonce+1})),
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
 setInsets:insets=>set(s=>{const next={...s.insets,...insets};return next.right===s.insets.right&&next.bottom===s.insets.bottom&&next.left===s.insets.left?s:{insets:next};}),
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
  ?{settings:{...s.settings,[key]:value},index:null,cards:null,selection:null,explode:null,review:null,showingSet:null,isolated:null,layers:{...DEFAULT_LAYERS}}
  :{settings:{...s.settings,[key]:value}}),
 resetSettings:()=>set(s=>s.settings.body===DEFAULT_SETTINGS.body?{settings:{...DEFAULT_SETTINGS}}:{settings:{...DEFAULT_SETTINGS},index:null,selection:null,isolated:null,layers:{...DEFAULT_LAYERS}}),
 sheet:null,
 openSheet:sheet=>set({sheet}),
}),{
 name:'body-explorer.settings',version:2,
 // Only preferences persist; anatomy state starts fresh each launch.
 partialize:s=>({settings:s.settings}),
 // v1 could store body 'female', which no longer exists: always male.
 merge:(saved,current)=>({...current,settings:{...DEFAULT_SETTINGS,...(saved as {settings?:Partial<Settings>})?.settings,body:'male'}}),
 migrate:state=>state as never,
}));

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
