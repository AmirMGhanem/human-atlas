import type {Tint} from '../viewer';

/** Takes a picture of the body coloured by what the student knows. Set by page.tsx, which owns the viewer. */
export const bodyPicture:{take:((tint:ReadonlyMap<number,Tint>,w:number,h:number)=>string|null)|null}={take:null};
