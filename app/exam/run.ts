import {create} from 'zustand';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {today} from '../study/leitner';
import {nameOf, playableOf, world} from '../play/start';
import {examsLeft} from '../entitlements';
import {keyOf} from './knowledge';
import {makeExam, mark, pinnable, STATION_MS, type ExamResult, type Scope, type Station} from './practical';
import {useExam} from './store';

// The exam on screen. It isn't saved while it runs: an exam that was left is neither marked nor counted.

export interface Run {
 id:number;scope:Scope;stations:Station[];
 /** Chosen answer per station, null = not answered. */
 picked:(string|null)[];
 at:number;
 /** Wall clock: an exam goes on while the phone is locked. */
 started:number;endsAt:number;
 /** run = answering · done = the result · look = a station again, with its answer. */
 phase:'run'|'done'|'look';
 result:ExamResult|null;
}
export const useRun=create<{run:Run|null}>()(()=>({run:null}));
const change=(f:(r:Run)=>Partial<Run>)=>useRun.setState(s=>s.run?{run:{...s.run,...f(s.run)}}:s);

/** Areas an exam is marked by: the ready-made sets. */
export const examAreas=()=>useAtlas.getState().study?.sets??[];
export function examPool(scope:Scope){
 const study=useAtlas.getState().study;if(!study)return [];
 if(scope.startsWith('cat:'))return playableOf([...new Set(study.sets.filter(s=>s.category===scope.slice(4)).flatMap(s=>s.items))]);
 if(scope.startsWith('set:'))return playableOf(useStudy.getState().sets.find(s=>s.id===scope.slice(4))?.items.map(i=>i.concept)??[]);
 return study.pool;
}
/** How many stations a scope can fill. */
export const examSize=(scope:Scope)=>pinnable(examPool(scope),world()).length;

let ids=0;
/** Starts an exam. False when this month's free one is used or there is nothing to ask. */
export function startExam(scope:Scope,n:number,now=Date.now()):boolean{
 const study=useAtlas.getState().study;if(!study||!useExam.getState().hydrated||examsLeft()===0)return false;
 const stations=makeExam(examPool(scope),examAreas(),n,world(),Math.random,study.pool);if(!stations.length)return false;
 useRun.setState({run:{id:++ids,scope,stations,picked:stations.map(()=>null),at:0,started:now,endsAt:now+stations.length*STATION_MS,phase:'run',result:null}});
 useAtlas.setState({sheet:null,play:null,room:null,selection:null,showingSet:null,adding:null});
 return true;
}
export const pickAnswer=(id:string)=>change(r=>r.phase==='run'?{picked:r.picked.map((p,i)=>i===r.at?id:p)}:{});
export const goTo=(at:number)=>change(r=>({at:Math.max(0,Math.min(r.stations.length-1,at))}));
/** Hands the exam in: it is marked, saved, and counts as this month's. */
export function handIn(now=Date.now()){
 const r=useRun.getState().run;if(!r||r.phase!=='run')return;
 const result=mark(r.stations,r.picked,examAreas(),now,Math.min(now,r.endsAt)-r.started,r.scope),st=useExam.getState();
 st.handIn(result);
 st.learn(r.stations.map((s,i)=>({key:keyOf(nameOf(s.id)),o:r.picked[i]===s.id?'1':'0'})));
 useStudy.getState().markActive(today());
 change(()=>({phase:'done',result}));
}
/** Shows a station again with its answer, from the result. */
export const lookAt=(at:number)=>change(r=>r.result?{phase:'look',at}:{});
export const backToResult=()=>change(r=>r.result?{phase:'done'}:{});
export function closeExam(){
 if(!useRun.getState().run)return;useRun.setState({run:null});
 useAtlas.getState().resetView();useAtlas.getState().openStudy({kind:'exam'});
}
