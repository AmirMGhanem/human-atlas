import {Capacitor} from '@capacitor/core';
import {LocalNotifications} from '@capacitor/local-notifications';
import {useAtlas} from './store';
import {useStudy} from './study/sets';
import {today} from './study/leitner';
import {DAILY_COUNT, dailyNumber} from './study/game';
import {streakOf} from './study/streak';
import {translate} from './i18n';
import {localeOf} from './languages';
import {openTarget} from './open';
import {factOf, loadFacts, opening, type Fact} from './study/texts';
import {onHolding, usePro} from './pro';
import {openPro} from './offer';
import {useExam} from './exam/store';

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
export function parseTime(s:string,fallback=DEFAULT_REMINDER_TIME):[number,number]{
 const m=/^(\d{1,2}):(\d{2})$/.exec(s);
 const h=m?Number(m[1]):NaN,min=m?Number(m[2]):NaN;
 return h>=0&&h<24&&min>=0&&min<60?[h,min]:parseTime(fallback);
}

/** The days (local day numbers) and moments to remind on, given now, the time and whether today's daily is done. */
export function reminderPlan(now:Date,time:string,doneToday:boolean,fallback=DEFAULT_REMINDER_TIME):{day:number;at:Date}[]{
 const [h,m]=parseTime(time,fallback);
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

// ---------- the day's fact ----------
// Its own notifications (7300-7314), switch and time, beside the challenge reminder and independent of it.
export const FACT_ID=7300,DEFAULT_FACT_TIME='09:00';
const FACT_IDS=IDS.map((_,i)=>({id:FACT_ID+i}));

/** The notifications to schedule: each day's own fact, without today's once it has been read. */
export function factPlan(facts:readonly Fact[],now:Date,time:string,seen:number){
 return reminderPlan(now,time,seen===today(now),DEFAULT_FACT_TIME).flatMap((p,i)=>{
  const f=factOf(facts,p.day);
  return f?[{id:FACT_ID+i,title:f.title.text,body:opening(f.text.text),schedule:{at:p.at,allowWhileIdle:true},extra:{kind:'fact',day:p.day}}]:[];
 });
}
export function syncFacts(){
 pending=pending.then(doSyncFacts,doSyncFacts);
 return pending;
}
async function doSyncFacts(){
 if(!native())return;
 const {settings:s}=useAtlas.getState();
 const facts=s.factReminder?await loadFacts(s.body,s.language).catch(()=>null):[];
 // Couldn't be read just now: what is scheduled stays.
 if(!facts)return;
 await LocalNotifications.cancel({notifications:FACT_IDS}).catch(()=>{});
 if(!facts.length||!await remindersAllowed())return;
 await LocalNotifications.schedule({notifications:factPlan(facts,new Date(),s.factTime,s.factSeen)}).catch(()=>{});
}
/** Asks iOS for permission if needed, then turns the daily fact on. False when notifications are off. */
export async function enableFacts():Promise<boolean>{
 const set=useAtlas.getState().setSetting;
 set('factAsked',true);
 const ok=await allow();
 set('factReminder',ok);
 await syncFacts();
 return ok;
}

// ---------- before a free trial ends ----------
const TRIAL_ID=7200,TRIAL_LEAD=2;
/** Ten in the morning two days before the trial ends, or null when that has passed. Apple charges in the last 24 hours, so
 *  this leaves time to decide. */
export function trialReminderAt(ends:number,now=Date.now()):Date|null{
 const e=new Date(ends),at=new Date(e.getFullYear(),e.getMonth(),e.getDate()-TRIAL_LEAD,10,0,0);
 return at.getTime()>now+60_000?at:null;
}
/** Schedules the reminder while a trial runs and the student asked for it; takes it away otherwise. */
export async function syncTrialReminder(){
 if(!native())return;
 // The store can answer before the student's choice has been read.
 if(!useExam.getState().hydrated){const off=useExam.subscribe(s=>{if(s.hydrated){off();void syncTrialReminder();}});return;}
 await LocalNotifications.cancel({notifications:[{id:TRIAL_ID}]}).catch(()=>{});
 const ends=usePro.getState().trialEnds,at=ends?trialReminderAt(ends):null;
 if(!at||!useExam.getState().trialReminder||!await remindersAllowed())return;
 const lang=useAtlas.getState().settings.language,date=new Intl.DateTimeFormat(localeOf(lang),{day:'numeric',month:'long',numberingSystem:'latn'} as Intl.DateTimeFormatOptions).format(ends!);
 await LocalNotifications.schedule({notifications:[{id:TRIAL_ID,title:translate(lang,'pro.remindTitle'),body:translate(lang,'pro.remindBody',{date}),schedule:{at,allowWhileIdle:true},extra:{kind:'trial'}}]}).catch(()=>{});
}
/** Asks iOS for permission if needed, then sets the reminder. False when notifications are off. */
export async function remindTrial():Promise<boolean>{
 const ok=await allow();useExam.getState().set({trialReminder:ok});await syncTrialReminder();return ok;
}

async function allow():Promise<boolean>{
 if(!native())return false;
 let p=await LocalNotifications.checkPermissions().catch(()=>null);
 if(p&&p.display!=='granted'&&p.display!=='denied')p=await LocalNotifications.requestPermissions().catch(()=>null);
 return p?.display==='granted';
}

/** Asks iOS for permission (once; afterwards iOS answers from Settings) and turns the reminder on if allowed. */
export async function enableReminders():Promise<boolean>{
 const set=useAtlas.getState().setSetting;
 set('reminderAsked',true);
 const ok=await allow();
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
  if(language!==lastLang)void syncTrialReminder();
  if(language!==lastLang||reminder!==lastOn||reminderTime!==lastTime){lastLang=language;lastOn=reminder;lastTime=reminderTime;void syncReminders();}
 });
 const factKey=()=>{const s=useAtlas.getState().settings;return [s.language,s.factReminder,s.factTime,s.factSeen].join();};
 let lastFacts=factKey();
 useAtlas.subscribe(()=>{const k=factKey();if(k!==lastFacts){lastFacts=k;void syncFacts();}});
 let lastDone=-1,hydrated=useStudy.getState().hydrated;
 useStudy.subscribe(st=>{
  const done=st.daily&&st.daily.answers.length>=DAILY_COUNT?st.daily.day:-1;
  if(done!==lastDone||st.hydrated!==hydrated){lastDone=done;hydrated=st.hydrated;void syncReminders();}
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){void syncReminders();void syncFacts();}});
 void LocalNotifications.addListener('localNotificationActionPerformed',e=>{
  const {kind,day}=(e.notification.extra??{}) as {kind?:string;day?:number};
  if(kind==='daily')openTarget('daily');else if(kind==='fact')openTarget(day?`fact:${day}`:'fact');else if(kind==='trial')openPro('settings');
 });
 onHolding(()=>void syncTrialReminder());
 void syncReminders();void syncFacts();
}
