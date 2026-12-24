// Which organ rooms exist, and what each room's screen needs. Light on purpose: the main app imports this file, the
// rooms themselves (3D and all) are loaded only when opened (defs.ts).

export const ROOMS=['heart','eye','ear','kidney','lungs'] as const;
export type RoomId=typeof ROOMS[number];
/** Levels per room, for progress on the section's home. */
export const LEVELS:Record<RoomId,number>={heart:7,eye:7,ear:7,kidney:7,lungs:7};

/** One stop of a room's quiz: "you're at X, where next?" */
export interface Question {at:string;answer:string;options:string[]}

const EYE=/\b(eye|eyeball|cornea|iris|lens|retina|choroid|sclera|vitreous|macula|optic (nerve|disc)|ciliary (body|muscle|processes?|ganglion)|aqueous humou?r|anterior chamber|ora serrata|central retinal|eyelid)\b/i;
const EAR=/\b(external ear|auricle of ear|cochlea|tympanic membrane|malleus|incus|stapes|vestibulocochlear)\b/i;
const KIDNEY=/\b(kidney|renal|calyx|ureter)\b/i;
const LUNGS=/\b(lung|bronch\w*|trachea|pulmonary (artery|vein)|diaphragm|bronchopulmonary)\b/i;
/** The room a structure belongs to, if any, for the button in its details. */
export function roomFor(name:string,system?:string):RoomId|null{
 if(system==='cardiac')return 'heart';
 if(EYE.test(name)&&!/of (forearm|liver)/i.test(name))return 'eye';
 if(EAR.test(name))return 'ear';
 if(KIDNEY.test(name)&&!/impression|surface|suprarenal/i.test(name))return 'kidney';
 if((LUNGS.test(name)||system==='respiratory')&&!/impression|surface|laryn|nasal|pharyn/i.test(name))return 'lungs';
 return null;
}
