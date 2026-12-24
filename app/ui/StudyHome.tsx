import {useMemo} from 'react';
import {ChevronRight, Crosshair, Flame, Layers3, Play} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {queue, today} from '../study/leitner';
import {dailyNumber, found, type Scene} from '../study/game';
import {setText, type ReadySet, type SetCategory} from '../study/data';
import {streakOf} from '../study/streak';
import {useLanguage, useT} from '../i18n';
import {dailyQueue, MIN_ROUND, playableOf, roundSize, sceneSize, startDaily, startPractice} from './gameStart';
import {haptic} from './haptics';
import './game.css';
import {toast} from './Toast';
import {entitled, practiceLeft} from '../entitlements';
import {usePro} from '../pro';
import './pro.css';
import HeartEntry from '../rooms/HeartEntry';

const SCENES:(Scene|'mixed')[]=['mixed','muscles','bones','organs','heart','arteries','veins','nerves','joints'];
export const CATEGORIES:SetCategory[]=['upper-limb','lower-limb','head-neck','trunk','organs','vessels-nerves'];

/** The top of the study sheet: streak and what's due, today's challenge, quick "Find it" rounds, then the sets. */
export function StudyToday(){
 const t=useT();
 const openSheet=useAtlas(s=>s.openSheet);
 const study=useAtlas(s=>s.study);
 const activity=useStudy(s=>s.activity);
 const daily=useStudy(s=>s.daily);
 const sets=useStudy(s=>s.sets);
 const index=useAtlas(s=>s.index);
 const day=today();
 const streak=streakOf(activity,day);
 const due=useMemo(()=>sets.reduce((n,s)=>n+queue(s.items.filter(i=>index?.concept(i.concept)),'due',day).length,0),[sets,index,day]);
 const todays=daily?.day===day?daily.answers:[];
 // Free rounds left today (null = unlimited); re-read when a round is played or Pro changes.
 useStudy(s=>s.practice);usePro(s=>s.pro||!s.available);
 const left=practiceLeft();
 const total=study?dailyQueue(day).length:0;
 const doneToday=total>0&&todays.length>=total;
 const playable=total>0;
 // Scenes with only a couple of visible structures (joints) would make a two-question round.
 const scenes=useMemo(()=>study?SCENES.filter(s=>s==='mixed'||sceneSize(s)>=MIN_ROUND+2):[],[study]);

 const play=()=>{if(startDaily()){openSheet(null);haptic.medium();}};
 const practice=(scene:Scene|'mixed')=>{
  const r=startPractice({kind:'random',scene:scene==='mixed'?undefined:scene});
  if(r===true){openSheet(null);haptic.medium();}
  else if(r===false)toast(t('game.unavailable'));
 };

 return (
  <>
   <div className="sh-stats">
    <div className={`sh-stat${streak?' is-on':''}`}>
     <Flame size={20} aria-hidden="true"/>
     <span className="sh-stat-n">{streak}</span>
     <span className="sh-stat-label">{t('home.streak',{n:streak})}</span>
    </div>
    <div className={`sh-stat${due?' is-due':''}`}>
     <Layers3 size={20} aria-hidden="true"/>
     <span className="sh-stat-n">{due}</span>
     <span className="sh-stat-label">{t('home.due',{n:due})}</span>
    </div>
   </div>

   {playable&&(
    <button type="button" className={`sh-daily${doneToday?' is-done':''}`} onClick={play}>
     <span className="sh-daily-icon" aria-hidden="true"><Crosshair size={26}/></span>
     <span className="sh-daily-text">
      <span className="sh-daily-title">{t('game.dailyN',{n:dailyNumber(day)})}</span>
      <span className="sh-daily-sub">{doneToday?t('home.dailyDone',{k:found(todays),n:total}):todays.length?t('home.dailyResume',{k:todays.length,n:total}):t('home.dailyBody')}</span>
     </span>
     <span className="sh-daily-cta">{doneToday?t('home.seeResults'):todays.length?t('home.resume'):<><Play size={16} aria-hidden="true"/>{t('home.play')}</>}</span>
    </button>
   )}

   <HeartEntry place="card"/>

   {study&&(
    <section className="st-section" aria-labelledby="sh-find">
     <h3 id="sh-find" className="st-h">{t('home.findIt')}</h3>
     <p className="sh-note">{t('home.findItBody')}</p>
     <div className="sh-chips">
      {scenes.map(s=><button key={s} type="button" className="sh-chip" onClick={()=>practice(s)}>{t(`scene.${s}`)}</button>)}
     </div>
     {left!==null&&(
      <p className="sh-left">
       <span>{t('pro.left',{n:left})}</span>
       <button type="button" onClick={()=>{openSheet('pro');haptic.light();}}>{t('pro.unlimited')}</button>
      </p>
     )}
    </section>
   )}
  </>
 );
}

/** Ready-made sets, grouped by body region. */
export function ReadySets({onOpen}:{onOpen:(id:string)=>void}){
 const t=useT();
 const lang=useLanguage();
 const study=useAtlas(s=>s.study);
 if(!study?.sets.length)return null;
 return (
  <section className="st-section" aria-labelledby="sh-ready">
   <h3 id="sh-ready" className="st-h">{t('ready.title')}</h3>
   <p className="sh-note">{t('ready.body')}</p>
   {CATEGORIES.map(cat=>{
    const list=study.sets.filter(s=>s.category===cat);if(!list.length)return null;
    return (
     <div key={cat} className="sh-cat">
      <h4 className="sh-cat-title">{t(`category.${cat}`)}</h4>
      <ul className="st-card sd-sets">
       {list.map(s=>(
        <li key={s.id}>
         <button type="button" className="st-link sd-set" onClick={()=>onOpen(s.id)}>
          <span className="sd-set-text">
           <span className="sd-set-name">{setText(s.name,lang)}</span>
           <span className="sd-set-meta">{t('study.items',{n:s.items.length})}</span>
          </span>
          <ChevronRight size={18} className="ico-flip" aria-hidden="true"/>
         </button>
        </li>
       ))}
      </ul>
     </div>
    );
   })}
  </section>
 );
}

/** One ready-made set: what's in it, and three ways to use it. */
export function ReadySetDetail({set,onAdded}:{set:ReadySet;onAdded:(id:string)=>void}){
 const t=useT();
 const lang=useLanguage();
 const index=useAtlas(s=>s.index);
 const openSheet=useAtlas(s=>s.openSheet);
 const startReview=useAtlas(s=>s.startReview);
 const showSet=useAtlas(s=>s.showSet);
 const names=useAtlas(s=>s.names?.lang===lang?s.names.map:null);
 const items=set.items.filter(id=>index?.concept(id));
 const pool=playableOf(items),playable=pool.length,canFind=roundSize(pool)>=MIN_ROUND;
 const name=setText(set.name,lang);
 // A ready-made set becomes the student's own (with progress) the first time they review or show it.
 const own=()=>{
  const st=useStudy.getState();
  // Matched by its structures rather than its name, which changes with the language.
  const existing=st.sets.find(s=>s.items.length===items.length&&s.items.every((it,k)=>it.concept===items[k]));
  return existing?.id??st.importSet({name,items:items.map(concept=>({concept,note:''}))});
 };
 const label=(id:string)=>{const c=index?.concept(id);return c?names?.get(c.id)??c.name:id;};
 return (
  <>
   <p className="sh-desc">{setText(set.description,lang)}</p>
   <div className="sd-actions">
    {canFind&&(
     <button type="button" className="sd-btn is-primary" onClick={()=>{if(startPractice({kind:'ready',id:set.id})===true){openSheet(null);haptic.medium();}}}>
      <Crosshair size={18} aria-hidden="true"/>{t('ready.find')}
     </button>
    )}
    <button type="button" className={`sd-btn${canFind?'':' is-primary'}`} onClick={()=>{if(!entitled('review'))return;const id=own();haptic.medium();startReview(id,queue(useStudy.getState().sets.find(s=>s.id===id)!.items,'all',today()).map(i=>i.concept));}}>
     <Layers3 size={18} aria-hidden="true"/>{t('ready.review')}
    </button>
   </div>
   <div className="sd-links">
    <button type="button" className="sd-textbtn" onClick={()=>{const id=own();showSet(id);openSheet(null);haptic.light();}}>{t('study.showOnBody')}</button>
    <button type="button" className="sd-textbtn" onClick={()=>{const id=own();haptic.light();toast(t('ready.added',{name}));onAdded(id);}}>{t('ready.add')}</button>
   </div>
   {playable<items.length&&canFind&&<p className="sh-note">{t('ready.deepNote',{n:items.length-playable})}</p>}
   <ol className="sh-items">
    {items.map(id=><li key={id}>{label(id)}</li>)}
   </ol>
  </>
 );
}
