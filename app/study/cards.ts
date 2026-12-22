import type {AtlasIndex} from '../atlas-index';
import type {Language} from '../store';

// Muscle cards: origin, insertion, nerve, blood supply and action for each muscle, written by scripts/build-cards.mjs
// into public/atlas/<body>/cards.json. Loaded once, after the anatomy, so it never slows the first frame.

/** A card fact: English always; other languages are merged in from the language pack (names.ts). */
export type Fact={en:string}&Partial<Record<Language,string>>;
export type Pin=[number,number,number];
export interface Attachment {/** Bone (or cartilage, tendon) parts the attachment touches. */bones:number[];/** Point on the contact surface, world space. */pin:Pin|null}
export interface CardSide {side:'R'|'L'|'M';parts:number[];origin:Attachment;insertion:Attachment;nerve:number[];artery:number[]}
export interface MuscleCard {key:string;name:Fact;group?:Fact;origin:Fact;insertion:Fact;nerve:Fact;artery?:Fact;action:Fact;sides:CardSide[]}

export interface CardIndex {
 cards:MuscleCard[];
 /** Card and side for a muscle part (mesh index). */
 byPart:Map<number,{card:MuscleCard;side:CardSide}>;
}

export async function loadCards(body:string):Promise<CardIndex>{
 const r=await fetch(`atlas/${body}/cards.json`);
 if(!r.ok)return {cards:[],byPart:new Map()};
 const data=await r.json() as {version:number;cards:MuscleCard[]};
 const byPart=new Map<number,{card:MuscleCard;side:CardSide}>();
 for(const card of data.cards)for(const side of card.sides)for(const p of side.parts)byPart.set(p,{card,side});
 return {cards:data.cards,byPart};
}

export interface CardView {card:MuscleCard;sides:CardSide[]}
/** The card for a concept: when every part of it belongs to one muscle (a muscle, one side of it, or one of its heads). */
export function cardFor(cards:CardIndex|null,index:AtlasIndex|null,concept:string):CardView|null{
 if(!cards||!index)return null;
 const parts=index.concept(concept)?.parts;if(!parts?.length)return null;
 let card:MuscleCard|null=null;const sides=new Set<CardSide>();
 for(const p of parts){const hit=cards.byPart.get(p);if(!hit||(card&&hit.card!==card))return null;card=hit.card;sides.add(hit.side);}
 return card?{card,sides:[...sides]}:null;
}

export const factText=(f:Fact|undefined,lang:Language)=>f?(f[lang]||f.en):'';

/** Lower-cased text of a card's attachments, for search ("greater tubercle" → muscles inserting there). */
export const attachmentText=(c:MuscleCard,lang:Language='en')=>`${c.origin.en} ${c.insertion.en} ${c.origin[lang]??''} ${c.insertion[lang]??''}`.toLowerCase();
