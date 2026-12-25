import type {Badge} from '../play/engine';

// What an avatar can be made of. It travels as twelve characters, one per slot (0-9a-z), so a room needs nothing else and
// an app that doesn't know a newer option shows the slot's first one. New options go at the end of a list, never in between.

export const SLOTS=['skin','hair','hairColor','face','beard','eyes','outfit','color','head','neck','hand','back'] as const;
export type Slot=typeof SLOTS[number];
export type Look=Record<Slot,number>;

export const SKIN=['#FBD9BF','#F1C29B','#DDA477','#C08457','#96603C','#7B4C30','#5C3A27'];
export const HAIR_COLOR=['#2A1F1C','#5B3A24','#9A6236','#D9A44E','#C4532F','#8E9AA3','#EDE7DC','#3E7CB8','#8A4FBF','#D8598C','#2E9C86','#1F3A5F'];
export const CLOTH=['#2FA7B8','#2C6FB5','#1F8A6D','#7B5CC9','#D85B7D','#C8443F','#E08A2E','#34424E','#5E7F3A','#E7B53C'];
export const BACK=['#BFE9EF','#CFE3FF','#D8F0D2','#FFE3BF','#FFD5DD','#E4DAFF','#FFF1B8','#D5DBE1','#1D4E63','#3A2D6B'];

/** Hair styles and head coverings; the colour goes with either. */
export const HAIR=['none','short','crop','bun','long','curls','bob','tail','braids','hijab','turban','cap','kippah'] as const;
export const FACE=['smile','grin','wink','calm','wow','proud'] as const;
export const BEARD=['none','stubble','moustache','short','full'] as const;
export const EYES=['none','round','square','loupes','goggles'] as const;
export const OUTFIT=['scrubs','coat','hoodie','pulse','medic','gown','ribs','professor'] as const;
export const HEAD=['none','mirror','lamp','graduate','crown'] as const;
export const NECK=['none','stethoscope','mask','badge','gold'] as const;
export const HAND=['none','hammer','clipboard','coffee','otoscope','bone','heart','brain','skull','dna'] as const;

export const SIZE:Record<Slot,number>={skin:SKIN.length,hair:HAIR.length,hairColor:HAIR_COLOR.length,face:FACE.length,beard:BEARD.length,eyes:EYES.length,outfit:OUTFIT.length,color:CLOTH.length,
 head:HEAD.length,neck:NECK.length,hand:HAND.length,back:BACK.length};

/** What has to be reached first, or a few extras that come with Pro. Everything else is free from the start. */
export type Unlock={level:number}|{badge:Badge}|{pro:true};
/** What a player has reached. */
export interface Have {level:number;badges:readonly Badge[];pro?:boolean}
export const LOCKS:Partial<Record<Slot,Record<number,Unlock>>>={
 eyes:{3:{level:4},4:{level:2}},
 outfit:{4:{level:3},5:{level:5},6:{pro:true},7:{pro:true}},
 head:{1:{level:3},2:{level:6},3:{level:10},4:{pro:true}},
 neck:{4:{badge:'streak7'}},
 hand:{4:{level:2},5:{badge:'found100'},6:{badge:'organs'},7:{level:8},8:{badge:'rush20'},9:{pro:true}},
};
export const lockOf=(slot:Slot,i:number,have:Have):Unlock|null=>{
 const u=LOCKS[slot]?.[i];return !u||('pro' in u?!!have.pro:'level' in u?have.level>=u.level:have.badges.includes(u.badge))?null:u;
};

export const encode=(l:Look)=>SLOTS.map(s=>l[s].toString(36)).join('');
export function decode(code:string):Look{
 return Object.fromEntries(SLOTS.map((s,i)=>{const n=parseInt(code[i]??'0',36);return [s,n<SIZE[s]?n:0];})) as Look;
}
export const isLook=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-z]{12}$/.test(v);

/** A random look from what the player already has. Bare heads, beards and full hands stay the exception. */
export function shuffled(have:Have,random:()=>number=Math.random):Look{
 const pick=(s:Slot,none=0)=>{const all=Array.from({length:SIZE[s]},(_,i)=>i).filter(i=>!lockOf(s,i,have));return random()<none?0:all[Math.floor(random()*all.length)];};
 const hair=pick('hair'),plain=['none','short','crop','turban','cap','kippah'].includes(HAIR[hair]);
 return {skin:pick('skin'),hair,hairColor:pick('hairColor'),face:pick('face'),beard:plain?pick('beard',.55):0,eyes:pick('eyes',.5),outfit:pick('outfit'),color:pick('color'),
  head:pick('head',.5),neck:pick('neck',.25),hand:pick('hand',.3),back:pick('back')};
}
