import type {ComponentType} from 'react';
import type {LucideIcon} from 'lucide-react';
import type {Question, RoomId} from './registry';
import type {OrganScene, SceneEvents, SceneOptions} from './stage';
import {EN, type Key} from '../locales/en';

export interface PlayProps {
 /** Sends a value to the 3D view and the room's sound. */ set:(name:string,v:number)=>void;
 /** Called every frame with the room's clock and rate while set, for live traces. */ clock:{current:((t:number,rate:number)=>void)|null}}
/** A room's own synthesised sound. */
export interface RoomSound {start():void;stop():void;pulse?(second:boolean):void;set?(name:string,v:number):void;dispose():void}

export interface RoomDef {
 id:RoomId;
 create(host:HTMLElement,events:SceneEvents,opts:SceneOptions):OrganScene;
 /** Levels of the Dig tab, outside to in: keys `<id>.depth.<level>` and `…Body`. */ levels:readonly string[];
 /** Levels with the slider that opens the organ. */ cutLevels:readonly string[];
 /** Journey tab: the part lit at each step (null = none): keys `<id>.step<n>` and `…Body`. */ journey:(string|null)[];
 legend?:{key:Key;color:string}[];
 quiz:Question[];
 /** The level shown behind each of the other tabs. */ behind:{journey:string;play:string;quiz:string};
 /** Journey steps that belong to another level (e.g. down in the microscope). */ stepLevel?:Record<number,string>;
 /** The same for quiz stops, by the part you are at. */ quizLevel?:Record<string,string>;
 Play:ComponentType<PlayProps>;
 icons:{journey:LucideIcon;play:LucideIcon;badge:LucideIcon};
 sound?:()=>RoomSound;
 /** Tapping the 3D view answers the quiz. Off for rooms whose stops aren't all on show. */ tapQuiz?:boolean;
}

/** A room's own string if it has one, else the section's shared one. */
export const roomKey=(id:RoomId,k:string)=>(`${id}.${k}` in EN?`${id}.${k}`:`rooms.${k}`) as Key;
