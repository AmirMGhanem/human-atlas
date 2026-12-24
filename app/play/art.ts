import type {PlayMode} from './engine';
/** Survival's picture is the heart itself, from the organ rooms. */
export const artOf=(m:PlayMode)=>m==='survival'?'rooms/heart.webp':`play/${m}.webp`;
