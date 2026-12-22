import {BookOpen, Check, Crosshair} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {today} from '../study/leitner';
import {dailyNumber, found} from '../study/game';
import {streakOf} from '../study/streak';
import {useT} from '../i18n';
import {dailyQueue, startDaily} from './gameStart';
import {haptic} from './haptics';
import './game.css';

/** The two ways into studying, on the main screen whenever nothing is selected: today's challenge and the study home.
 *  It steps aside for the info drawer, a set shown on the body, the game and flashcards (page.tsx). */
export default function Dock(){
 const t=useT();
 const openSheet=useAtlas(s=>s.openSheet);
 const study=useAtlas(s=>s.study);
 const studySeen=useAtlas(s=>s.settings.studySeen);
 const setSetting=useAtlas(s=>s.setSetting);
 const daily=useStudy(s=>s.daily);
 const activity=useStudy(s=>s.activity);
 const day=today();
 const answers=daily?.day===day?daily.answers:[];
 const total=study?dailyQueue(day).length:0;
 const done=total>0&&answers.length>=total;
 const streak=streakOf(activity,day);
 const hasDaily=total>0;
 return (
  <nav className="dk" aria-label={t('dock.label')}>
   {hasDaily&&(
    <button type="button" className={`dk-btn is-daily${done?' is-done':''}`} onClick={()=>{if(startDaily())haptic.medium();}}>
     {done?<Check size={20} aria-hidden="true"/>:<Crosshair size={20} aria-hidden="true"/>}
     <span className="dk-text">
      <span className="dk-title">{t('dock.daily')}</span>
      <span className="dk-sub">{done?t('game.score',{k:found(answers),n:total}):answers.length?t('home.dailyResume',{k:answers.length,n:total}):`#${dailyNumber(day)}`}</span>
     </span>
    </button>
   )}
   <button type="button" className="dk-btn" onClick={()=>{openSheet('study');if(!studySeen)setSetting('studySeen',true);haptic.light();}}>
    <BookOpen size={20} aria-hidden="true"/>
    <span className="dk-text">
     <span className="dk-title">{t('dock.study')}</span>
     {streak>0&&<span className="dk-sub">{t('dock.streak',{n:streak})}</span>}
    </span>
   </button>
  </nav>
 );
}
