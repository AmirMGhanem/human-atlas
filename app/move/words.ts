import type {Key} from '../i18n';
import type {Motion} from './scene';
import {moveOf, type GroupId, type Layer, type MoveId} from './moves';

// What the panel says for what the body is doing, and the quiz. Every claim is in OpenStax Anatomy & Physiology 2e:
// movers 11.3 (head, neck, back), 11.5 (arm), 11.6 (leg) · joints 9.4 to 9.6 (radius over ulna, the first neck bone around
// the peg of the second, the kneecap in its groove, the shoulder blade turning with the arm) · breathing 22.3 · letting
// something down slowly 10.4 · more blood to working muscles, and the heat they make 20.4 · or in the app's own muscle cards.

export type Spot='straight'|'bent'|'lowering'|'front'|'half'|'back'|'name';
/** The heading over the slider; most movements simply keep their name there. */
export function spotOf(move:MoveId,at:number,lowering:boolean):Spot{
 if(lowering)return 'lowering';
 if(move==='bend')return at<.14?'straight':'bent';
 if(move==='turn')return at<.22?'front':at>.78?'back':'half';
 return 'name';
}
export const spotsOf=(move:MoveId):readonly Spot[]=>move==='bend'?['straight','bent','lowering']:move==='turn'?['front','half','back']:moveOf(move).lower?['name','lowering']:['name'];
export const spotKey=(move:MoveId,s:Spot)=>(s==='name'?`move.name.${move}`:`move.at.${s}`) as Key;

/** Goes from one side to the other, with nothing pulled in between. */
const between=(move:MoveId)=>moveOf(move).split===.5;
/** Texts a layer can show during a movement, in order; the panel keeps room for the longest. */
export function saysOf(move:MoveId,layer:Layer):readonly string[]{
 if(move==='turn')return layer==='muscles'||layer==='bones'?['front','half','back']:['all'];
 if(layer!=='muscles')return ['all'];
 if(move==='bend')return ['straight','bent','lowering'];
 return moveOf(move).lower?['a','b','lowering']:between(move)?['a','middle','b']:['a','b'];
}
export function sayAt(move:MoveId,layer:Layer,at:number,lowering:boolean):string{
 const list=saysOf(move,layer);if(list.length===1)return 'all';
 if(move==='bend'||move==='turn')return spotOf(move,at,lowering);
 if(between(move)&&Math.abs(at-.5)<.13)return 'middle';
 return lowering&&list.includes('lowering')?'lowering':at<moveOf(move).split?'a':'b';
}
/** Blood and warmth say the same everywhere but at the elbow and the forearm. */
export const sayKey=(move:MoveId,layer:Layer,id:string)=>(move!=='bend'&&move!=='turn'&&(layer==='blood'||layer==='warmth')?`move.say.any.${layer}`:id==='middle'?'move.say.any.middle':`move.say.${move}.${layer}.${id}`) as Key;

export interface Question {id:string;group:GroupId;motion:Motion;/** Any of these is right. */answers:readonly string[];/** They help a little: neither right nor wrong. */close:readonly string[];options:readonly string[]}
const q=(id:string,group:GroupId,move:MoveId,from:number,to:number,s:number,answers:string[],close:string[],options:string[],weight=false):Question=>({id,group,motion:{move,from,to,s,weight},answers,close,options});
export const QUIZ:readonly Question[]=[
 q('bend','arm','bend',.03,.8,1.7,['biceps','brachialis','brachioradialis'],['pronatorTeres'],['triceps','biceps','pronatorQuadratus','anconeus']),
 q('push','arm','bend',.85,.02,1.3,['triceps','anconeus'],[],['biceps','supinator','triceps','brachialis']),
 q('back','arm','turn',0,1,1.8,['pronatorTeres','pronatorQuadratus'],['brachioradialis'],['pronatorTeres','triceps','supinator','brachialis']),
 q('front','arm','turn',1,0,1.8,['supinator','biceps'],['brachioradialis'],['brachialis','triceps','pronatorQuadratus','supinator']),
 q('lower','arm','bend',.8,.1,4.2,['biceps','brachialis','brachioradialis'],['pronatorTeres'],['triceps','supinator','brachialis','pronatorQuadratus'],true),
 q('shoulder','arm','shoulder',0,.8,1.9,['deltoid','supraspinatus'],['trapezius','serratusAnterior'],['teresMajor','deltoid','coracobrachialis','subscapularis']),
 q('wrist','arm','wrist',.45,1,1.5,['wristFlexors'],['fingerFlexors','thumbFlexor'],['wristExtensors','fingerExtensors','wristFlexors','thumbExtensor']),
 q('fist','arm','fist',.1,1,1.6,['fingerFlexors'],['thumbFlexor','small'],['fingerExtensors','fingerFlexors','wristExtensors','thumbExtensor']),
 q('hipLift','leg','hip',.12,1,1.8,['iliopsoas','rectusFemoris'],[],['gluteusMaximus','hamstrings','iliopsoas','soleus']),
 q('hipBack','leg','hip',.9,0,1.6,['gluteusMaximus','hamstrings'],[],['gluteusMaximus','iliopsoas','vastus','tibialisAnterior']),
 q('kneeBend','leg','knee',0,.85,1.7,['hamstrings','shortBiceps'],['gastrocnemius'],['vastus','tibialisAnterior','gluteusMaximus','hamstrings']),
 q('kick','leg','knee',.8,0,1.2,['vastus','rectusFemoris'],[],['hamstrings','vastus','gastrocnemius','iliopsoas']),
 q('toesUp','leg','ankle',.3,1,1.4,['tibialisAnterior','toeExtensors'],[],['soleus','vastus','tibialisAnterior','hamstrings']),
 q('toesDown','leg','ankle',.75,0,1.4,['gastrocnemius','soleus'],[],['gastrocnemius','tibialisAnterior','toeExtensors','rectusFemoris']),
 q('eyeUp','trunk','gazeUp',.4,1,1.3,['supR'],['obiR'],['infR','latR','supR','medR']),
 q('eyeOut','trunk','gazeSide',.55,0,1.3,['latR'],['obsR','obiR'],['medR','latR','supR','infR']),
 q('headLeft','trunk','headTurn',.5,1,1.6,['scmR','spleniusL'],[],['scmL','spleniusR','scmR','semispinalis']),
];
export const ROUND=5;
/** The questions of one round: a part of the body, or a mix in which every part has its turn. */
export function pick(group:GroupId|null,random:()=>number=Math.random):readonly number[]{
 const shuffled=(l:number[])=>l.map(i=>({i,k:random()})).sort((a,b)=>a.k-b.k).map(x=>x.i),of=(g:GroupId)=>shuffled(QUIZ.flatMap((x,i)=>x.group===g?[i]:[]));
 // Questions on the same movement stay together, so the model isn't changed more often than needed.
 const tidy=(l:number[])=>{const seen:string[]=[];for(const i of l){const r=moveOf(QUIZ[i].motion.move).region;if(!seen.includes(r))seen.push(r);}return seen.flatMap(r=>l.filter(i=>moveOf(QUIZ[i].motion.move).region===r));};
 return tidy(group?of(group).slice(0,ROUND):shuffled([...of('arm').slice(0,2),...of('leg').slice(0,2),...of('trunk').slice(0,1)]));
}
export type Verdict='right'|'close'|'wrong';
export const judge=(q:Question,role:string):Verdict=>q.answers.includes(role)?'right':q.close.includes(role)?'close':'wrong';
/** Muscles that can be tapped as an answer. */
export const asked=(q:Question)=>[...new Set([...q.options,...q.answers,...q.close])];

export interface QuizState {round:readonly number[];at:number;wrong:string[];last:{role:string;verdict:Verdict}|null;score:number;done:boolean;nudge:number}
export const newQuiz=(round:readonly number[]):QuizState=>({round,at:0,wrong:[],last:null,score:0,done:false,nudge:0});
export const questionOf=(s:QuizState)=>QUIZ[s.round[s.at]];
/** One answer. The point is for getting it right without a wrong try before. */
export function answer(s:QuizState,role:string):QuizState{
 if(s.done||s.last?.verdict==='right')return s;
 const verdict=judge(questionOf(s),role);
 return {...s,last:{role,verdict},nudge:s.nudge+1,wrong:verdict==='wrong'&&!s.wrong.includes(role)?[...s.wrong,role]:s.wrong,score:s.score+(verdict==='right'&&!s.wrong.length?1:0)};
}
export const next=(s:QuizState):QuizState=>s.at+1<s.round.length?{...s,at:s.at+1,wrong:[],last:null}:{...s,done:true};
