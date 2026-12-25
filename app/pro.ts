import {create} from 'zustand';
import {Preferences} from '@capacitor/preferences';
import {shop, type BuyResult, type Holding, type Plan, type Shop, type Sub} from './shop';

// Body Explorer Pro: one entitlement, sold as a yearly subscription (with a free trial) or a monthly one. What it unlocks is
// decided in entitlements.ts, when it may be offered in offer.ts. If purchases can't be offered (no key in this build, the
// web version, offline before the first load) nothing is limited: nobody is blocked without a way to buy.
//
// In Israel Pro is a gift: everything is open and no price or offer is ever shown. The App Store account's country decides.

export type {BuyResult, Plan} from './shop';
const CACHE='body-explorer.pro',SUB='body-explorer.pro-sub',COUNTRY='body-explorer.store-country';

/** Where the offer was opened from, so it can speak about that. */
export type From='exam'|'map'|'plan'|'rooms'|'outfits'|'settings';

interface ProState {
 /** The user has Pro (from the store, or the last known answer while offline). */
 pro:boolean;
 /** Everything in Pro is free in this country. */
 gift:boolean;
 /** End of a running free trial (ms). */
 trialEnds:number|null;
 /** The subscription, as last known; also set while a failed payment has paused Pro. */
 sub:Sub|null;
 /** Purchases can be made in this build and the plans have loaded. */
 available:boolean;
 /** Still finding out (first load). */
 loading:boolean;
 plans:Plan[];
 busy:'buy'|'restore'|null;
 /** The Pro screen is open. */
 showing:From|null;
}
export const usePro=create<ProState>()(()=>({pro:false,gift:false,trialEnds:null,sub:null,available:false,loading:true,plans:[],busy:null,showing:null}));

/** ISR on current iOS, IL from older store answers. */
export const isGift=(country:string|null)=>country==='ISR'||country==='IL';

const listeners=new Set<(h:Holding)=>void>();
/** Told whenever the store reports what this person has (used for the trial reminder). */
export const onHolding=(f:(h:Holding)=>void)=>{listeners.add(f);return ()=>{listeners.delete(f);};};
function apply(h:Holding){
 usePro.setState({pro:h.pro,trialEnds:h.trialEnds,sub:h.sub});
 void Preferences.set({key:SUB,value:JSON.stringify(h.sub)});
 void Preferences.set({key:CACHE,value:h.pro?'1':'0'});
 for(const l of listeners)l(h);
}

let till:Shop|null=null,started=false,known:string|null=null;
/** Asks the App Store for the account's country; true when it changed. The last answer is kept for when it can't say. */
async function loadCountry():Promise<boolean>{
 const c=await till!.country().catch(()=>null),changed=!!c&&c!==known;
 if(changed){known=c;void Preferences.set({key:COUNTRY,value:c!});}
 const gift=isGift(known);usePro.setState(gift?{gift,plans:[],available:false,showing:null}:{gift});
 return changed;
}

function readSub(v:string|null):Sub|null{
 try{const s=JSON.parse(v??'null') as Sub|null;return s&&['trial','renews','ends','billing'].includes(s.state)?s:null;}catch{return null;}
}
let managing=false;
/** Apple's subscription page was opened: what changed there is read when the app comes back. */
export const manageOpened=()=>{managing=true;};

/** Connects to the store once at startup. */
export async function initPro(){
 if(started)return;started=true;
 const [cached,country,sub]=await Promise.all([CACHE,COUNTRY,SUB].map(key=>Preferences.get({key}).then(r=>r.value,()=>null)));
 known=country;usePro.setState({pro:cached==='1',gift:isGift(country),sub:readSub(sub)});
 till=shop();
 if(!till){usePro.setState({loading:false,gift:false,sub:null});return;}
 try{await till.open(apply);apply(await till.holding());}catch{/* offline: keep the cached answer */}
 await loadPlans();
 // The account can change while the app is in the background.
 document.addEventListener('visibilitychange',()=>{if(document.hidden)return;
  if(managing){managing=false;void till!.refresh().then(apply).catch(()=>{});}
  void loadCountry().then(changed=>{if(changed)return loadPlans();});});
}

/** Loads the country and then the plans (again, e.g. after coming back online). Prices come last and only once it is known
 *  that this isn't a gift country, so they can't be seen there even for a moment. */
export async function loadPlans(){
 if(!till){usePro.setState({loading:false});return;}
 usePro.setState({loading:true});
 await loadCountry();
 if(usePro.getState().gift){usePro.setState({loading:false});return;}
 try{
  const plans=await till.plans();
  // The store didn't name the country, but it charges in shekels.
  if(!known&&plans.some(p=>p.currency==='ILS')){usePro.setState({gift:true,plans:[],available:false,loading:false});return;}
  usePro.setState({plans,available:plans.length>0,loading:false});
 }catch{usePro.setState({available:false,loading:false});}
}

export async function buy(plan:Plan):Promise<BuyResult>{
 if(!till||usePro.getState().busy)return 'cancelled';
 usePro.setState({busy:'buy'});
 try{const r=await till.buy(plan.kind);if(r.holding)apply(r.holding);return r.result;}
 catch{return 'failed';}
 finally{usePro.setState({busy:null});}
}

/** Restores an earlier purchase on this Apple ID. Resolves to whether Pro is active afterwards, null when it failed. */
export async function restore():Promise<boolean|null>{
 if(!till)return null;
 usePro.setState({busy:'restore'});
 try{const h=await till.restore();apply(h);return h.pro;}
 catch{return null;}
 finally{usePro.setState({busy:null});}
}
