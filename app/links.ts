// Every address the app sends people to, in one place. The website has its own repo (body-explorer-website); its privacy and
// support pages must stay at these addresses, because released versions keep linking to them. The App Store Connect copies are in
// app-store/metadata/07-support-url.txt and 08-privacy-policy-url.txt.
// Credits and licences (credits.ts) are citations, not our pages.

const SITE='https://bodyexplorer.net';
export const SUPPORT_EMAIL='support@bodyexplorer.net';

/** The App Store page, for shared results. */
export const APP_LINK='https://apps.apple.com/app/id6823626044';
export const SUPPORT_URL=`${SITE}/support/`;
export const PRIVACY_URL=`${SITE}/privacy/`;
/** A prefilled email about one muscle card (always in English, so it can be answered). */
export const reportCard=(name:string)=>`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Card: ${name}`)}&body=${encodeURIComponent(`Muscle: ${name}\nWhat is wrong:\n`)}`;

// Apple's own pages.
export const MANAGE_URL='https://apps.apple.com/account/subscriptions';
export const TERMS_URL='https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
