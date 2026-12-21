// The single seam for a future paid tier. Every study feature asks `entitled(feature)` before it shows itself.
// Today everything is free, so it always answers true and no paywall exists anywhere in the app.
// When Pro launches: read the StoreKit purchase (or a redeemed offer code) here, and let the UI show an unlock
// wherever this returns false. Nothing else in the app needs to know how access is decided.

export type Feature='muscleCards'|'studySets'|'review'|'share';

/** Features that a future Pro tier would cover. Listed so the paywall copy and the checks stay in step. */
export const PRO_FEATURES:readonly Feature[]=['muscleCards','studySets','review','share'];

export function entitled(feature:Feature):boolean{
 void feature;
 return true;
}
