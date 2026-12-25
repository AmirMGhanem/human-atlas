// Every address the app sends people to, in one place. The website has its own repo (body-explorer-website); its privacy and
// support pages must stay at these addresses, because released versions keep linking to them. The App Store Connect copies are in
// app-store/metadata/07-support-url.txt and 08-privacy-policy-url.txt.
// Credits and licences (credits.ts) are citations, not our pages.

const SITE='https://bodyexplorer.net';

/** The App Store page, for shared results. */
export const APP_LINK='https://apps.apple.com/app/id6823626044';
/** Opens the App Store with the review form, for people who choose to write one. */
export const RATE_URL=`${APP_LINK}?action=write-review`;
export const SUPPORT_URL=`${SITE}/support/`;
export const PRIVACY_URL=`${SITE}/privacy/`;
/** Live rooms: the server, and the page an invitation opens (the app itself where it is installed). */
export const LIVE_URL=`${SITE}/api/rooms`;
export const joinUrl=(code:string)=>`${SITE}/j/${code}`;
/** The support form, filled in for one structure (always its English name, so it can be answered). What follows # stays on
 *  the phone until the student sends the form. */
export const reportCard=(name:string)=>`${SUPPORT_URL}#anatomy=${encodeURIComponent(name)}`;

// Apple's own pages.
export const MANAGE_URL='https://apps.apple.com/account/subscriptions';
export const TERMS_URL='https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
