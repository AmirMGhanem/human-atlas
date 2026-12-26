import type {Key} from '../i18n';
import type {Role} from './kinematics';
import type {Layer, Motion, Move} from './scene';

// What the panel says for what the arm is doing, and the quiz. Every claim is in OpenStax Anatomy & Physiology 2e:
// movers of the forearm 11.5 · radius over ulna 9.5 and 9.6 · letting a weight down slowly 10.4 · more blood to working
// muscles, and the heat they make 20.4 · or in the app's own muscle cards.

export type Spot='straight'|'bent'|'lowering'|'front'|'half'|'back';
export function spotOf(move:Move,at:number,lowering:boolean):Spot{
 if(move==='bend')return lowering?'lowering':at<.14?'straight':'bent';
 return at<.22?'front':at>.78?'back':'half';
}
export const SPOTS:Record<Move,readonly Spot[]>={bend:['straight','bent','lowering'],turn:['front','half','back']};
/** Texts a layer can show during a movement, in order; the panel keeps room for the longest. */
export const SAY:Record<Move,Record<Layer,readonly string[]>>={
 bend:{muscles:['straight','bent','lowering'],bones:['all'],blood:['all'],warmth:['all']},
 turn:{muscles:['front','half','back'],bones:['front','half','back'],blood:['all'],warmth:['all']},
};
export function sayAt(move:Move,layer:Layer,at:number,lowering:boolean):string{
 const list=SAY[move][layer];if(list.length===1)return 'all';
 return spotOf(move,at,lowering);
}
export const sayKey=(move:Move,layer:Layer,id:string)=>`move.say.${move}.${layer}.${id}` as Key;

export interface Question {motion:Motion;/** Any of these is right. */answers:readonly Role[];/** They help a little: neither right nor wrong. */close:readonly Role[];options:readonly Role[]}
export const QUIZ:readonly Question[]=[
 {motion:'bend',answers:['biceps','brachialis','brachioradialis'],close:['pronatorTeres'],options:['triceps','biceps','pronatorQuadratus','anconeus']},
 {motion:'push',answers:['triceps','anconeus'],close:[],options:['biceps','supinator','triceps','brachialis']},
 {motion:'back',answers:['pronatorTeres','pronatorQuadratus'],close:['brachioradialis'],options:['pronatorTeres','triceps','supinator','brachialis']},
 {motion:'front',answers:['supinator','biceps'],close:['brachioradialis'],options:['brachialis','triceps','pronatorQuadratus','supinator']},
 {motion:'lower',answers:['biceps','brachialis','brachioradialis'],close:['pronatorTeres'],options:['triceps','supinator','brachialis','pronatorQuadratus']},
];
export type Verdict='right'|'close'|'wrong';
export const judge=(q:Question,role:Role):Verdict=>q.answers.includes(role)?'right':q.close.includes(role)?'close':'wrong';

export interface QuizState {at:number;wrong:Role[];last:{role:Role;verdict:Verdict}|null;score:number;done:boolean;nudge:number}
export const NEW_QUIZ:QuizState={at:0,wrong:[],last:null,score:0,done:false,nudge:0};
/** One answer. The point is for getting it right without a wrong try before. */
export function answer(s:QuizState,role:Role):QuizState{
 if(s.done||s.last?.verdict==='right')return s;
 const verdict=judge(QUIZ[s.at],role);
 return {...s,last:{role,verdict},nudge:s.nudge+1,wrong:verdict==='wrong'&&!s.wrong.includes(role)?[...s.wrong,role]:s.wrong,score:s.score+(verdict==='right'&&!s.wrong.length?1:0)};
}
export const next=(s:QuizState):QuizState=>s.at+1<QUIZ.length?{...s,at:s.at+1,wrong:[],last:null}:{...s,done:true};
