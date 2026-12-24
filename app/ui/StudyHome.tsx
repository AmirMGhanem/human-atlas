import {useMemo} from 'react';
import {ChevronRight, Flame, Gamepad2, Layers3} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {queue, today} from '../study/leitner';
import {setText, type ReadySet, type SetCategory} from '../study/data';
import {streakOf} from '../study/streak';
import {useLanguage, useT} from '../i18n';
import {MIN_ROUND, playableOf, roundSize} from '../play/start';
import {haptic} from './haptics';
import './game.css';
import {toast} from './Toast';
import {entitled} from '../entitlements';
import RoomsEntry from '../rooms/RoomsEntry';

export const CATEGORIES:SetCategory[]=['upper-limb','lower-limb','head-neck','trunk','organs','vessels-nerves'];

/** The top of the study sheet: the streak and what's due, then a door to the organ rooms. */
export function StudyToday(){
 const t=useT();
 const activity=useStudy(s=>s.activity),sets=useStudy(s=>s.sets),index=useAtlas(s=>s.index);
 const day=today(),streak=streakOf(activity,day);
 const due=useMemo(()=>sets.reduce((n,s)=>n+queue(s.items.filter(i=>index?.concept(i.concept)),'due',day).length,0),[sets,index,day]);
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
   <RoomsEntry place="card"/>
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
 const openSheet=useAtlas(s=>s.openSheet),openPlay=useAtlas(s=>s.openPlay);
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
     <button type="button" className="sd-btn is-primary" onClick={()=>{openPlay({setup:'find',set:{kind:'ready',id:set.id}});haptic.medium();}}>
      <Gamepad2 size={18} aria-hidden="true"/>{t('ready.find')}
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
