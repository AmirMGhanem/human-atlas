// Countries with their own weekly leaderboard (one Game Center leaderboard each, made with app-store/gamecenter.py).
// Game Center has no country filter, so a player's weekly XP goes to the world board and to their country's.
export const COUNTRIES=['AE','AR','AT','AU','BE','BR','CA','CH','CL','CN','CO','CZ','DE','DK','DZ','EG','ES','FI','FR','GB','GR','HK','HU','ID','IE','IL','IN','IQ','IT','JO','JP','KE','KR','KW','KZ',
 'LB','MA','MX','MY','NG','NL','NO','NZ','PE','PH','PK','PL','PS','PT','QA','RO','RU','SA','SE','SG','TH','TN','TR','TW','UA','US','VN','ZA'] as const;
export const isCountry=(c:unknown):c is string=>COUNTRIES.includes(c as never);
export const flagOf=(c:string)=>String.fromCodePoint(...[...c].map(x=>0x1F1A5+x.charCodeAt(0)));

const ID='com.burrowcode.bodyexplorer.';
/** Game Center ids. Permanent once live: never rename. */
export const BOARD={week:`${ID}week`,rush:`${ID}rush`,survival:`${ID}survival`,country:(c:string)=>`${ID}week.${c.toLowerCase()}`};
/** Apple's friend challenges and the deep links of the Games app (iOS 26). */
export const challengeId=(mode:'rush'|'survival')=>`com.burrowcode.bodyexplorer.challenge.${mode}`;
export const ACTIVITY='com.burrowcode.bodyexplorer.activity.';
export const achievementId=(badge:string)=>`${ID}badge.${badge}`;
