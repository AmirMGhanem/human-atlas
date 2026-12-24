// Every address the app sends people to, in one place. When the website is live, change them here, and also:
//  - app-store/metadata/07-support-url.txt and 08-privacy-policy-url.txt (App Store Connect → App Information)
//  - the contact line at the end of app-store/privacy-policy.md
// Credits and licences (credits.ts) are citations, not our pages, and stay as they are.

const REPO='https://github.com/AmirMGhanem/human-atlas';

/** The App Store page, for shared results. */
export const APP_LINK='https://apps.apple.com/app/id6823626044';
export const SUPPORT_URL=`${REPO}/issues`;
export const PRIVACY_URL=`${REPO}/blob/main/app-store/privacy-policy.md`;
const REPORT_URL=`${REPO}/issues/new`;
/** A prefilled report about one muscle card (always in English, so it can be answered). */
export const reportCard=(name:string)=>`${REPORT_URL}?title=${encodeURIComponent(`Card: ${name}`)}&body=${encodeURIComponent(`Muscle: ${name}\nWhat is wrong:\n`)}`;

// Apple's own pages.
export const MANAGE_URL='https://apps.apple.com/account/subscriptions';
export const TERMS_URL='https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
