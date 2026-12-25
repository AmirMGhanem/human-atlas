import {Capacitor} from '@capacitor/core';
import {Purchases, PURCHASES_ERROR_CODE, type CustomerInfo, type PurchasesPackage} from '@revenuecat/purchases-capacitor';

// The till: RevenueCat on the iPhone (it talks to StoreKit and keeps the receipt), or a stand-in the browser tests set as
// window.__purchases before the app starts. Everything above it (pro.ts) is the same either way.

export const ENTITLEMENT='pro';
const KEY=(import.meta.env.VITE_RC_IOS_KEY as string|undefined)??'';

export interface Plan {
 kind:'annual'|'monthly';
 /** Price per period as the App Store formats it ("$9.99", "9,99 €"). */
 price:string;
 currency:string;
 /** The yearly price spread per month, for comparison. */
 perMonth:string|null;
 /** Free-trial length in days, when the plan has one and this Apple ID can still use it. */
 trialDays:number|null;
}
export interface Holding {pro:boolean;/** End of a running free trial (ms), null when there is none or it was cancelled. */trialEnds:number|null}
export type BuyResult='done'|'cancelled'|'failed';
export interface Shop {
 open:(onChange:(h:Holding)=>void)=>Promise<void>;
 holding:()=>Promise<Holding>;
 /** Country of the App Store account ("ISR", "USA"), null when the store doesn't say. */
 country:()=>Promise<string|null>;
 plans:()=>Promise<Plan[]>;
 buy:(kind:Plan['kind'])=>Promise<{result:BuyResult;holding?:Holding}>;
 restore:()=>Promise<Holding>;
}

export function holdingOf(info:Pick<CustomerInfo,'entitlements'>):Holding{
 const e=info.entitlements.active[ENTITLEMENT],ends=e?.periodType==='TRIAL'&&e.willRenew&&e.expirationDate?Date.parse(e.expirationDate):NaN;
 return {pro:!!e,trialEnds:Number.isFinite(ends)?ends:null};
}

const DAYS:Record<string,number>={DAY:1,WEEK:7,MONTH:30,YEAR:365};
function planOf(kind:Plan['kind'],pkg:PurchasesPackage,canTry:boolean):Plan{
 const p=pkg.product,intro=p.introPrice;
 const trialDays=canTry&&intro&&intro.price===0?intro.periodNumberOfUnits*(DAYS[intro.periodUnit]??0)*Math.max(1,intro.cycles):null;
 let perMonth:string|null=null;
 if(kind==='annual'){
  // Rounded up, so the comparison never promises less than is charged.
  try{const f=new Intl.NumberFormat(undefined,{style:'currency',currency:p.currencyCode}),k=10**(f.resolvedOptions().maximumFractionDigits??2);perMonth=f.format(Math.ceil(p.price/12*k-1e-6)/k);}catch{perMonth=null;}
 }
 return {kind,price:p.priceString,currency:p.currencyCode,perMonth,trialDays:trialDays||null};
}

function revenueCat():Shop{
 let packages:Partial<Record<Plan['kind'],PurchasesPackage>>={};
 return {
  open:async onChange=>{
   await Purchases.configure({apiKey:KEY});
   await Purchases.addCustomerInfoUpdateListener(i=>onChange(holdingOf(i)));
  },
  holding:async()=>holdingOf((await Purchases.getCustomerInfo()).customerInfo),
  country:async()=>(await Purchases.getStorefront()).countryCode||null,
  plans:async()=>{
   const o=(await Purchases.getOfferings()).current;packages={...(o?.annual?{annual:o.annual}:{}),...(o?.monthly?{monthly:o.monthly}:{})};
   // Someone who already used the trial must not be promised another. 1 = not eligible; unknown keeps what the store says.
   const id=packages.annual?.product.identifier,e=id?await Purchases.checkTrialOrIntroductoryPriceEligibility({productIdentifiers:[id]}).catch(()=>null):null;
   const canTry=!id||e?.[id]?.status!==1;
   return (['annual','monthly'] as const).flatMap(k=>packages[k]?[planOf(k,packages[k]!,k!=='annual'||canTry)]:[]);
  },
  buy:async kind=>{
   const pkg=packages[kind];if(!pkg)return {result:'failed'};
   try{const h=holdingOf((await Purchases.purchasePackage({aPackage:pkg})).customerInfo);return {result:h.pro?'done':'failed',holding:h};}
   catch(e){const err=e as {code?:string;userCancelled?:boolean|null};return {result:err?.userCancelled||err?.code===PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR?'cancelled':'failed'};}
  },
  restore:async()=>holdingOf((await Purchases.restorePurchases()).customerInfo),
 };
}

/** The shop of this build, or null where nothing can be bought (web, no key). */
export function shop():Shop|null{
 if(import.meta.env.VITE_STATS!=='0'){const s=(globalThis as {__purchases?:Shop}).__purchases;if(s)return s;}
 return Capacitor.isNativePlatform()&&KEY?revenueCat():null;
}
