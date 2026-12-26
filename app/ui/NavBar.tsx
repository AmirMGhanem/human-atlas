import {BicepsFlexed, BookOpen, Check, Gamepad2, HeartPulse, PersonStanding, type LucideIcon} from 'lucide-react';
import {useAtlas} from '../store';
import {useStudy} from '../study/sets';
import {today} from '../study/leitner';
import {streakOf} from '../study/streak';
import {useT} from '../i18n';
import {dailyQueue} from '../play/start';
import {haptic} from './haptics';
import './game.css';

/** The app's five places, always at the bottom: the body, the organs to go inside, the arm to move, the game and studying.
 *  It steps aside while something is selected, in a room, and during the game and flashcards (page.tsx). */
export default function NavBar(){
 const t=useT();
 const {openStudy,openRoom,openPlay,setSetting}=useAtlas.getState();
 const sheet=useAtlas(s=>s.sheet),room=useAtlas(s=>s.room),play=useAtlas(s=>s.play),study=useAtlas(s=>s.study);
 const newFact=useAtlas(s=>!!s.facts?.length&&s.settings.factSeen!==today());
 const roomsSeen=useAtlas(s=>s.settings.roomsSeen),moveSeen=useAtlas(s=>s.settings.moveSeen);
 const daily=useStudy(s=>s.daily),streak=streakOf(useStudy(s=>s.activity),today());
 const day=today(),total=study?dailyQueue(day).length:0;
 const done=total>0&&daily?.day===day&&daily.answers.length>=total;
 const at=play?'play':room==='home'?'organs':room==='move'?'move':sheet==='study'?'study':'body';
 const item=(id:string,Icon:LucideIcon,label:string,go:()=>void,badge?:React.ReactNode)=>(
  <button type="button" className={`nv-btn is-${id}`} aria-current={at===id?'page':undefined} onClick={()=>{go();haptic.light();}}>
   <span className="nv-icon"><Icon size={23} strokeWidth={at===id?2.2:1.8} aria-hidden="true"/>{badge}</span>
   <span className="nv-label">{label}</span>
  </button>
 );
 return (
  <nav className="nv" aria-label={t('nav.label')}>
   {item('body',PersonStanding,t('nav.body'),()=>openRoom(null))}
   {item('organs',HeartPulse,t('nav.organs'),()=>openRoom('home'),!roomsSeen&&<span className="nv-new">{t('rooms.new')}</span>)}
   {item('move',BicepsFlexed,t('nav.move'),()=>openRoom('move'),roomsSeen&&!moveSeen&&<span className="nv-new">{t('rooms.new')}</span>)}
   {item('play',Gamepad2,t('nav.play'),()=>openPlay('home'),total===0?null:done?<span className="nv-ok"><Check size={11} strokeWidth={3.4} aria-hidden="true"/></span>:<span className="nv-dot" aria-hidden="true"/>)}
   {item('study',BookOpen,t('nav.study'),()=>{openStudy();setSetting('studySeen',true);},newFact?<span className="nv-dot" aria-hidden="true"/>:streak>0&&<span className="nv-count" role="img" aria-label={t('dock.streak',{n:streak})}>{streak}</span>)}
  </nav>
 );
}
