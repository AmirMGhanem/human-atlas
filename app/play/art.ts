import type {Mode} from './engine';
/** Survival's picture is the heart itself, from the organ rooms. */
export const artOf=(m:Mode)=>m==='survival'?'rooms/heart.webp':`play/${m==='daily'||m==='live'?'find':m}.webp`;
