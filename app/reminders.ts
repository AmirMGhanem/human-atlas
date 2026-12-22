import {Capacitor} from '@capacitor/core';
import {LocalNotifications} from '@capacitor/local-notifications';
import {useAtlas} from './store';
import {useStudy} from './study/sets';
import {today} from './study/leitner';
import {DAILY_COUNT, dailyNumber} from './study/game';
import {streakOf} from './study/streak';
import {translate} from './i18n';
import {startDaily} from './ui/gameStart';

// The daily challenge reminder: local notifications the phone schedules itself (no server, nothing leaves the device).
// Two weeks are scheduled ahead and rebuilt whenever something changes (launch, coming back to the app, finishing the
// daily, the time or the language), so the text always has the right challenge number, streak and language. Today's
// reminder is left out once today's daily is done.

const DAYS_AHEAD=14;
const BASE_ID=7100;
const IDS=Array.from({length:DAYS_AHEAD+1},(_,i)=>({id:BASE_ID+i}));
export const DEFAULT_REMINDER_TIME='19:00';

const native=()=>Capacitor.isNativePlatform();

/** "HH:MM" → [hours, minutes], falling back to the default for anything malformed. */
export function parseTime(s:string):[number,number]{
 const m=/^(\d{1,2}):(\d{2})$/.exec(s);
 const h=m?Number(m[1]):NaN,min=m?Number(m[2]):NaN;
 return h>=0&&h<24&&min>=0&&min<60?[h,min]:parseTime(DEFAULT_REMINDER_TIME);
}

/** The days (local day numbers) and moments to remind on, given now, the time and whether today's daily is done. */
export function reminderPlan(now:Date,time:string,doneToday:boolean):{day:number;at:Date}[]{
 const [h,m]=parseTime(time);
 const out:{day:number;at:Date}[]=[];
 for(let k=0;k<=DAYS_AHEAD;k++){
  const at=new Date(now.getFullYear(),now.getMonth(),now.getDate()+k,h,m,0,0);
  if(at.getTime()<=now.getTime()+30_000)continue;
  if(k===0&&doneToday)continue;
  out.push({day:today(at),at});
  if(out.length>=DAYS_AHEAD)break;
 }
 return out;
}

let pending:Promise<void>=Promise.resolve();
/** Rebuilds the schedule from the current state. Safe to call often: calls run one after another. */
export function syncReminders(){
 pending=pending.then(doSync,doSync);
 return pending;
}
async function doSync(){
 if(!native())return;
 const {settings}=useAtlas.getState();
 const st=useStudy.getState();
 if(!st.hydrated)return;
 await LocalNotifications.cancel({notifications:IDS}).catch(()=>{});
 if(!settings.reminder)return;
 if((await LocalNotifications.checkPermissions()).display!=='granted')return;
 const day=today(),lang=settings.language;
 const doneToday=!!st.daily&&st.daily.day===day&&st.daily.answers.length>=DAILY_COUNT;
 // The streak a reminder can promise: today's (if already active) carries into tomorrow.
 const plan=reminderPlan(new Date(),settings.reminderTime,doneToday);
 await LocalNotifications.schedule({notifications:plan.map((p,i)=>{
  const streak=streakOf(st.activity,p.day-1);
  return {
   id:BASE_ID+i,
   title:translate(lang,'remind.title',{n:dailyNumber(p.day)}),
   body:streak>1?translate(lang,'remind.streak',{n:streak}):translate(lang,'remind.body'),
   schedule:{at:p.at,allowWhileIdle:true},
   extra:{kind:'daily'},
  };
 })}).catch(()=>{});
}

/** Asks iOS for permission (once; afterwards iOS answers from Settings) and turns the reminder on if allowed. */
export async function enableReminders():Promise<boolean>{
 const set=useAtlas.getState().setSetting;
 set('reminderAsked',true);
 if(!native())return false;
 let p=await LocalNotifications.checkPermissions().catch(()=>null);
 if(p&&p.display!=='granted'&&p.display!=='denied')p=await LocalNotifications.requestPermissions().catch(()=>null);
 const ok=p?.display==='granted';
 set('reminder',ok);
 await syncReminders();
 return ok;
}

/** Whether iOS currently allows notifications (false when denied in Settings, or off the device). */
export async function remindersAllowed():Promise<boolean>{
 if(!native())return false;
 return (await LocalNotifications.checkPermissions().catch(()=>null))?.display==='granted';
}

/** Keeps the schedule current and opens today's challenge when a reminder is tapped. Call once at startup. */
let inited=false;
export function initReminders(){
 if(!native()||inited)return;
 inited=true;
 let lastLang=useAtlas.getState().settings.language,lastOn=useAtlas.getState().settings.reminder,lastTime=useAtlas.getState().settings.reminderTime;
 useAtlas.subscribe(s=>{
  const {language,reminder,reminderTime}=s.settings;
  if(language!==lastLang||reminder!==lastOn||reminderTime!==lastTime){lastLang=language;lastOn=reminder;lastTime=reminderTime;void syncReminders();}
 });
 let lastDone=-1,hydrated=useStudy.getState().hydrated;
 useStudy.subscribe(st=>{
  const done=st.daily&&st.daily.answers.length>=DAILY_COUNT?st.daily.day:-1;
  if(done!==lastDone||st.hydrated!==hydrated){lastDone=done;hydrated=st.hydrated;void syncReminders();}
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void syncReminders();});
 void LocalNotifications.addListener('localNotificationActionPerformed',e=>{
  if((e.notification.extra as {kind?:string}|undefined)?.kind!=='daily')return;
  // The app may still be loading the model: start the round once the game data is there.
  const go=()=>{const s=useAtlas.getState();if(s.study&&useStudy.getState().hydrated&&!s.game){s.openSheet(null);startDaily();return true;}return false;};
  if(go())return;
  const stop=useAtlas.subscribe(()=>{if(go())stop();});
  setTimeout(stop,60_000);
 });
 void syncReminders();
}
