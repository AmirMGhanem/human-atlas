import {create} from 'zustand';
import {Capacitor} from '@capacitor/core';
import {Preferences} from '@capacitor/preferences';
import {Purchases, PURCHASES_ERROR_CODE, type CustomerInfo, type PurchasesPackage} from '@revenuecat/purchases-capacitor';

// Body Explorer Pro, through RevenueCat (which talks to StoreKit and keeps the receipt). One entitlement, "pro", sold as a
// monthly or a yearly subscription (the yearly one with a free trial, set up in App Store Connect).
// Pro unlocks unlimited "Find it" practice; everything else stays free. If purchases can't be offered (no key in this
// build, the web version, offline before the first load) nothing is limited: nobody is blocked without a way to buy.

export const ENTITLEMENT='pro';
const KEY=(import.meta.env.VITE_RC_IOS_KEY as string|undefined)??'';
const CACHE='body-explorer.pro';

export interface Plan {
 kind:'annual'|'monthly';
 /** Price per period as the App Store formats it ("$9.99", "9,99 €"). */
 price:string;
 /** The yearly price spread per month, for comparison. */
 perMonth:string|null;
 /** Free-trial length in days, when the plan has one and this Apple ID can still use it. */
 trialDays:number|null;
 pkg:PurchasesPackage;
}

interface ProState {
 /** The user has Pro (from RevenueCat, or the last known answer while offline). */
 pro:boolean;
 /** Purchases can be made in this build and the plans have loaded. */
 available:boolean;
 /** Still finding out (first load). */
 loading:boolean;
 plans:Plan[];
 busy:'buy'|'restore'|null;
}

export const usePro=create<ProState>()(()=>({pro:false,available:false,loading:true,plans:[],busy:null}));

const hasPro=(info:CustomerInfo|null|undefined)=>!!info?.entitlements.active[ENTITLEMENT];
function apply(info:CustomerInfo){
 const pro=hasPro(info);
 usePro.setState({pro});
 void Preferences.set({key:CACHE,value:pro?'1':'0'});
}

const DAYS:Record<string,number>={DAY:1,WEEK:7,MONTH:30,YEAR:365};
function planOf(kind:Plan['kind'],pkg:PurchasesPackage|null):Plan|null{
 if(!pkg)return null;
 const p=pkg.product,intro=p.introPrice;
 const trialDays=intro&&intro.price===0?intro.periodNumberOfUnits*(DAYS[intro.periodUnit]??0)*Math.max(1,intro.cycles):null;
 let perMonth:string|null=null;
 if(kind==='annual'){
  try{perMonth=new Intl.NumberFormat(undefined,{style:'currency',currency:p.currencyCode}).format(Math.floor(p.price/12*100)/100);}catch{perMonth=null;}
 }
 return {kind,price:p.priceString,perMonth,trialDays:trialDays||null,pkg};
}

let started=false;
/** Connects to RevenueCat once at startup. */
export async function initPro(){
 if(started)return;started=true;
 const cached=await Preferences.get({key:CACHE}).catch(()=>null);
 if(cached?.value==='1')usePro.setState({pro:true});
 if(!Capacitor.isNativePlatform()||!KEY){usePro.setState({loading:false});return;}
 try{
  await Purchases.configure({apiKey:KEY});
  await Purchases.addCustomerInfoUpdateListener(apply);
  apply((await Purchases.getCustomerInfo()).customerInfo);
 }catch{/* offline: keep the cached answer */}
 await loadPlans();
}

/** Loads the plans (again, e.g. after coming back online). */
export async function loadPlans(){
 if(!Capacitor.isNativePlatform()||!KEY){usePro.setState({loading:false});return;}
 usePro.setState({loading:true});
 try{
  const current=(await Purchases.getOfferings()).current;
  const plans=[planOf('annual',current?.annual??null),planOf('monthly',current?.monthly??null)].filter((p):p is Plan=>!!p);
  usePro.setState({plans,available:plans.length>0,loading:false});
 }catch{usePro.setState({available:false,loading:false});}
}

export type BuyResult='done'|'cancelled'|'failed';
export async function buy(plan:Plan):Promise<BuyResult>{
 if(usePro.getState().busy)return 'cancelled';
 usePro.setState({busy:'buy'});
 try{
  const r=await Purchases.purchasePackage({aPackage:plan.pkg});
  apply(r.customerInfo);
  return hasPro(r.customerInfo)?'done':'failed';
 }catch(e){
  const err=e as {code?:string;userCancelled?:boolean|null};
  return err?.userCancelled||err?.code===PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR?'cancelled':'failed';
 }finally{usePro.setState({busy:null});}
}

/** Restores an earlier purchase on this Apple ID. Resolves to whether Pro is active afterwards. */
export async function restore():Promise<boolean|null>{
 if(!Capacitor.isNativePlatform()||!KEY)return null;
 usePro.setState({busy:'restore'});
 try{const r=await Purchases.restorePurchases();apply(r.customerInfo);return hasPro(r.customerInfo);}
 catch{return null;}
 finally{usePro.setState({busy:null});}
}

export const MANAGE_URL='https://apps.apple.com/account/subscriptions';
export const TERMS_URL='https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
export const PRIVACY_URL='https://github.com/AmirMGhanem/human-atlas/blob/main/app-store/privacy-policy.md';
