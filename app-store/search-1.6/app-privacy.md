# App Privacy answers for 1.6 (live rooms and Pro)

Checked on 25 December 2026 against Apple's page [App privacy details](https://developer.apple.com/app-store/app-privacy-details/).

Until 1.5 the answer is "Data Not Collected". From 1.6 that is no longer right.

## Why

- Apple: "Collect" means "transmitting data off the device in a way that allows you and/or your third-party partners to access it
  for a period longer than what is necessary to service the transmitted request in real time". A room keeps the nickname, the
  avatar and the answers for as long as it is open. That is short, but longer than one request.
- Apple also says: "Your app includes game saves, multiplayer matching, or gameplay logic. Declare Gameplay Content on your label."
- A nickname is what Apple calls a screen name, which belongs to "User ID".
- The exception for optional disclosure doesn't fit: it is for infrequent cases that are not part of the app's main functions.
- The IP address is not declared: it is used for about a minute against abuse and not kept, and Apple says data that is
  "sent on a server call and not retained" need not be disclosed.
- Game Center data goes to Apple, not to us.
- Pro uses RevenueCat. Its [current guide](https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy)
  requires Purchase History with both **Analytics** (its dashboard) and **App Functionality** (checking receipts), and says that
  coarse location "may apply to IP-derived country". We use its random ids and send no name or email, so nothing is linked.

## What to choose (App Store Connect → App Privacy → Edit)

1. Do you or your third-party partners collect data from this app? **Yes, we collect data from this app**
2. Data types, only these four:
   - Identifiers → **User ID**
   - User Content → **Gameplay Content**
   - Purchases → **Purchase History**
   - Location → **Coarse Location** (not Precise Location)
3. For each of the four:

| Data type | Used for | Linked to the user's identity? | Used for tracking? |
|---|---|---|---|
| User ID | App Functionality | No | No |
| Gameplay Content | App Functionality | No | No |
| Purchase History | Analytics **and** App Functionality | No | No |
| Coarse Location | Analytics **and** App Functionality | No | No |

   There is no account, a room is deleted and nothing connects two rooms, and RevenueCat only knows a random number.

The product page then says "Data Not Linked to You: Purchases, Location, Identifiers, User Content".

## When

The answers belong to the app, not to a version, and show at once. Change them just before submitting 1.6, not while 1.5 is the
newest version, because 1.5 sends nothing to us. `ios/App/App/PrivacyInfo.xcprivacy` already says the same.

## Age rating

The questionnaire also asks about messaging and about content made by users. There is no chat or messaging. A nickname is the only
text one player can show another, only inside a room they were invited to, and it is filtered. Read Apple's explanation next to the
question about user-generated content before answering it.
